import { createHash, randomUUID } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import * as vscode from "vscode";
import { z } from "zod";
import { dependencyGraph } from "../dependency-graph";
import { Agents } from "./agent";
import { backgroundProgress } from "./background-progress";
import { Catalog, validatedMetadata, writeAtomic } from "./catalog";
import { pinKey } from "./collection";
import { Dependencies } from "./dependencies";
import { ProjectWorkers } from "./coordination";
import type { DependencyPlan } from "./dependencies";
import {
  cloneRepository,
  errorMessage,
  exists,
  localTarget,
  pathKey,
  projectRoot,
  readMetadata,
  repositoryFolderName,
  targetFile,
} from "./host";
import {
  gitUrl,
  metadataSchema,
  projectById,
  projectMetadataTarget,
  slugSchema,
} from "./model";
import type {
  CatalogData,
  Dependency,
  Group,
  Project,
  Source,
  Target,
} from "./model";
import { Organizer, confirm, groupPath, select, trusted } from "./organizer";
import type { ViewAction, ViewState } from "./view-contract";
import { projectActions } from "./view-contract";
import type { ProjectAction, ProjectMenuItem } from "./view-contract";
import { IntakePanel } from "./intake-panel";
import type { ProjectDetailsActions } from "./intake-contract";
import { renderWebview } from "./webview-page";
import { locale, projectMatches, projectText, t, useLocale } from "./i18n";
import { projectVersion } from "./project-facts";
import { readProjectSources } from "./project-sources";
import {
  claimDocumentationRefresh,
  finishDocumentationRefresh,
  initiallyStale,
  refreshedDocumentation,
} from "./project-refresh";
import { inspectIntake, requireBilingualMetadata } from "./intake";
import { GitHubReleases, githubRepository } from "./releases";

import { projectSettings as settings } from "../settings";
export interface PortfolioHost {
  openWorkspace(root: string, section: string): Promise<void>;
  projectTool(
    root: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
  copyMcp(): Promise<void>;
}
const uuid = z.string().uuid();
const collapsedGroupsStateKey = "lattix.projectCollection.collapsedGroups";
function workspaceStorageId(): string {
  const workspaceFile = vscode.workspace.workspaceFile;
  if (workspaceFile) return "workspace:" + pathKey(workspaceFile.fsPath);
  const folders = (vscode.workspace.workspaceFolders ?? [])
    .map((folder) =>
      folder.uri.scheme === "file"
        ? "folder:" + pathKey(folder.uri.fsPath)
        : "folder:" + folder.uri.toString(),
    )
    .sort();
  return folders.join("\0") || "workspace:none";
}
const request = z.object({
  kind: z.enum([
    "edit",
    "place",
    "add",
    "create",
    "saveMetadata",
    "dependency",
  ]),
  projectId: uuid.optional(),
  providerId: uuid.optional(),
  targetId: uuid.optional(),
  groupId: uuid.optional(),
  metadata: z.unknown().optional(),
  location: z.string().optional(),
  sourceIndex: z.number().int().nonnegative().optional(),
  version: z.string().optional(),
  interpreter: z.string().optional(),
  destination: z.string().optional(),
});
type Requested = z.infer<typeof request>;
type Operation = {
  id: string;
  title: string;
  detail: string;
  at: number;
  run: () => Promise<unknown>;
  preview?: unknown;
  state: "planned" | "review" | "running" | "done" | "declined" | "failed";
  result?: unknown;
  error?: string;
};
type GroupScope = {
  groupId?: string;
  memberships: Group[];
  groups: Group[];
  pinned: boolean;
};

function groupScope(
  data: CatalogData,
  projectId: string,
  groupId?: string,
): GroupScope {
  const ids = new Set(
    data.placements
      .filter((item) => item.projectId === projectId)
      .map((item) => item.groupId),
  );
  return {
    groupId: groupId && ids.has(groupId) ? groupId : undefined,
    memberships: data.groups.filter((group) => ids.has(group.id)),
    groups: data.groups,
    pinned: data.layout?.pins.includes(pinKey("project", projectId)) ?? false,
  };
}

async function activeProjectIds(projects: Project[]): Promise<string[]> {
  const workspace = vscode.workspace.workspaceFile;
  const folders = (vscode.workspace.workspaceFolders ?? [])
    .map((folder) => folder.uri)
    .filter((uri) => uri.scheme === "file");
  const key = (uri: vscode.Uri) =>
    realpath(uri.fsPath).then(pathKey, () => pathKey(uri.fsPath));
  const folderKeys = new Set(await Promise.all(folders.map(key)));
  const workspaceKey =
    workspace?.scheme === "file" ? await key(workspace) : undefined;
  return projects
    .filter((project) =>
      project.targets.some((target) =>
        target.kind === "workspace"
          ? target.key === workspaceKey
          : folderKeys.has(target.key),
      ),
    )
    .map((project) => project.id);
}

function sources(project: Project): Source[] {
  const declared = [...(project.metadata.install ?? [])];
  if (
    !declared.some((source) => source.manager === "git") &&
    project.metadata.repository
  ) {
    declared.push({ manager: "git", url: project.metadata.repository.url });
  }
  return declared;
}

function releaseRepository(project: Project): string | undefined {
  return (
    githubRepository(project.metadata.repository?.url ?? "") ??
    project.metadata.install?.flatMap((source) =>
      source.manager === "git" ? (githubRepository(source.url) ?? []) : [],
    )[0]
  );
}

export class Portfolio implements vscode.Disposable {
  async detailsForId(id: string) {
    await this.intake.edit({ id });
  }
  async detailsForRoot(root: string) {
    const expected = pathKey(await realpath(root));
    const project = (await this.catalog.read()).projects.find((p) =>
      p.targets.some((t) => t.kind === "folder" && t.key === expected),
    );
    if (project) await this.intake.edit(project);
    else await this.intake.add(vscode.Uri.file(root));
  }
  private readonly catalog: Catalog;
  private readonly organizer: Organizer;
  private readonly agents: Agents;
  private readonly intake: IntakePanel;
  private readonly dependencies: Dependencies;
  private readonly workers: ProjectWorkers;
  private readonly stopCatalogWatch: () => void;
  private readonly views = new Set<vscode.WebviewView>();
  private readonly plans = new Map<string, Operation>();
  private readonly timer: NodeJS.Timeout;
  private updating = false;
  private refreshGeneration = 0;
  private readonly documentationRefresh = new AbortController();
  private scanningDocumentation = false;
  private nextDocumentationScan = 0;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly host: PortfolioHost,
  ) {
    useLocale(vscode.env.language);
    this.catalog = new Catalog(context.globalStorageUri.fsPath);
    this.workers = new ProjectWorkers(this.catalog.directory);
    this.agents = new Agents(context, host.projectTool);
    this.dependencies = new Dependencies(this.catalog, () =>
      settings().get("nodeExecutable", "node"),
    );
    this.organizer = new Organizer(
      this.catalog,
      () => this.refreshViews(),
      () => this.intake.review(),
    );
    this.intake = new IntakePanel(
      context.extensionUri,
      context.globalStorageUri,
      this.organizer,
      this.agents,
      {
        actions: (projectId, groupId, request) =>
          this.detailsActions(projectId, groupId, request),
        workspace: (root, section) => host.openWorkspace(root, section),
      },
    );
    this.stopCatalogWatch = this.catalog.watch(() => this.synchronizeViews());
    this.timer = setInterval(() => {
      this.synchronizeViews();
      if (
        settings().get("checkUpdatesAutomatically", true) &&
        vscode.workspace.isTrusted
      )
        this.scheduleRefresh();
    }, 10000);
    this.timer.unref();
  }

