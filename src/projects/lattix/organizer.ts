import { projectSettings } from "../settings";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { parse as parseJsonc } from "jsonc-parser";
import * as vscode from "vscode";
import { locale, localeFor, projectText, t } from "./i18n";
import { Catalog, validatedMetadata } from "./catalog";
import {
  createProjectFolder,
  discover,
  errorMessage,
  exists,
  inside,
  localTarget,
  pathKey,
  readMetadata,
  readVsix,
  targetFile,
  vsixArtifacts,
} from "./host";
import type { Vsix } from "./host";
import {
  gitUrl,
  httpsUrl,
  metadataSchema,
  projectById,
  slugify,
} from "./model";
import type { Candidate, Group, Metadata, Project, Target } from "./model";

export function trusted(): void {
  if (!vscode.workspace.isTrusted)
    throw new Error(t("Trust this workspace before running this operation."));
}

export async function select<T>(
  title: string,
  choices: (vscode.QuickPickItem & { value: T })[],
): Promise<T | undefined> {
  return (
    await vscode.window.showQuickPick(choices, {
      title,
      matchOnDescription: true,
      matchOnDetail: true,
    })
  )?.value;
}

export function groupPath(groups: Group[], group: Group): string {
  const names = [group.name];
  for (let parent = group.parent; parent; ) {
    const entry = groups.find((item) => item.id === parent);
    if (!entry) break;
    names.unshift(entry.name);
    parent = entry.parent;
  }
  return names.join(" / ");
}

export async function confirm(
  title: string,
  detail: string,
  action: string,
): Promise<boolean> {
  return (
    (await vscode.window.showWarningMessage(
      title,
      { modal: true, detail },
      action,
    )) === action
  );
}

function languageRank(value?: string): number {
  if (!value) return 1;
  return /^(en|pt)(?:-|$)/i.test(value) && localeFor(value) === locale()
    ? 2
    : 0;
}

export async function installVsixArtifact(artifact: Vsix): Promise<void> {
  trusted();
  const rechecked = await readVsix(artifact.path);
  if (rechecked.digest !== artifact.digest)
    throw new Error(t("The VSIX changed. Select the version again."));
  await vscode.commands.executeCommand(
    "workbench.extensions.installExtension",
    vscode.Uri.file(artifact.path),
  );
}

export class Organizer implements vscode.Disposable {
  candidates: Candidate[] = [];
  private watcher?: vscode.FileSystemWatcher;
  private timer?: NodeJS.Timeout;
  private scanId = 0;
  private scanning?: Promise<void>;

  constructor(
    readonly catalog: Catalog,
    private readonly changed: () => void,
    private readonly reviewCandidates?: () => Promise<void>,
    private readonly confirmInstall: typeof confirm = confirm,
    private readonly installArtifact: typeof installVsixArtifact = installVsixArtifact,
    private readonly selectInstallVersion: (
      title: string,
      choices: (vscode.QuickPickItem & { value: Vsix })[],
    ) => Promise<Vsix | undefined> = select,
  ) {}

  dispose(): void {
    this.watcher?.dispose();
    clearTimeout(this.timer);
  }

  async location(
    kind: Target["kind"],
    title: string,
    defaultUri?: vscode.Uri,
  ): Promise<Target | undefined> {
    const uri = (
      await vscode.window.showOpenDialog({
        canSelectFolders: kind === "folder",
        canSelectFiles: kind === "workspace",
        canSelectMany: false,
        title,
        defaultUri,
        filters:
          kind === "workspace"
            ? { [t("VS Code workspaces")]: ["code-workspace"] }
            : undefined,
      })
    )?.[0];
    if (!uri) return;
    if (uri.scheme !== "file")
      throw new Error(t("Select a location on this VS Code extension host."));
    return localTarget(uri.fsPath, kind);
  }

  async pickTarget(kind?: Target["kind"]): Promise<Target | undefined> {
    const selected =
      kind ??
      (await select(t("Choose what to add"), [
        { label: t("Project folder"), value: "folder" },
        { label: t("Saved VS Code workspace"), value: "workspace" },
      ] as (vscode.QuickPickItem & { value: Target["kind"] })[]));
    return selected
      ? this.location(
          selected,
          selected === "folder"
            ? t("Choose Project Folder")
            : t("Choose Workspace File"),
        )
      : undefined;
  }