  start(): void {
    this.context.subscriptions.push(
      vscode.workspace.onDidChangeWorkspaceFolders(() => this.refreshViews()),
    );
    const command = (id: string, handler: (resource?: unknown) => unknown) => {
      const register = (prefix: string) =>
        this.context.subscriptions.push(
          vscode.commands.registerCommand(prefix + id, (resource: unknown) =>
            this.handle(() => handler(resource)),
          ),
        );
      register("contextory.projects.");
      if (!vscode.extensions.getExtension("lattix-local.lattix"))
        register("lattix.");
    };
    const selectedUri = (resource: unknown): vscode.Uri | undefined =>
      resource instanceof vscode.Uri && resource.scheme === "file"
        ? resource
        : undefined;
    command("addProject", (resource) => this.intake.add(selectedUri(resource)));
    command("importProjects", (resource) =>
      this.intake.importFolder(selectedUri(resource)),
    );
    command("cloneProject", () => this.cloneProject());
    command("importContextoryProjects", async (resource) => {
      if (!settings().get("contextoryEnabled", false))
        throw new Error(t("Enable Lattix’s Contextory integration first."));
      const uri = selectedUri(resource);
      const target = uri ? undefined : await this.consumer();
      const root = uri?.fsPath ?? (target && targetFile(target));
      if (root) await this.intake.importContextory(root);
    });
    command("newProject", () => this.organizer.create());
    command("defaultFolder", () => this.organizer.setDefault());
    command("rescan", async () => {
      await this.organizer.rescan();
      await this.organizer.review();
    });
    command("newGroup", () => this.organizer.group());
    command("projectMenu", async () => {
      const data = await this.catalog.read();
      const project = await select(
        t("Lattix projects"),
        data.projects.map((value) => ({
          label: projectText(value.metadata, "title"),
          description: value.metadata.slug,
          value,
        })),
      );
      if (project) {
        const scope = groupScope(data, project.id);
        const action = await this.pickProjectAction(
          project,
          await this.projectMenuItems(project, scope),
        );
        if (action) await this.runProjectAction(project, action, scope);
      }
    });
    command("copyAgentWorkflow", () => this.agents.copyInstructions());
    command("copyMcpConfig", () => this.host.copyMcp());
    for (const id of ["contextory.projects"]) {
      this.context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(id, {
          resolveWebviewView: (view) => this.resolveView(view),
        }),
      );
    }
    this.context.subscriptions.push(
      vscode.workspace.onDidRenameFiles((event) => {
        void this.handle(async () => {
          const data = await this.catalog.read();
          for (const { oldUri, newUri } of event.files) {
            if (oldUri.scheme !== "file" || newUri.scheme !== "file") continue;
            for (const project of data.projects)
              for (const target of project.targets) {
                const relative = path.relative(
                  oldUri.fsPath,
                  targetFile(target),
                );
                if (
                  relative === ".." ||
                  relative.startsWith(".." + path.sep) ||
                  path.isAbsolute(relative)
                )
                  continue;
                const replacement = await localTarget(
                  path.join(newUri.fsPath, relative),
                  target.kind,
                ).catch(() => undefined);
                if (replacement)
                  await this.catalog.link(project.id, replacement, target.id);
              }
          }
        });
      }),
    );
    this.context.subscriptions.push(
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (
          event.affectsConfiguration("contextory.projects.discoveryDepth") ||
          event.affectsConfiguration("lattix.discoveryDepth")
        )
          void this.handle(() => this.organizer.rescan(true));
      }),
    );
    void this.organizer
      .watch()
      .catch((error) => console.warn("Lattix discovery:", errorMessage(error)));
  }

  dispose(): void {
    clearInterval(this.timer);
    this.stopCatalogWatch();
    this.documentationRefresh.abort();
    this.intake.dispose();
    this.organizer.dispose();
  }

  private async cloneProject(): Promise<void> {
    trusted();
    const repository = await vscode.window.showInputBox({
      title: t("Git Repository URL"),
      prompt: t("Enter the Git URL to clone."),
      validateInput: (value) =>
        gitUrl.safeParse(value.trim()).success
          ? undefined
          : t("Enter a valid Git repository URL."),
    });
    if (repository === undefined) return;
    const url = repository.trim();
    const catalog = await this.catalog.read();
    const configuredFolder = catalog.discovery.folder;
    const defaultUri =
      configuredFolder && (await exists(configuredFolder))
        ? vscode.Uri.file(configuredFolder)
        : undefined;
    const parent = await this.organizer.location(
      "folder",
      t("Choose Clone Parent Folder"),
      defaultUri,
    );
    if (!parent) return;
    const folderName = await vscode.window.showInputBox({
      title: t("Clone folder name"),
      value: repositoryFolderName(url),
      prompt: t(
        "Choose a folder name using lowercase letters, numbers, and hyphens.",
      ),
      validateInput: (value) =>
        slugSchema.safeParse(value.trim()).success
          ? undefined
          : t(
              "Choose a folder name using lowercase letters, numbers, and hyphens.",
            ),
    });
    if (folderName === undefined) return;
    const name = folderName.trim();
    const destination = path.join(targetFile(parent), name);
    if (
      !(await confirm(
        t("Clone repository into {0}?", name),
        url + "\n\n" + destination,
        t("Clone Project"),
      ))
    )
      return;

    const target = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: t("Cloning {0}...", name),
        cancellable: false,
      },
      () => cloneRepository(url, targetFile(parent), name),
    );
    const latest = await this.catalog.read();
    const preview = await inspectIntake(target, latest.projects);
    if (preview.alreadyAdded)
      throw new Error(t("This location is already in Lattix."));
    if (preview.issue) throw new Error(preview.issue);
    const metadata = preview.metadata.repository
      ? preview.metadata
      : { ...preview.metadata, repository: { url } };
    const project = await this.catalog.add(
      metadata,
      target,
      undefined,
      undefined,
      preview.manifest ?? null,
    );
    this.organizer.clearCandidates([target.key]);
    this.refreshViews();
    if (!preview.manifest)
      await this.intake.edit(project, { startDraft: true });
    else {
      const openDetails = t("Open Project Details");
      const choice = await vscode.window.showInformationMessage(
        t("Added {0} to Lattix.", projectText(project.metadata, "title")),
        openDetails,
      );
      if (choice === openDetails) await this.intake.edit(project);
    }
  }

  private async handle<T>(
    action: () => Promise<T> | T,
  ): Promise<T | undefined> {
    try {
      return await action();
    } catch (error) {
      void vscode.window.showErrorMessage("Lattix: " + errorMessage(error));
    } finally {
      this.refreshViews();
    }
  }

  isSidebarVisible(): boolean {
    return [...this.views].some((view) => view.visible);
  }

  private async resolveView(view: vscode.WebviewView): Promise<void> {
    this.views.add(view);
    const { webview } = view;
    renderWebview(webview, this.context.extensionUri, {
      title: t("Lattix Projects"),
      script: "portfolio-view.js",
      style: "view.css",
    });
    const messages = webview.onDidReceiveMessage(
      (message: unknown) =>
        void this.handle(() => this.viewAction(message, webview)),
    );
    view.onDidDispose(() => {
      messages.dispose();
      this.views.delete(view);
    });
    view.onDidChangeVisibility(() => {
      if (view.visible) {
        this.refreshViews();
        if (
          settings().get("checkUpdatesAutomatically", true) &&
          vscode.workspace.isTrusted
        )
          this.scheduleRefresh();
      }
    });
    this.refreshViews();
  }

  private collapsedGroupsFile(): string {
    const storage =
      this.context.storageUri?.fsPath ??
      path.join(this.catalog.directory, "workspace-state");
    const suffix = this.context.storageUri
      ? ""
      : "-" + createHash("sha256").update(workspaceStorageId()).digest("hex");
    return path.join(storage, "group-expansion" + suffix + ".json");
  }

  private async collapsedGroups(): Promise<string[]> {
    try {
      const stored: unknown = JSON.parse(
        await readFile(this.collapsedGroupsFile(), "utf8"),
      );
      if (Array.isArray(stored))
        return stored.filter((id): id is string => typeof id === "string");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") return [];
    }
    return this.context.workspaceState.get<string[]>(
      collapsedGroupsStateKey,
      [],
    );
  }

  private async updateCollapsedGroups(groups: string[]): Promise<void> {
    const file = this.collapsedGroupsFile();
    await writeAtomic(file, [...new Set(groups)]);
  }

  private refreshViews(): void {
    if (![...this.views].some((view) => view.visible)) return;
    const generation = ++this.refreshGeneration;
    void this.catalog
      .read()
      .then(async (data) => {
        const versions: Record<string, string> = {};
        for (let offset = 0; offset < data.projects.length; offset += 16) {
          if (generation !== this.refreshGeneration) return;
          await Promise.all(
            data.projects.slice(offset, offset + 16).map(async (project) => {
              const folder = await this.organizer.target(
                project,
                "folder",
                false,
              );
              const observed =
                folder &&
                (await projectRoot(folder)
                  .then(projectVersion)
                  .catch(() => undefined));
              if (observed) versions[project.id] = observed;
            }),
          );
        }
        if (generation !== this.refreshGeneration) return;
        const [collapsedGroups, openedProjects] = await Promise.all([
          this.collapsedGroups(),
          activeProjectIds(data.projects),
        ]);
        if (generation !== this.refreshGeneration) return;
        const state: ViewState = {
          data,
          versions,
          discoveryCount: this.organizer.candidates.length,
          busy: this.updating,
          collapsedGroups,
          activeProjectIds: openedProjects,
        };
        for (const view of this.views)
          if (view.visible)
            void view.webview.postMessage({ type: "state", state });
        this.scheduleDocumentationRefresh(data.projects);
      })
      .catch((error) => {
        for (const view of this.views)
          void view.webview.postMessage({
            type: "error",
            message: errorMessage(error),
          });
      });
  }

  private synchronizeViews(): void {
    this.refreshViews();
    // The periodic call also catches direct manifest edits outside the catalog.
    void this.intake
      .catalogChanged()
      .catch((error) =>
        console.warn(
          "Contextory project synchronization:",
          errorMessage(error),
        ),
      );
  }

  private canRefreshDocumentation(): boolean {
    return (
      !this.documentationRefresh.signal.aborted &&
      vscode.workspace.isTrusted &&
      settings().get("refreshDocumentationAutomatically", true)
    );
  }

  private scheduleDocumentationRefresh(projects: Project[]): void {
    if (
      this.scanningDocumentation ||
      Date.now() < this.nextDocumentationScan ||
      !this.canRefreshDocumentation()
    )
      return;
    this.scanningDocumentation = true;
    const stopped = this.documentationRefresh.signal;
    void (async () => {
      for (const project of projects) {
        if (!this.canRefreshDocumentation()) return;
        const target = projectMetadataTarget(project);
        if (!target || this.intake.hasPendingDetails(project.id, target.key))
          continue;
        try {
          const root = await projectRoot(target).catch(() => undefined);
          if (!root) continue;
          await this.workers.run(
            root,
            async (worker) => {
              if (
                !this.canRefreshDocumentation() ||
                this.intake.hasPendingDetails(project.id, target.key)
              )
                return;
              const currentProject = (await this.catalog.read()).projects.find(
                (p) => p.id === project.id,
              );
              if (!currentProject) return;
              const manifest = await readMetadata(root);
              const baseline = manifest
                ? { ...currentProject, metadata: manifest }
                : currentProject;
              const sources = await readProjectSources(
                root,
                baseline.metadata,
                worker.signal,
              );
              if (
                !this.canRefreshDocumentation() ||
                this.intake.hasPendingDetails(project.id, target.key)
              )
                return;
              if (
                !(await claimDocumentationRefresh(
                  this.catalog.directory,
                  target.key,
                  sources,
                  async () => {
                    const observed = baseline.metadata.version
                      ? await projectVersion(root)
                      : undefined;
                    return initiallyStale(root, baseline, sources, observed);
                  },
                ))
              )
                return;
              let succeeded = false;
              try {
                const title = projectText(baseline.metadata, "title");
                const cancel = new AbortController();
                const signal = AbortSignal.any([cancel.signal, worker.signal]);
                const draft = await backgroundProgress(
                  t("Refreshing Lattix documentation for {0}", title),
                  async () => {
                    try {
                      signal.throwIfAborted();
                      const summary =
                        baseline.summary?.translations ??
                        (baseline.summary
                          ? { [locale()]: baseline.summary.text }
                          : {});
                      const result = await this.agents.backgroundDraft(
                        root,
                        baseline.metadata,
                        summary,
                        signal,
                        sources,
                      );
                      const current = await readProjectSources(
                        root,
                        baseline.metadata,
                        signal,
                      );
                      return !signal.aborted &&
                        current.complete &&
                        current.fingerprint === sources.fingerprint
                        ? result
                        : undefined;
                    } catch (error) {
                      if (!signal.aborted) throw error;
                    }
                  },
                  { label: t("Cancel Refresh"), run: () => cancel.abort() },
                );
                if (
                  !draft ||
                  !this.canRefreshDocumentation() ||
                  this.intake.hasPendingDetails(project.id, target.key)
                )
                  return;
                const metadata = await refreshedDocumentation(
                  root,
                  baseline,
                  draft,
                  sources,
                );
                const summary = {
                  text: draft.summary.en,
                  translations: draft.summary,
                  sources: draft.evidence,
                  generatedAt: new Date().toISOString(),
                };
                await this.catalog.edit(project.id, metadata, {
                  baseline,
                  summary,
                  manifest: manifest ?? null,
                  beforeWrite: worker.assertCurrent,
                });
                succeeded = true;
                this.refreshViews();
              } finally {
                await finishDocumentationRefresh(
                  this.catalog.directory,
                  target.key,
                  sources.fingerprint,
                  succeeded,
                );
              }
            },
            stopped,
            30_000,
          );
        } catch (error) {
          if (!stopped.aborted)
            console.warn(
              `Lattix documentation (${target.label}):`,
              errorMessage(error),
            );
        }
      }
    })().finally(() => {
      this.scanningDocumentation = false;
      this.nextDocumentationScan = Date.now() + 30_000;
    });
  }

  private async viewAction(
    raw: unknown,
    webview: vscode.Webview,
  ): Promise<void> {
    const parsed = z
      .object({
        type: z.enum([
          "ready",
          "default",
          "review",
          "group",
          "group-remove",
          "group-collapse",
          "group-pin",
          "drop",
          "sort",
          "menu",
          "project-action",
          "details",
          "refresh",
          "updates",
          "add-project",
          "import-projects",
        ]),
        projectId: uuid.optional(),
        groupId: uuid.optional(),
        collapsed: z.boolean().optional(),
        pinned: z.boolean().optional(),
        sort: z.enum(["alphabetical", "custom"]).optional(),
        drop: z
          .object({
            kind: z.enum(["project", "group", "pinned"]),
            id: z.string().max(45),
            anchor: z.string().max(45).optional(),
            from: uuid.optional(),
            parent: uuid.optional(),
            before: z.boolean().optional(),
          })
          .optional(),
        requestId: z.number().int().nonnegative().optional(),
        action: z.enum(projectActions).optional(),
      })
      .parse(raw) as ViewAction;
    if (parsed.type === "ready") return;
    if (parsed.type === "add-project") return this.intake.add();
    if (parsed.type === "import-projects") return this.intake.importFolder();
    if (parsed.type === "default") return this.organizer.setDefault();
    if (parsed.type === "review") return this.organizer.review();
    if (parsed.type === "group")
      return this.organizer.group(undefined, parsed.groupId);
    if (parsed.type === "drop" && parsed.drop)
      return this.catalog.dropCard(parsed.drop);
    if (parsed.type === "sort" && parsed.sort)
      return this.catalog.sortCards(parsed.sort);
    if (
      parsed.type === "group-pin" &&
      parsed.groupId &&
      parsed.pinned !== undefined
    )
      return this.catalog.pin("group", parsed.groupId, parsed.pinned);
    if (parsed.type === "refresh") {
      trusted();
      await this.refreshUpdates(true);
      return;
    }
    if (
      parsed.type === "group-collapse" &&
      parsed.groupId &&
      parsed.collapsed !== undefined
    ) {
      const data = await this.catalog.read();
      if (!data.groups.some((group) => group.id === parsed.groupId)) return;
      const collapsed = new Set(await this.collapsedGroups());
      if (parsed.collapsed) collapsed.add(parsed.groupId);
      else collapsed.delete(parsed.groupId);
      await this.updateCollapsedGroups([...collapsed]);
      this.refreshViews();
      return;
    }
    const data = await this.catalog.read();
    if (parsed.type === "group-remove" && parsed.groupId) {
      const group = data.groups.find((item) => item.id === parsed.groupId);
      if (!group) throw new Error(t("The group no longer exists."));
      await this.catalog.removeGroup(group.id);
      const collapsed = (await this.collapsedGroups()).filter(
        (id) => id !== group.id,
      );
      await this.updateCollapsedGroups(collapsed);
      this.refreshViews();
      return;
    }
    if (parsed.type === "updates")
      return this.showDependencies(data.dependencies, parsed.projectId);
    if (!parsed.projectId) throw new Error(t("Choose a project."));
    const project = projectById(data, parsed.projectId);
    const scope = groupScope(data, project.id, parsed.groupId);
    if (parsed.type === "details")
      await this.intake.edit(project, { groupId: scope.groupId });
    else if (parsed.type === "menu") {
      const items = await this.projectMenuItems(project, scope);
      void webview.postMessage({
        type: "project-menu",
        requestId: parsed.requestId,
        items,
      });
    } else if (parsed.type === "project-action" && parsed.action) {
      await this.runProjectAction(project, parsed.action, scope);
    }
  }

  private async projectMenuItems(
    project: Project,
    scope: GroupScope,
  ): Promise<ProjectMenuItem[]> {
    const providers = sources(project);
    const artifacts = await this.organizer.artifacts(project);
    const hasFolder = project.targets.some(
      (target) => target.kind === "folder",
    );
    const choices: ProjectMenuItem[] = [];
    const add = (
      section: string,
      items: [ProjectAction, string, string?][],
    ) => {
      for (const [value, label, description] of items)
        choices.push({ section, value, label: t(label), description });
    };
    add("open", [
      ["develop", t("Development")],
      ["storage", t("Storage & cleanup")],
      ["releases", t("Releases")],
      ["worktrees", t("Worktrees")],
      ["open", t("Open in Current Window")],
      ["new", t("Open in New Window")],
      ["add", t("Add to Current Workspace")],
      ["reveal", t("Reveal in File Explorer")],
      ["docs", t("Open Documentation")],
    ]);
    if (project.metadata.links?.length)
      add("open", [["links", t("Project Links…")]]);
    if (artifacts.length)
      add("install", [
        ["vsix", t("Install or Update Latest VSIX"), artifacts[0].version],
        ["vsixVersions", t("VSIX Versions…")],
      ]);
    if (releaseRepository(project))
      add("install", [
        ["downloadLatest", t("Download Latest Release…")],
        ["downloadRelease", t("Download Release Version…")],
      ]);
    if (providers.length)
      add("install", [
        ["latest", t("Install, Update, or Clone into Current Project…")],
        ["versions", t("Package and Git Versions…")],
      ]);
    if (project.metadata.localPackages?.length)
      add("install", [["localPackages", t("Local Installation Methods…")]]);
    add("install", [["updates", t("Dependency History and Updates")]]);
    add("project", [
      ["edit", t("Edit Details")],
      ["json", t("Edit Metadata JSON…")],
      ["link", t("Link Folder or Workspace…")],
      ["relink", t("Relink Location…")],
    ]);
    add("groups", [
      ["group", t("Add to Group…")],
      ["move", t("Move to Group…")],
    ]);
    if (scope.memberships.length)
      add("groups", [
        [
          "unplace",
          t(scope.groupId ? "Remove from This Group" : "Remove from Group…"),
        ],
      ]);
    if (hasFolder) {
      add("agents", [["draft", t("Draft with Agent…")]]);
      if (settings().get("contextoryEnabled", false))
        add("agents", [["ctxReference", t("Add as Contextory Reference…")]]);
    }
    add("remove", [
      [
        scope.pinned ? "unpin" : "pin",
        t(scope.pinned ? "Unpin from Top" : "Pin to Top"),
      ],
      ["remove", t("Remove from Collection…")],
    ]);
    return choices;
  }

  private async pickProjectAction(
    project: Project,
    items: ProjectMenuItem[],
  ): Promise<ProjectAction | undefined> {
    const labels: Record<string, string> = {
      open: "Open",
      install: "Install and downloads",
      project: "Project settings",
      groups: "Groups",
      agents: "Agents",
      remove: "Project collection",
    };
    const choices: (vscode.QuickPickItem & { value?: ProjectAction })[] = [];
    let section: string | undefined;
    for (const item of items) {
      if (item.section !== section) {
        section = item.section;
        choices.push({
          kind: vscode.QuickPickItemKind.Separator,
          label: t(labels[section]),
        });
      }
      choices.push(item);
    }
    return (
      await vscode.window.showQuickPick(choices, {
        title: projectText(project.metadata, "title"),
        matchOnDescription: true,
      })
    )?.value;
  }

  private async detailsActions(
    projectId: string,
    groupId?: string,
    request?: { action?: ProjectAction },
  ): Promise<ProjectDetailsActions | undefined> {
    const data = await this.catalog.read();
    const project = data.projects.find((item) => item.id === projectId);
    if (!project) return;
    const scope = groupScope(data, projectId, groupId);
    const items = await this.projectMenuItems(project, scope);
    const details = {
      items,
      groups: scope.memberships.map((group) => groupPath(data.groups, group)),
    };
    if (!request) return details;
    const action =
      request.action ?? (await this.pickProjectAction(project, items));
    if (!action || !items.some((item) => item.value === action)) return details;
    await this.runProjectAction(project, action, scope);
    this.refreshViews();
    if (
      action === "group" ||
      action === "move" ||
      action === "unplace" ||
      action === "link" ||
      action === "relink" ||
      action === "json" ||
      action === "remove" ||
      action === "pin" ||
      action === "unpin"
    ) {
      return this.detailsActions(projectId, groupId);
    }
    return details;
  }

  private async choosePlacement(
    scope: GroupScope,
    title: string,
  ): Promise<string | undefined> {
    if (scope.groupId || scope.memberships.length <= 1)
      return scope.groupId ?? scope.memberships[0]?.id;
    return select(
      t(title),
      scope.memberships.map((value) => ({
        label: groupPath(scope.groups, value),
        value: value.id,
      })),
    );
  }

  private async runProjectAction(
    project: Project,
    action: ProjectAction,
    scope: GroupScope,
  ): Promise<void> {
    switch (action) {
      case "open":
        return this.organizer.open(project, "current");
      case "new":
      case "add":
      case "reveal":
        return this.organizer.open(project, action);
      case "docs":
        return this.intake.edit(project, {
          groupId: scope.groupId,
          initialTab: "documentation",
        });
      case "links":
        return this.organizer.links(project);
      case "localPackages":
        return this.organizer.localPackages(project);
      case "link": {
        const target = await this.organizer.pickTarget();
        if (target) await this.catalog.link(project.id, target);
        return;
      }
      case "relink": {
        const target = await this.organizer.target(project);
        if (target) await this.organizer.repair(project, target);
        return;
      }
      case "group":
        return this.organizer.place(project.id);
      case "move": {
        const from = await this.choosePlacement(
          scope,
          "Choose the group to move from",
        );
        if (!scope.memberships.length || from)
          await this.organizer.place(project.id, from, true);
        return;
      }
      case "unplace": {
        const from = await this.choosePlacement(
          scope,
          "Choose the group to remove this project from",
        );
        if (from) await this.catalog.place(project.id, undefined, from);
        return;
      }
      case "edit":
        return this.intake.edit(project, { groupId: scope.groupId });
      case "draft":
        trusted();
        return this.intake.edit(project, {
          groupId: scope.groupId,
          startDraft: true,
        });
      case "pin":
      case "unpin":
        return this.catalog.pin("project", project.id, action === "pin");
      case "json": {
        const folder = projectMetadataTarget(project);
        const manifest = folder
          ? await projectRoot(folder).then(readMetadata)
          : undefined;
        const text = await vscode.window.showInputBox({
          title: t("Edit project metadata"),
          value: JSON.stringify(project.metadata),
          validateInput: (value) => {
            try {
              metadataSchema.parse(JSON.parse(value));
              return undefined;
            } catch (error) {
              return errorMessage(error);
            }
          },
        });
        if (text !== undefined)
          await this.catalog.edit(
            project.id,
            metadataSchema.parse(JSON.parse(text)),
            {
              baseline: project,
              summary: project.summary,
              manifest: manifest ?? null,
            },
          );
        return;
      }
      case "remove":
        if (
          await confirm(
            t(
              "Remove {0} from Lattix?",
              projectText(project.metadata, "title"),
            ),
            t("Dependency history for its local targets remains available."),
            t("Remove"),
          )
        ) {
          await this.catalog.change((data) => {
            data.projects = data.projects.filter(
              (item) => item.id !== project.id,
            );
            data.placements = data.placements.filter(
              (item) => item.projectId !== project.id,
            );
          });
        }
        return;
      case "ctxReference": {
        const reference = await this.organizer.folder(project);
        const owner = reference && (await this.consumer());
        if (!reference || !owner) return;
        if (reference.key === owner.key)
          throw new Error(t("Choose a different Contextory consumer project."));
        const title = projectText(project.metadata, "title");
        if (
          !(await confirm(
            t("Add {0} as a Contextory reference?", title),
            t(
              "Contextory project: {0}\nRead-only reference: {1}",
              owner.label,
              reference.label,
            ),
            t("Add Reference"),
          ))
        )
          return;
        await this.agents.companion.reference(
          targetFile(owner),
          targetFile(reference),
          title,
        );
        void vscode.window.showInformationMessage(
          t("Contextory reference added."),
        );
        return;
      }
      case "vsix":
      case "vsixVersions":
        return this.organizer.installVsix(project, action === "vsix");
      case "downloadLatest":
      case "downloadRelease":
        return this.downloadRelease(project, action === "downloadLatest");
      case "latest":
      case "versions":
        return this.installFrom(project, action === "versions");
      case "updates":
        return this.showDependencies(
          (await this.catalog.read()).dependencies,
          project.id,
        );
    }
  }

  private async downloadRelease(
    project: Project,
    latest: boolean,
  ): Promise<void> {
    const repository = releaseRepository(project);
    if (!repository)
      throw new Error(
        t("A GitHub repository is required for release downloads."),
      );
    const releases = new GitHubReleases(repository, async () => {
      const existing = await vscode.authentication.getSession(
        "github",
        ["repo"],
        { silent: true },
      );
      if (existing) return existing.accessToken;
      const signIn = t("Sign in to GitHub");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "GitHub could not find the releases. Sign in to access a private repository.",
          ),
          signIn,
        )) !== signIn
      )
        return;
      return (
        await vscode.authentication.getSession("github", ["repo"], {
          createIfNone: true,
        })
      ).accessToken;
    });
    const get = (selection: Parameters<GitHubReleases["get"]>[0]) =>
      vscode.window.withProgress(
        {
          title: t("Loading GitHub releases…"),
          location: vscode.ProgressLocation.Window,
        },
        () => releases.get(selection),
      );
    let available = await get(latest ? "latest" : "list");
    if (!available.length && latest)
      throw new Error(t("No GitHub release was found."));
    let release = available[0];
    if (!latest) {
      const picked = await select(t("Choose a release version"), [
        ...available.map((value) => ({
          label: value.name,
          description: value.tag,
          value: value.tag,
        })),
        { label: t("Enter a release tag…"), value: "" },
      ]);
      if (picked === undefined) return;
      if (picked) release = available.find((item) => item.tag === picked)!;
      else {
        const tag = (
          await vscode.window.showInputBox({ title: t("Release tag") })
        )?.trim();
        if (!tag) return;
        available = await get({ tag });
        if (!available.length)
          throw new Error(t("No GitHub release was found."));
        release = available[0];
      }
    }
    if (!release.assets.length)
      throw new Error(t("This release has no uploaded files."));
    const asset =
      release.assets.length === 1
        ? release.assets[0]
        : await select(
            t("Choose a file to download from {0}", release.tag),
            release.assets.map((value) => ({
              label: value.name,
              description: t(
                "{0} bytes",
                new Intl.NumberFormat(locale()).format(value.size),
              ),
              value,
            })),
          );
    if (
      asset &&
      !(await vscode.env.openExternal(
        vscode.Uri.parse(releases.downloadUrl(release, asset)),
      ))
    ) {
      throw new Error(t("VS Code could not open the release download."));
    }
  }

  private async consumer(): Promise<Target | undefined> {
    const folders = (vscode.workspace.workspaceFolders ?? []).filter(
      (item) => item.uri.scheme === "file",
    );
    if (folders.length === 1)
      return localTarget(folders[0].uri.fsPath, "folder");
    if (folders.length > 1) {
      const choice = await select(
        t("Choose the consumer workspace folder"),
        folders.map((value) => ({
          label: value.name,
          description: value.uri.fsPath,
          value,
        })),
      );
      return choice ? localTarget(choice.uri.fsPath, "folder") : undefined;
    }
    return this.organizer.pickTarget("folder");
  }

  private async installFrom(
    provider: Project,
    pickVersion: boolean,
    record?: Dependency,
  ): Promise<void> {
    trusted();
    const options = sources(provider);
    const source =
      record?.source ??
      (options.length === 1
        ? options[0]
        : await select(
            t("How should Lattix consume this project?"),
            options.map((value) => ({
              label:
                value.manager === "git"
                  ? t("Git checkout")
                  : value.manager + " package",
              description: value.manager === "git" ? value.url : value.name,
              value,
            })),
          ));
    if (!source) return;
    const target = record
      ? await localTarget(record.root, "folder")
      : await this.consumer();
    if (!target) return;
    if (provider.targets.some((item) => item.key === target.key))
      throw new Error(t("Choose a different consumer project."));
    const root = targetFile(target);
    const data = await this.catalog.read();
    const consumerId =
      record?.consumerId ??
      data.projects.find((project) =>
        project.targets.some((item) => item.key === target.key),
      )?.id;
    let interpreter = record?.interpreter;
    let destination = record?.destination;
    if (source.manager === "pip" && !interpreter) {
      const venv = path.join(
        root,
        ".venv",
        process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
      );
      interpreter = await vscode.window.showInputBox({
        title: t("Python interpreter to modify"),
        value: (await exists(venv))
          ? venv
          : settings().get("pythonExecutable", "python"),
        prompt: t("Enter the exact Python executable for this environment."),
      });
      if (!interpreter) return;
    }
    if (source.manager === "git" && !destination) {
      destination = await vscode.window.showInputBox({
        title: t("Git checkout destination within {0}", path.basename(root)),
        value: provider.metadata.slug,
      });
      if (!destination) return;
    }
    const input = {
      providerId: provider.id,
      consumerId,
      root,
      source,
      interpreter,
      destination,
    };
    let plan = await backgroundProgress(t("Checking available versions"), () =>
      this.dependencies.plan(input, undefined, undefined, pickVersion),
    );
    if (pickVersion) {
      const picked = await select(
        t("Available versions"),
        plan.candidates.map((value) => ({
          label: value.label,
          description:
            plan.hasDefault && value.value === plan.chosen.value
              ? t("Latest for current policy")
              : value.value === plan.installed
                ? t("Installed")
                : undefined,
          value,
        })),
      );
      if (!picked) return;
      plan = await this.dependencies.plan(
        input,
        picked.ref ? undefined : picked.value,
        picked.ref,
      );
    }
    await this.applyDependency(plan, provider, true);
  }

  private async applyDependency(
    plan: DependencyPlan,
    provider: Project,
    ask: boolean,
  ): Promise<Dependency | undefined> {
    const detail =
      plan.input.root +
      (plan.input.destination
        ? "\n" + t("Checkout: {0}", plan.input.destination)
        : "") +
      (plan.input.interpreter
        ? "\n" + t("Python: {0}", plan.input.interpreter)
        : "") +
      "\n\n" +
      (plan.installed ?? t("New install")) +
      " → " +
      plan.chosen.label +
      "\n" +
      plan.chosen.value +
      (plan.declared
        ? "\n" +
          t("Current declaration: {0}", plan.declared) +
          (!plan.preserveRange && plan.installed !== plan.chosen.value
            ? "\n" + t("New declaration: {0}", plan.chosen.value)
            : "")
        : "");
    const title = projectText(provider.metadata, "title");
    if (
      ask &&
      !(await confirm(
        t("Apply dependency operation for {0}?", title),
        detail,
        t("Apply"),
      ))
    )
      return;
    return backgroundProgress(t("Updating {0}", title), () =>
      this.dependencies.apply(plan, provider),
    );
  }

  private scheduleRefresh(): void {
    if (!this.updating)
      void this.refreshUpdates(false).catch((error) =>
        console.warn("Lattix update check:", errorMessage(error)),
      );
  }

  private async refreshUpdates(force: boolean): Promise<void> {
    if (this.updating) return;
    this.updating = true;
    if (force) this.refreshViews();
    try {
      const { dependencies } = await this.catalog.read();
      const candidates = dependencies.filter(
        (item) =>
          force ||
          !item.checkedAt ||
          Date.now() - Date.parse(item.checkedAt) > 30 * 60000,
      );
      for (const item of candidates) {
        if (this.documentationRefresh.signal.aborted) return;
        await this.workers.run(
          item.root,
          async (worker) => {
            const current = (await this.catalog.read()).dependencies.find(
              (d) => d.id === item.id,
            );
            if (!current || current.checkedAt !== item.checkedAt) return;
            if (
              !force &&
              current.checkedAt &&
              Date.now() - Date.parse(current.checkedAt) <= 30 * 60000
            )
              return;
            await this.dependencies.refresh(current, worker.assertCurrent);
          },
          this.documentationRefresh.signal,
        );
      }
    } finally {
      this.updating = false;
      this.refreshViews();
    }
  }

  private async showDependencies(
    records: Dependency[],
    projectId?: string,
  ): Promise<void> {
    const status = {
      current: "Up to date",
      unknown: "Unknown",
      failed: "Failed",
    };
    const choices = records
      .filter(
        (value) =>
          !projectId ||
          value.providerId === projectId ||
          value.consumerId === projectId,
      )
      .map((value) => ({
        label:
          value.source.manager === "git"
            ? (value.destination ?? t("Git checkout"))
            : value.source.name,
        description:
          (value.installed ?? t("Unknown")) +
          (value.status === "available"
            ? " → " + value.available
            : " · " + t(status[value.status])),
        detail:
          value.root +
          (value.requiresRangeChange
            ? " · " + t("Requires npm range change")
            : ""),
        value,
      }));
    if (!choices.length) {
      void vscode.window.showInformationMessage(
        t("No tracked dependencies for this project."),
      );
      return;
    }
    const record = await select(t("Dependency history and updates"), choices);
    if (!record) return;
    const action = await select(t("Tracked dependency"), [
      { label: t("Review change evidence and history"), value: "evidence" },
      { label: t("Install or Update Latest"), value: "latest" },
      { label: t("Choose a Specific Version…"), value: "versions" },
    ]);
    if (action === "evidence") {
      const text = JSON.stringify(record, null, 2);
      await vscode.window.showTextDocument(
        await vscode.workspace.openTextDocument({
          language: "json",
          content: text,
        }),
      );
    }
    if (action === "latest" || action === "versions") {
      const provider = projectById(
        await this.catalog.read(),
        record.providerId,
      );
      await this.installFrom(provider, action === "versions", record);
    }
  }

  async agentTool(tool: string, raw: unknown): Promise<unknown> {
    const data = await this.catalog.read();
    switch (tool) {
      case "lattix_dependency_graph_get":
        return dependencyGraph(data);
      case "lattix_projects_list": {
        const {
          query,
          offset = 0,
          limit = 30,
        } = z
          .object({
            query: z.string().optional(),
            offset: z.number().int().nonnegative().optional(),
            limit: z.number().int().min(1).max(100).optional(),
          })
          .parse(raw);
        const projects = data.projects.filter(
          (item) =>
            !query || projectMatches(item.metadata, query.toLocaleLowerCase()),
        );
        return {
          projects: projects.slice(offset, offset + limit),
          total: projects.length,
          offset,
          groups: data.groups,
          placements: data.placements,
        };
      }
      case "lattix_project_get": {
        const project = projectById(
          data,
          z.object({ projectId: uuid }).parse(raw).projectId,
        );
        const folder = project.targets.find((item) => item.kind === "folder");
        const contextory = folder
          ? await this.agents.companion
              .documentation(targetFile(folder))
              .catch(() => undefined)
          : undefined;
        return {
          project,
          sources: sources(project),
          contextory,
          artifacts: await this.organizer.artifacts(project),
        };
      }
      case "lattix_metadata_preview": {
        const { projectId, metadata, evidence } = z
          .object({
            projectId: uuid,
            metadata: z.unknown(),
            evidence: z.array(z.string().max(500)).max(40).optional(),
          })
          .parse(raw);
        return {
          current: projectById(data, projectId).metadata,
          proposed: requireBilingualMetadata(
            validatedMetadata(data, metadata, projectId),
          ),
          evidence,
        };
      }
      case "lattix_dependencies_list": {
        const { projectId } = z
          .object({ projectId: uuid.optional() })
          .parse(raw);
        return data.dependencies.filter(
          (item) => !projectId || item.consumerId === projectId,
        );
      }
      case "lattix_change_context_get": {
        const id = z.object({ relationshipId: uuid }).parse(raw).relationshipId;
        const relationship = data.dependencies.find((item) => item.id === id);
        if (!relationship) throw new Error("Relationship not found.");
        return relationship;
      }
      case "lattix_operation_plan":
        return this.propose(data, request.parse(raw));
      case "lattix_operation_apply":
      case "lattix_operation_get": {
        const { planId } = z.object({ planId: uuid }).parse(raw);
        const plan = this.plans.get(planId);
        if (!plan) throw new Error("Plan not found in this editor window.");
        if (tool === "lattix_operation_apply" && plan.state === "planned") {
          trusted();
          if (Date.now() - plan.at > 10 * 60000)
            throw new Error("The plan expired. Request a fresh preview.");
          plan.state = "review";
          void this.runAgentOperation(plan);
        }
        const { run, ...visible } = plan;
        return visible;
      }
      default:
        throw new Error("Unknown Lattix tool.");
    }
  }

  private async propose(data: CatalogData, input: Requested): Promise<unknown> {
    trusted();
    const project = input.projectId
      ? projectById(data, input.projectId)
      : undefined;
    let specification: Pick<Operation, "title" | "detail" | "run" | "preview">;
    if (input.kind === "create" || input.kind === "add") {
      if (!input.location || !path.isAbsolute(input.location))
        throw new Error("An absolute location on this host is required.");
      if (input.kind === "create") {
        const parent = await localTarget(input.location, "folder");
        const metadata = requireBilingualMetadata(
          validatedMetadata(data, input.metadata),
        );
        specification = {
          title: t("Create {0}?", projectText(metadata, "title")),
          detail: path.join(parent.label, metadata.slug),
          preview: metadata,
          run: () => this.organizer.createAt(parent.label, metadata),
        };
      } else {
        const target = await localTarget(
          input.location,
          /\.code-workspace$/i.test(input.location) ? "workspace" : "folder",
        );
        const preview = await inspectIntake(target, []);
        if (preview.issue) throw new Error(preview.issue);
        const metadata =
          input.metadata === undefined
            ? validatedMetadata(data, preview.metadata)
            : requireBilingualMetadata(validatedMetadata(data, input.metadata));
        specification = {
          title: t("Add {0} to Lattix?", projectText(metadata, "title")),
          detail: target.label,
          preview: metadata,
          run: () =>
            this.catalog.add(
              metadata,
              target,
              input.groupId,
              undefined,
              preview.manifest ?? null,
            ),
        };
      }
    } else {
      if (!project) throw new Error("An explicit project ID is required.");
      if (input.kind === "dependency") {
        if (!input.providerId || !input.targetId)
          throw new Error(
            "Explicit provider and consumer target IDs are required.",
          );
        const provider = projectById(data, input.providerId);
        const target = project.targets.find(
          (item) => item.id === input.targetId && item.kind === "folder",
        );
        const source = sources(provider)[input.sourceIndex ?? 0];
        if (!source || !target || project.id === provider.id)
          throw new Error("Select a source and a different consumer folder.");
        const plan = await this.dependencies.plan(
          {
            providerId: provider.id,
            consumerId: project.id,
            root: targetFile(target),
            source,
            interpreter: input.interpreter,
            destination: input.destination,
          },
          input.version,
        );
        specification = {
          title: t(
            "Apply dependency operation for {0}?",
            projectText(provider.metadata, "title"),
          ),
          detail:
            target.label +
            "\n" +
            (input.interpreter ?? input.destination ?? "") +
            "\n" +
            (plan.installed ?? t("New install")) +
            " → " +
            plan.chosen.label,
          preview: plan,
          run: () => this.applyDependency(plan, provider, false),
        };
      } else if (input.kind === "place") {
        const group = data.groups.find((item) => item.id === input.groupId);
        if (!group) throw new Error("Choose a valid group ID.");
        specification = {
          title: t(
            "Add {0} to {1}?",
            projectText(project.metadata, "title"),
            group.name,
          ),
          detail: group.name,
          run: () => this.catalog.place(project.id, group.id),
        };
      } else {
        const metadata = requireBilingualMetadata(
          validatedMetadata(data, input.metadata, project.id),
        );
        const folder =
          input.kind === "saveMetadata"
            ? project.targets.find(
                (item) => item.id === input.targetId && item.kind === "folder",
              )
            : projectMetadataTarget(project);
        if (input.kind === "saveMetadata" && !folder)
          throw new Error(t("A project folder target is required."));
        const manifest = folder
          ? await projectRoot(folder).then(readMetadata)
          : undefined;
        specification = {
          title: t(
            "Update metadata for {0}?",
            projectText(project.metadata, "title"),
          ),
          detail:
            (folder?.label ?? project.metadata.slug) +
            "\n\n" +
            JSON.stringify(metadata, null, 2).slice(0, 4000),
          preview: metadata,
          run: () =>
            this.catalog.edit(project.id, metadata, {
              baseline: project,
              summary: project.summary,
              manifest: manifest ?? null,
              targetId: input.kind === "saveMetadata" ? folder?.id : undefined,
            }),
        };
      }
    }
    if (this.plans.size >= 100) {
      const old = [...this.plans.values()].find(
        (item) => item.state !== "running" && item.state !== "review",
      );
      if (old) this.plans.delete(old.id);
      else throw new Error("Too many pending Lattix operations.");
    }
    const plan: Operation = {
      ...specification,
      id: randomUUID(),
      at: Date.now(),
      state: "planned",
    };
    this.plans.set(plan.id, plan);
    const { run, ...visible } = plan;
    return visible;
  }

  private async runAgentOperation(plan: Operation): Promise<void> {
    try {
      if (!(await confirm(plan.title, plan.detail, t("Apply Lattix Plan")))) {
        plan.state = "declined";
        return;
      }
      trusted();
      plan.state = "running";
      plan.result = await plan.run();
      plan.state = "done";
    } catch (error) {
      plan.error = errorMessage(error);
      plan.state = "failed";
    } finally {
      this.refreshViews();
    }
  }
}