  async metadataForm(initial: Metadata): Promise<Metadata | undefined> {
    const title = await vscode.window.showInputBox({
      title: t("Project title"),
      value: initial.title,
      validateInput: (value) =>
        value.trim() ? undefined : t("Enter a title."),
    });
    if (title === undefined) return;
    const slug = await vscode.window.showInputBox({
      title: t("Project slug"),
      value: initial.slug || slugify(title),
      validateInput: (value) =>
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
          ? undefined
          : t("Use lowercase letters, numbers, and hyphens."),
    });
    if (slug === undefined) return;
    const description = await vscode.window.showInputBox({
      title: t("Description"),
      value: initial.description,
    });
    if (description === undefined) return;
    const tags = await vscode.window.showInputBox({
      title: t("Tags"),
      prompt: t("Separate tags with commas."),
      value: initial.tags?.join(", ") ?? "",
    });
    if (tags === undefined) return;
    const url = await vscode.window.showInputBox({
      title: t("Repository URL (optional)"),
      value: initial.repository?.url ?? "",
      validateInput: (value) =>
        value.trim() && !gitUrl.safeParse(value.trim()).success
          ? t("Enter the repository’s Git URL without credentials.")
          : undefined,
    });
    if (url === undefined) return;
    return metadataSchema.parse({
      ...initial,
      title,
      slug,
      description,
      translations: { [locale()]: { title, description } },
      tags: tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      repository: url.trim() ? { url: url.trim() } : undefined,
    });
  }

  clearCandidates(keys: string[]): void {
    const selected = new Set(keys);
    this.candidates = this.candidates.filter(
      (candidate) => !selected.has(candidate.target.key),
    );
    this.changed();
  }

  async create(): Promise<void> {
    trusted();
    const data = await this.catalog.read();
    const defaultFolder = data.discovery.folder;
    const title = await vscode.window.showInputBox({
      title: t("New project title"),
      validateInput: (value) =>
        value.trim() ? undefined : t("Enter a title."),
    });
    if (!title) return;
    const metadata = await this.metadataForm({
      schemaVersion: 1,
      projectId: randomUUID(),
      title,
      slug: slugify(title),
      description: "",
    });
    if (!metadata) return;
    let parent: string | undefined;
    if (defaultFolder && (await exists(defaultFolder))) {
      const choice = await select(
        t("Where should Lattix create the project?"),
        [
          {
            label: t("Use default projects folder"),
            description: defaultFolder,
            value: "default",
          },
          { label: t("Choose another folder…"), value: "pick" },
        ],
      );
      if (!choice) return;
      if (choice === "default") parent = defaultFolder;
    }
    if (!parent) {
      const target = await this.location("folder", t("Choose Parent Folder"));
      if (!target) return;
      parent = targetFile(target);
    }
    const destination = path.join(parent, metadata.slug);
    const prior = data.creations?.find(
      (item) => pathKey(item.root) === pathKey(destination),
    );
    const resume = Boolean(prior && (await exists(destination)));
    const requested = resume ? prior!.metadata : metadata;
    const notice =
      destination +
      "\n\n" +
      t("Creates .lattix/project.json and initializes a local Git repository.");
    if (
      !(await confirm(
        resume
          ? t("Resume project creation?")
          : t("Create {0}?", projectText(requested, "title")),
        notice,
        resume ? t("Resume") : t("Create Project"),
      ))
    )
      return;
    const project = await this.createAt(parent, requested, resume);
    this.changed();
    if (
      (await vscode.window.showInformationMessage(
        t("{0} created.", projectText(project.metadata, "title")),
        t("Open in New Window"),
      )) === t("Open in New Window")
    ) {
      await this.open(project, "new");
    }
  }

  async createAt(
    parent: string,
    metadata: Metadata,
    resume = false,
  ): Promise<Project> {
    trusted();
    const requested = metadataSchema.parse({
      ...metadata,
      projectId: metadata.projectId ?? randomUUID(),
    });
    const destination = path.join(parent, requested.slug);
    if (!resume && (await exists(destination)))
      throw new Error(t("The selected project folder already exists."));
    await this.catalog.change((data) => {
      validatedMetadata(data, requested);
      const pending = data.creations?.find(
        (item) => pathKey(item.root) === pathKey(destination),
      );
      if (
        pending &&
        resume &&
        pending.metadata.projectId !== requested.projectId
      )
        throw new Error(t("The pending creation state changed."));
      data.creations = [
        ...(data.creations ?? []).filter(
          (item) => pathKey(item.root) !== pathKey(destination),
        ),
        { root: destination, metadata: requested },
      ];
    });
    let target: Target;
    try {
      target = await createProjectFolder(parent, requested, resume);
    } catch (error) {
      const manifest = await readMetadata(destination).catch(() => undefined);
      if (manifest?.projectId !== requested.projectId)
        await this.catalog.change((data) => {
          data.creations = data.creations?.filter(
            (item) => item.metadata.projectId !== requested.projectId,
          );
        });
      throw error;
    }
    const added = await this.catalog.add(requested, target);
    await this.catalog.change((data) => {
      data.creations = data.creations?.filter(
        (item) => pathKey(item.root) !== pathKey(destination),
      );
    });
    return added;
  }

  async setDefault(): Promise<void> {
    const target = await this.location(
      "folder",
      t("Choose Default Projects Folder"),
    );
    if (!target) return;
    await this.catalog.change((data) => {
      if (data.discovery.folder !== targetFile(target))
        data.discovery = { folder: targetFile(target), ignored: [], seen: [] };
    });
    await this.watch();
  }

  async watch(): Promise<void> {
    clearTimeout(this.timer);
    this.watcher?.dispose();
    const folder = (await this.catalog.read()).discovery.folder;
    this.candidates = [];
    this.scanId++;
    this.changed();
    if (!folder) return;
    this.watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(vscode.Uri.file(folder), "**/*"),
    );
    const later = () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        void this.rescan(true).catch(() => {});
      }, 700);
    };
    this.watcher.onDidCreate(later);
    this.watcher.onDidDelete(later);
    this.watcher.onDidChange(later);
    await this.rescan(true);
  }

  async rescan(notify = false): Promise<void> {
    const pending = (this.scanning ?? Promise.resolve())
      .catch(() => {})
      .then(() => this.scan(notify));
    this.scanning = pending;
    try {
      await pending;
    } finally {
      if (this.scanning === pending) this.scanning = undefined;
    }
  }

  private async scan(notify: boolean): Promise<void> {
    const start = this.scanId;
    const data = await this.catalog.read();
    const root = data.discovery.folder;
    if (!root) return;
    if (!(await exists(root)))
      throw new Error(t("The default projects folder is unavailable."));
    const depth = Math.min(
      8,
      Math.max(1, projectSettings().get("discoveryDepth", 1)),
    );
    const found = await discover(root, depth);
    if (this.scanId !== start) return;
    const result = await this.catalog.change((current) => {
      if (current.discovery.folder !== root) return undefined;
      const known = new Set(
        current.projects.flatMap((project) =>
          project.targets.map((target) => target.key),
        ),
      );
      const candidates = found.filter(
        (item) =>
          !known.has(item.target.key) &&
          !current.discovery.ignored.includes(item.target.key) &&
          !current.creations?.some(
            (creation) => pathKey(creation.root) === pathKey(item.target.label),
          ),
      );
      const newCount = candidates.filter(
        (item) => !current.discovery.seen.includes(item.target.key),
      ).length;
      current.discovery.seen = [
        ...new Set([
          ...current.discovery.seen,
          ...candidates.map((item) => item.target.key),
        ]),
      ].slice(-3000);
      return { candidates, newCount };
    });
    if (!result || this.scanId !== start) return;
    this.candidates = result.candidates;
    this.changed();
    if (notify && result.newCount)
      void vscode.window
        .showInformationMessage(
          result.newCount === 1
            ? t("Lattix found a new project.")
            : t("Lattix found {0} new projects.", result.newCount),
          t("Review Projects"),
        )
        .then((answer) => {
          if (answer)
            void this.review().catch((error) =>
              vscode.window.showErrorMessage(errorMessage(error)),
            );
        });
  }

  async review(): Promise<void> {
    await this.reviewCandidates?.();
  }

  async group(
    projectId?: string,
    parent?: string,
    moveFrom?: string,
  ): Promise<void> {
    const name = await vscode.window.showInputBox({
      title: parent ? t("New subgroup") : t("New group"),
      validateInput: (value) =>
        value.trim() ? undefined : t("Enter a group name."),
    });
    if (name) await this.catalog.group(name, parent, projectId, moveFrom);
  }

  async place(
    projectId: string,
    removeFrom?: string,
    move = false,
  ): Promise<void> {
    const data = await this.catalog.read();
    const groups = data.groups.map((group) => ({
      label: groupPath(data.groups, group),
      value: group.id,
    }));
    const chosen = await select(move ? t("Move to group") : t("Add to group"), [
      ...groups,
      { label: t("New group…"), value: "new" },
      ...(move && removeFrom
        ? [{ label: t("Ungroup this placement"), value: "ungroup" }]
        : []),
    ]);
    if (chosen === "new")
      await this.group(projectId, undefined, move ? removeFrom : undefined);
    else if (chosen)
      await this.catalog.place(
        projectId,
        chosen === "ungroup" ? undefined : chosen,
        move ? removeFrom : undefined,
      );
  }

  async target(
    project: Project,
    kind?: Target["kind"],
    ask = true,
  ): Promise<Target | undefined> {
    const targets = project.targets.filter(
      (item) => !kind || item.kind === kind,
    );
    if (targets.length <= 1) return targets[0];
    if (!ask)
      return (
        targets.find((item) => item.id === project.defaultTarget) ?? targets[0]
      );
    const picked = await select(
      t("Open target for {0}", projectText(project.metadata, "title")),
      targets.map((value) => ({
        label: value.kind === "folder" ? t("Folder") : t("Saved workspace"),
        description: value.label,
        detail:
          project.defaultTarget === value.id ? t("Current default") : undefined,
        value,
      })),
    );
    if (picked)
      await this.catalog.change((data) => {
        projectById(data, project.id).defaultTarget = picked.id;
      });
    return picked;
  }

  async repair(
    project: Project,
    selected: Target,
  ): Promise<Target | undefined> {
    const root = (await this.catalog.read()).discovery.folder;
    if (
      project.metadata.projectId &&
      selected.kind === "folder" &&
      root &&
      (await exists(root))
    ) {
      const matches: Target[] = [];
      const candidates = await discover(
        root,
        projectSettings().get("discoveryDepth", 1),
      );
      for (const candidate of candidates) {
        if (candidate.target.kind !== "folder") continue;
        const metadata = await readMetadata(targetFile(candidate.target)).catch(
          () => undefined,
        );
        if (metadata?.projectId === project.metadata.projectId)
          matches.push(candidate.target);
      }
      if (matches.length === 1) {
        await this.catalog.link(project.id, matches[0], selected.id);
        return matches[0];
      }
    }
    const target = await this.location(
      selected.kind,
      t("Locate moved project: {0}", projectText(project.metadata, "title")),
    );
    if (target) await this.catalog.link(project.id, target, selected.id);
    return target;
  }

  async folder(project: Project): Promise<Target | undefined> {
    const target = await this.target(project, "folder");
    return (
      target &&
      ((await exists(targetFile(target)))
        ? target
        : this.repair(project, target))
    );
  }

  async open(
    project: Project,
    window: "current" | "new" | "add" | "reveal",
  ): Promise<void> {
    let target = await this.target(
      project,
      window === "add" ? "folder" : undefined,
    );
    if (window === "add" && !target) {
      const workspace = await this.target(project, "workspace");
      if (!workspace) return;
      const file = (await exists(targetFile(workspace)))
        ? workspace
        : await this.repair(project, workspace);
      if (!file) return;
      const content = parseJsonc(await smallWorkspace(targetFile(file))) as {
        folders?: { path?: string; name?: string }[];
      };
      const folders = (content?.folders ?? []).flatMap((item) =>
        item.path
          ? [
              {
                label: item.name ?? item.path,
                description: item.path,
                value: path.resolve(path.dirname(targetFile(file)), item.path),
              },
            ]
          : [],
      );
      const chosen = await select(
        t("Choose a folder from the saved workspace"),
        folders,
      );
      if (!chosen) return;
      target = await localTarget(chosen, "folder");
    }
    if (!target) return;
    if (!(await exists(targetFile(target))))
      target = await this.repair(project, target);
    if (!target) return;
    const uri = vscode.Uri.parse(target.uri);
    if (window === "add") {
      const folders = vscode.workspace.workspaceFolders ?? [];
      for (const folder of folders) {
        if (
          folder.uri.scheme === "file" &&
          (
            await localTarget(folder.uri.fsPath, "folder").catch(
              () => undefined,
            )
          )?.key === target.key
        )
          return;
      }
      if (!vscode.workspace.updateWorkspaceFolders(folders.length, 0, { uri }))
        throw new Error(t("VS Code could not add the selected folder."));
    } else if (window === "reveal")
      await vscode.commands.executeCommand("revealFileInOS", uri);
    else
      await vscode.commands.executeCommand("vscode.openFolder", uri, {
        forceNewWindow: window === "new",
        forceReuseWindow: window === "current",
      });
  }

  async links(project: Project): Promise<void> {
    const links = (project.metadata.links ?? [])
      .filter((link) => httpsUrl.safeParse(link.url).success)
      .sort((a, b) => languageRank(b.locale) - languageRank(a.locale));
    const selected = await select(
      t("Project links"),
      links.map((link) => ({
        label: t(link.label),
        description: link.url,
        value: link.url,
      })),
    );
    if (selected) await vscode.env.openExternal(vscode.Uri.parse(selected));
  }

  async localPackages(project: Project): Promise<void> {
    const folder = await this.folder(project);
    if (!folder) return;
    const root = targetFile(folder);
    const options = await Promise.all(
      (project.metadata.localPackages ?? []).map(async (item) => {
        const artifact =
          item.artifact &&
          (await inside(root, item.artifact).catch(() => undefined));
        const directory = await inside(root, item.path).catch(() => undefined);
        return {
          label:
            item.manager +
            " · " +
            item.name +
            (item.version ? " " + item.version : ""),
          description: [item.language, artifact ? item.artifact : item.path]
            .filter(Boolean)
            .join(" · "),
          detail: item.instructions,
          value: artifact || directory,
        };
      }),
    );
    const selected = await select(
      t("Local installation methods · Copy a path"),
      options.filter((item) => item.value),
    );
    if (!selected) return;
    await vscode.env.clipboard.writeText(selected);
    void vscode.window.showInformationMessage(t("Local package path copied."));
  }

  async artifacts(project: Project) {
    const folder = await this.target(project, "folder", false);
    if (!folder || !(await exists(targetFile(folder)))) return [];
    return vsixArtifacts(targetFile(folder), project.metadata);
  }

  async installVsix(project: Project, useLatest: boolean): Promise<void> {
    trusted();
    const artifacts = await this.artifacts(project);
    if (!artifacts.length)
      throw new Error(
        t("No valid VSIX artifacts were found for this project."),
      );
    const identities = [...new Set(artifacts.map((item) => item.id))];
    const id =
      identities.length === 1
        ? identities[0]
        : await select(
            t("Choose a VS Code extension"),
            identities.map((value) => ({ label: value, value })),
          );
    if (!id) return;
    const versions = artifacts.filter((item) => item.id === id);
    const latest = versions[0];
    const installed = vscode.extensions.getExtension(id)?.packageJSON?.version;
    const artifact = useLatest
      ? latest
      : await this.selectInstallVersion(
          latest.label + " · VSIX versions",
          versions.map((value, index) => ({
            label: value.version,
            description: [
              index === 0 ? t("Latest available") : "",
              value.version === installed ? t("Installed") : "",
            ]
              .filter(Boolean)
              .join(" · "),
            detail: value.path,
            value,
          })),
        );
    if (!artifact) return;
    const detail =
      artifact.path +
      "\n\n" +
      id +
      " · " +
      (installed ? installed + " → " : "") +
      artifact.version;
    if (
      !(await this.confirmInstall(
        installed
          ? t("Install selected VSIX version?")
          : t("Install extension from VSIX?"),
        detail,
        t("Install VSIX"),
      ))
    )
      return;
    await this.installArtifact(artifact);
    void vscode.window.showInformationMessage(
      t(
        "{0} {1} was processed by the VS Code installer.",
        artifact.label,
        artifact.version,
      ),
    );
  }
}

async function smallWorkspace(file: string): Promise<string> {
  const metadata = await vscode.workspace.fs.stat(vscode.Uri.file(file));
  if (metadata.size > 512000)
    throw new Error(t("The workspace file exceeds the size limit."));
  return Buffer.from(
    await vscode.workspace.fs.readFile(vscode.Uri.file(file)),
  ).toString("utf8");
}
