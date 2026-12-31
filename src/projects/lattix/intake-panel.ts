import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import * as vscode from "vscode";
import { z } from "zod";
import { dependencyGraph } from "../dependency-graph";
import type { Agents } from "./agent";
import { backgroundProgress } from "./background-progress";
import {
  discover,
  errorMessage,
  localTarget,
  projectRoot,
  smallText,
  targetFile,
} from "./host";
import {
  projectDocumentationRoots,
  resolveProjectDocumentation,
} from "./documentation";
import { projectStorageLocations, scanFolderStorage } from "./folder-size";
import { projectActivity } from "./project-activity";
import { GitActivityController } from "./git-activity";
import type { GitActivityViewAction } from "./git-activity";
import { fillImportMetadata, inspectIntake, intakeMetadata } from "./intake";
import type {
  BatchRow,
  IntakeFields,
  IntakeMessage,
  IntakePreview,
  ProjectDetailsActions,
  ProjectDraft,
  WorkspaceLocation,
} from "./intake-contract";
import { projectMetadataTarget } from "./model";
import type { Candidate, Metadata, Project, Summary, Target } from "./model";
import type { Organizer } from "./organizer";
import { renderWebview } from "./webview-page";
import { locale, projectText, t } from "./i18n";
import { projectActions } from "./view-contract";
import type { ProjectAction } from "./view-contract";

const fields = z.object({
  title: z.string().max(2048),
  titlePt: z.string().max(2048),
  slug: z.string().max(100),
  description: z.string().max(12000),
  descriptionPt: z.string().max(12000),
  summary: z.string().max(5000),
  summaryPt: z.string().max(5000),
  tags: z.string().max(4800),
  repository: z.string().max(2048),
  details: z.string().max(180000),
});
const request = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("open-mapped-project"),
    revision: z.number(),
    projectId: z.string().uuid(),
  }),
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("reload-project"), revision: z.number() }),
  z.object({ type: z.literal("cancel") }),
  z.object({ type: z.literal("cancel-draft"), revision: z.number() }),
  z.object({ type: z.literal("project-actions"), revision: z.number() }),
  z.object({
    type: z.literal("project-action"),
    revision: z.number(),
    action: z.enum(projectActions).optional(),
  }),
  z.object({
    type: z.literal("open-workspace"),
    revision: z.number(),
    section: z.enum([
      "development",
      "storage",
      "worktrees",
      "versions",
      "dependencies",
    ]),
  }),
  z.object({ type: z.literal("refresh-project-size"), revision: z.number() }),
  z.object({
    type: z.literal("refresh-project-activity"),
    revision: z.number(),
  }),
  z.object({
    type: z.literal("git-activity-action"),
    revision: z.number(),
    action: z.discriminatedUnion("type", [
      z.object({ type: z.literal("ready") }),
      z.object({ type: z.literal("refresh") }),
      z.object({
        type: z.literal("select-repository"),
        path: z.string().min(1).max(4096),
      }),
      z.object({
        type: z.literal("select-worktree"),
        path: z.string().min(1).max(4096),
      }),
      z.object({
        type: z.literal("focus-commit"),
        hash: z.string().regex(/^[0-9a-f]{40,64}$/i),
      }),
    ]),
  }),
  z.object({
    type: z.literal("load-project-documentation"),
    revision: z.number(),
  }),
  z.object({ type: z.literal("cancel-analysis"), revision: z.number() }),
  z.object({
    type: z.literal("browse"),
    kind: z.enum(["folder", "workspace"]),
  }),
  z.object({ type: z.literal("workspace"), uri: z.string().max(4000) }),
  z.object({ type: z.literal("draft"), revision: z.number(), fields }),
  z.object({
    type: z.literal("save"),
    revision: z.number(),
    fields,
    addToWorkspace: z.boolean(),
  }),
  z.object({
    type: z.literal("import"),
    revision: z.number(),
    ids: z.array(z.string().uuid()).max(500),
    draft: z.boolean(),
  }),
  z.object({
    type: z.literal("ignore"),
    revision: z.number(),
    ids: z.array(z.string().uuid()).max(500),
  }),
]);
type ProjectState = Extract<IntakeMessage, { type: "project" }>;
type PanelState = ProjectState | Extract<IntakeMessage, { type: "batch" }>;
type DraftJob = {
  target: Target;
  projectId?: string;
  metadata: Metadata;
  summary?: Summary;
  controller: AbortController;
  result?: ProjectDraft;
};
type Session = {
  panel: vscode.WebviewPanel;
  state?: PanelState;
  revision: number;
  draft?: DraftJob;
  analysis?: AbortController;
  baseline?: Project;
  manifest?: Metadata;
  result?: ProjectDraft;
  startDraft?: boolean;
  initialTab?: "overview" | "documentation" | "activity";
  groupId?: string;
  projectDocumentation?: AbortController;
  folderStorageScan?: AbortController;
  activityScan?: AbortController;
  folderStorage?: Extract<IntakeMessage, { type: "project-size" }>;
  activity?: Extract<IntakeMessage, { type: "project-activity" }>;
  gitActivity?: GitActivityController;
  acting?: boolean;
  selecting?: boolean;
  saving?: boolean;
  externalChange?: boolean;
};
type DetailsOptions = {
  startDraft?: boolean;
  groupId?: string;
  initialTab?: "overview" | "documentation" | "activity";
};
type DetailsActions = {
  workspace(root: string, section: string): Promise<void>;
  actions(
    projectId: string,
    groupId?: string,
    request?: { action?: ProjectAction },
  ): Promise<ProjectDetailsActions | undefined>;
};

export class IntakePanel implements vscode.Disposable {
  private session?: Session;
  private disposed = false;
  private readonly drafts = new Map<string, DraftJob>();

  constructor(
    private readonly extension: vscode.Uri,
    private readonly globalStorage: vscode.Uri,
    private readonly organizer: Organizer,
    private readonly agents: Agents,
    private readonly details: DetailsActions,
  ) {}

  hasPendingDetails(projectId: string, targetKey: string): boolean {
    return (
      this.session?.baseline?.id === projectId || this.drafts.has(targetKey)
    );
  }

  async catalogChanged(): Promise<void> {
    const session = this.session;
    const state = session?.state;
    if (!session?.baseline || state?.type !== "project" || session.saving)
      return;
    const data = await this.organizer.catalog.read();
    if (this.session !== session || session.state !== state || session.saving)
      return;
    this.post(session, {
      type: "project-dependencies",
      revision: state.revision,
      focusId: session.baseline.id,
      graph: await dependencyGraph(data),
    });
    const current = data.projects.find(
      (project) => project.id === session.baseline!.id,
    );
    if (current) session.panel.title = this.detailsTitle(current.metadata);
    if (
      !isDeepStrictEqual(current, session.baseline) &&
      !session.externalChange
    ) {
      session.externalChange = true;
      this.post(session, { type: "project-changed", revision: state.revision });
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const job of this.drafts.values()) job.controller.abort();
    this.drafts.clear();
    this.session?.panel.dispose();
  }

  private open(title: string, resourceRoots: vscode.Uri[] = []): Session {
    if (this.session) this.session.panel.dispose();
    const panel = vscode.window.createWebviewPanel(
      "lattix.intake",
      title,
      { viewColumn: vscode.ViewColumn.Active, preserveFocus: false },
      { retainContextWhenHidden: true },
    );
    const session: Session = { panel, revision: 0 };
    this.session = session;
    const subscription = panel.webview.onDidReceiveMessage(
      (value) =>
        void this.handle(session, value).catch((error) => {
          this.post(session, { type: "error", message: errorMessage(error) });
        }),
    );
    panel.onDidDispose(() => {
      session.analysis?.abort();
      session.projectDocumentation?.abort();
      session.folderStorageScan?.abort();
      session.activityScan?.abort();
      subscription.dispose();
      if (this.session === session) this.session = undefined;
    });
    renderWebview(panel.webview, this.extension, {
      title,
      script: "portfolio-intake.js",
      style: "intake.css",
      styles: ["git-activity.css"],
      resourceRoots,
    });
    return session;
  }

  private detailsTitle(metadata: Metadata): string {
    return projectText(metadata, "title") + " · " + t("Project Details");
  }

  private post(session: Session, data: IntakeMessage): void {
    if (this.session === session) void session.panel.webview.postMessage(data);
  }

  async add(resource?: vscode.Uri): Promise<void> {
    if (
      !resource &&
      this.session?.state?.type === "project" &&
      !this.session.baseline
    ) {
      this.session.panel.reveal();
      return;
    }
    const explicit = resource
      ? await localTarget(
          resource.fsPath,
          /\.code-workspace$/i.test(resource.fsPath) ? "workspace" : "folder",
        )
      : undefined;
    const workspace = (vscode.workspace.workspaceFolders ?? []).filter(
      (folder) => folder.uri.scheme === "file",
    );
    const active =
      vscode.window.activeTextEditor &&
      vscode.workspace.getWorkspaceFolder(
        vscode.window.activeTextEditor.document.uri,
      );
    const initial =
      active?.uri.scheme === "file"
        ? active
        : workspace.length === 1
          ? workspace[0]
          : undefined;
    const locations = workspace.map((folder) => ({
      name: folder.name,
      label: folder.uri.fsPath,
      uri: folder.uri.toString(),
    }));
    const session = this.open(t("Add Project"));
    await this.project(
      session,
      locations,
      explicit ??
        (initial
          ? await localTarget(initial.uri.fsPath, "folder").catch(
              () => undefined,
            )
          : undefined),
    );
  }

  async edit(
    project: Pick<Project, "id">,
    options: DetailsOptions = {},
  ): Promise<void> {
    const current = this.session;
    if (current?.baseline?.id === project.id) {
      current.panel.reveal();
      if ("groupId" in options && options.groupId !== current.groupId) {
        current.groupId = options.groupId;
        if (current.state?.type === "project")
          await this.projectActions(current, current.state);
      }
      if (options.startDraft) {
        if (current.state)
          this.post(current, {
            type: "start-draft",
            revision: current.state.revision,
          });
        else current.startDraft = true;
      }
      if (options.initialTab === "documentation") {
        current.initialTab = options.initialTab;
        if (current.state)
          this.post(current, {
            type: "show-documentation",
            revision: current.state.revision,
          });
      }
      if (options.initialTab === "activity") {
        current.initialTab = options.initialTab;
        if (current.state)
          this.post(current, {
            type: "show-activity",
            revision: current.state.revision,
          });
      }
      return;
    }
    const baseline = (await this.organizer.catalog.read()).projects.find(
      (item) => item.id === project.id,
    );
    if (!baseline) throw new Error(t("This project is no longer in Lattix."));
    const target =
      projectMetadataTarget(baseline) ??
      (await this.organizer.target(baseline, undefined, false));
    if (!target) throw new Error(t("This project has no linked location."));
    const resourceRoots = [this.globalStorage];
    try {
      const roots = await projectDocumentationRoots(target);
      resourceRoots.push(...roots.map((root) => vscode.Uri.file(root)));
    } catch {
      /* Keep Project Details available when a linked target needs repair. */
    }
    const session = this.open(
      this.detailsTitle(baseline.metadata),
      resourceRoots,
    );
    session.baseline = baseline;
    session.startDraft = options.startDraft;
    session.initialTab = options.initialTab;
    session.groupId = options.groupId;
    await this.project(session, [], target);
  }

  async importFolder(resource?: vscode.Uri): Promise<void> {
    const folder = resource
      ? await localTarget(resource.fsPath, "folder")
      : await this.organizer.location(
          "folder",
          t("Choose Folder to Scan for Projects"),
        );
    if (!folder) return;
    const session = this.open(t("Import Projects from Folder"));
    try {
      await this.batch(
        session,
        await discover(targetFile(folder), 8),
        folder.label,
        false,
      );
    } catch (error) {
      this.post(session, { type: "error", message: errorMessage(error) });
    }
  }

  async review(): Promise<void> {
    const session = this.open(t("Review Discovered Projects"));
    const source =
      (await this.organizer.catalog.read()).discovery.folder ??
      t("Default projects folder");
    await this.batch(session, this.organizer.candidates, source, true);
  }

  async importContextory(root: string): Promise<void> {
    const projects = await this.agents.companion.projects(root);
    if (!projects)
      throw new Error(
        t(
          "Enable Lattix’s Contextory integration and open a connected local workspace.",
        ),
      );
    const candidates = await Promise.all(
      projects.map(async (project) => ({
        target: await localTarget(project.root, "folder"),
        marker: "Contextory · " + project.name,
      })),
    );
    const session = this.open(t("Import Contextory Projects"));
    await this.batch(
      session,
      candidates,
      t("Projects attached to Contextory"),
      false,
      t("Import Contextory Projects"),
    );
  }

  private async project(
    session: Session,
    locations: WorkspaceLocation[],
    target?: Target,
  ): Promise<void> {
    session.externalChange = false;
    session.folderStorageScan?.abort();
    session.folderStorageScan = undefined;
    session.folderStorage = undefined;
    session.activityScan?.abort();
    session.activity = undefined;
    session.gitActivity = undefined;
    session.draft = undefined;
    session.result = undefined;
    const revision = ++session.revision;
    const baseline = session.baseline;
    let preview: IntakePreview | undefined;
    if (target) {
      const { manifest, ...project } = await inspectIntake(
        target,
        baseline ? [] : (await this.organizer.catalog.read()).projects,
        baseline?.metadata,
      );
      preview = {
        ...project,
        canDraft: project.canDraft && vscode.workspace.isTrusted,
      };
      session.manifest = manifest;
      if (baseline && manifest)
        session.baseline = { ...baseline, metadata: manifest };
    }
    session.state = {
      type: "project",
      revision,
      preview,
      locations,
      editing: Boolean(baseline),
      summary: baseline?.summary,
      initialTab: session.initialTab,
    };
    session.folderStorage =
      baseline && preview?.target
        ? { type: "project-size", revision, status: "loading", roots: [] }
        : undefined;
    session.draft = preview?.canDraft
      ? this.drafts.get(preview.target.key)
      : undefined;
    if (session.startDraft && preview?.canDraft && !session.draft)
      void this.runDraft(session, preview, baseline?.summary);
    this.showProject(session, session.state);
    if (baseline && preview?.target && session.state.type === "project") {
      void this.loadFolderStorage(session, session.state, preview.target);
      void this.loadProjectActivity(session, session.state, preview.target);
    }
  }

  private matchesDraft(
    session: Session,
    state: ProjectState,
    job: DraftJob,
  ): boolean {
    return (
      session.baseline?.id === job.projectId &&
      isDeepStrictEqual(state.preview?.metadata, job.metadata) &&
      isDeepStrictEqual(state.summary, job.summary)
    );
  }

  private showProject(session: Session, state: ProjectState): void {
    const job = session.draft;
    let draft: ProjectState["draft"];
    if (job && !job.result) draft = "running";
    else if (job?.result) {
      if (this.matchesDraft(session, state, job))
        draft = session.result = job.result;
      else draft = "stale";
    }
    this.post(session, { ...state, draft });
    if (session.baseline)
      void this.organizer.catalog
        .read()
        .then(dependencyGraph)
        .then((graph) => {
          if (
            this.session === session &&
            session.state?.revision === state.revision
          )
            this.post(session, {
              type: "project-dependencies",
              revision: state.revision,
              focusId: session.baseline!.id,
              graph,
            });
        })
        .catch((error) =>
          this.post(session, { type: "error", message: errorMessage(error) }),
        );
    if (session.folderStorage?.revision === state.revision)
      this.post(session, session.folderStorage);
    if (session.activity?.revision === state.revision)
      this.post(session, session.activity);
    if (session.gitActivity)
      this.post(session, {
        type: "project-git-activity",
        revision: state.revision,
        state: session.gitActivity.state(),
      });
  }

  private async loadProjectActivity(
    session: Session,
    state: ProjectState,
    target: Target,
  ): Promise<void> {
    session.activityScan?.abort();
    const controller = new AbortController();
    session.activityScan = controller;
    const loading = {
      type: "project-activity" as const,
      revision: state.revision,
      roots: [],
      loading: true,
    };
    session.activity = loading;
    this.post(session, loading);
    const locations = await projectStorageLocations(
      target,
      controller.signal,
    ).catch(() => []);
    const roots: NonNullable<Session["activity"]>["roots"] = [];
    for (const location of locations) {
      if (controller.signal.aborted) return;
      roots.push({
        label: location.label,
        ...(location.root && (await projectActivity(location.root))),
      });
    }
    if (controller.signal.aborted || session.state !== state) return;
    session.activity = {
      type: "project-activity",
      revision: state.revision,
      roots,
    };
    this.post(session, session.activity);
  }

  private async loadFolderStorage(
    session: Session,
    state: ProjectState,
    target: Target,
  ): Promise<void> {
    session.folderStorageScan?.abort();
    const controller = new AbortController();
    session.folderStorageScan = controller;
    const loading = {
      type: "project-size" as const,
      revision: state.revision,
      status: "loading" as const,
      roots: [],
    };
    session.folderStorage = loading;
    this.post(session, loading);

    try {
      const locations = await projectStorageLocations(
        target,
        controller.signal,
      );
      if (controller.signal.aborted || session.state !== state) return;
      const results: Extract<IntakeMessage, { type: "project-size" }>["roots"] =
        [];
      for (const location of locations) {
        controller.signal.throwIfAborted();
        if (!location.root || location.error) {
          results.push({
            label: location.label,
            error: location.error ?? t("The project location is not a folder."),
          });
          continue;
        }
        try {
          const summary = await scanFolderStorage(
            location.root,
            controller.signal,
          );
          results.push({ label: location.label, summary });
        } catch (error) {
          if (controller.signal.aborted) return;
          results.push({ label: location.label, error: errorMessage(error) });
        }
      }
      if (controller.signal.aborted || session.state !== state) return;
      const response = {
        type: "project-size" as const,
        revision: state.revision,
        status: results.some((result) => result.summary)
          ? ("ready" as const)
          : ("unavailable" as const),
        roots: results,
        error: locations.length
          ? undefined
          : t("No local project folders are available."),
      };
      session.folderStorage = response;
      this.post(session, response);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (session.state !== state) return;
      const response = {
        type: "project-size" as const,
        revision: state.revision,
        status: "unavailable" as const,
        roots: [],
        error: errorMessage(error),
      };
      session.folderStorage = response;
      this.post(session, response);
    } finally {
      if (session.folderStorageScan === controller)
        session.folderStorageScan = undefined;
    }
  }

  private async batch(
    session: Session,
    candidates: Candidate[],
    source: string,
    canIgnore: boolean,
    title?: string,
  ): Promise<void> {
    const { projects } = await this.organizer.catalog.read();
    const rows: BatchRow[] = [];
    for (let index = 0; index < candidates.length; index += 16) {
      rows.push(
        ...(await Promise.all(
          candidates.slice(index, index + 16).map(async (candidate) => {
            const { manifest, ...preview } = await inspectIntake(
              candidate.target,
              projects,
            );
            return {
              ...preview,
              canDraft: preview.canDraft && vscode.workspace.isTrusted,
              marker: candidate.marker,
            };
          }),
        )),
      );
    }
    session.state = {
      type: "batch",
      revision: ++session.revision,
      source,
      rows,
      canIgnore,
      title,
    };
    this.post(session, session.state);
  }

  private async handle(session: Session, raw: unknown): Promise<void> {
    if (this.session !== session) return;
    const input = request.parse(raw);
    const state = session.state;
    if (input.type === "ready") {
      if (state?.type === "project") this.showProject(session, state);
      else if (state) this.post(session, state);
      return;
    }
    if (input.type === "cancel") {
      if (!session.saving) session.panel.dispose();
      return;
    }
    if (input.type === "cancel-analysis") {
      if (state?.type === "batch" && state.revision === input.revision)
        session.analysis?.abort();
      return;
    }
    if (input.type === "cancel-draft") {
      if (
        state?.type === "project" &&
        state.revision === input.revision &&
        !session.draft?.result
      )
        session.draft?.controller.abort();
      return;
    }
    if (!state || session.saving) return;
    if (
      input.type === "reload-project" &&
      state.type === "project" &&
      state.revision === input.revision &&
      session.baseline &&
      !session.acting
    ) {
      const choice = t("Reload project");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "Reload project details? Unsaved edits in this view will be replaced.",
          ),
          { modal: true },
          choice,
        )) !== choice ||
        this.session !== session ||
        session.state !== state
      )
        return;
      const current = (await this.organizer.catalog.read()).projects.find(
        (project) => project.id === session.baseline!.id,
      );
      if (!current) throw new Error(t("This project is no longer in Lattix."));
      const target = projectMetadataTarget(current);
      if (!target) return;
      const resourceRoots = [this.extension, this.globalStorage];
      try {
        resourceRoots.push(
          ...(await projectDocumentationRoots(target)).map((root) =>
            vscode.Uri.file(root),
          ),
        );
      } catch {
        // Keep metadata available when the newly linked documentation is offline.
      }
      if (this.session !== session || session.state !== state) return;
      session.panel.webview.options = {
        ...session.panel.webview.options,
        localResourceRoots: resourceRoots,
      };
      session.draft?.controller.abort();
      session.projectDocumentation?.abort();
      if (state.preview) this.drafts.delete(state.preview.target.key);
      session.baseline = current;
      session.startDraft = false;
      await this.project(session, state.locations, target);
      return;
    }
    if (
      input.type === "open-mapped-project" &&
      state.revision === input.revision
    ) {
      await this.edit({ id: input.projectId });
      return;
    }
    if (
      input.type === "open-workspace" &&
      state.type === "project" &&
      state.revision === input.revision &&
      state.preview?.target.kind === "folder"
    ) {
      await this.details.workspace(
        await projectRoot(state.preview.target),
        input.section,
      );
      return;
    }

    if (
      (input.type === "browse" || input.type === "workspace") &&
      state.type === "project" &&
      !session.baseline
    ) {
      if (session.selecting) return;
      session.selecting = true;
      this.post(session, { type: "working", action: "target", active: true });
      try {
        let target: Target | undefined;
        if (input.type === "browse") {
          const defaultUri =
            state.preview?.target.kind === "folder"
              ? vscode.Uri.parse(state.preview.target.uri)
              : undefined;
          target = await this.organizer.location(
            input.kind,
            input.kind === "folder"
              ? t("Choose Project Folder")
              : t("Choose Saved Workspace"),
            defaultUri,
          );
        } else {
          const location = state.locations.find(
            (item) => item.uri === input.uri,
          );
          if (location)
            target = await localTarget(
              vscode.Uri.parse(location.uri).fsPath,
              "folder",
            );
        }
        if (target && target.key !== state.preview?.target.key)
          await this.project(session, state.locations, target);
      } finally {
        session.selecting = false;
        this.post(session, {
          type: "working",
          action: "target",
          active: false,
        });
      }
      return;
    }

    if (
      !("revision" in input) ||
      state.revision !== input.revision ||
      session.selecting
    )
      return;
    if (
      input.type === "refresh-project-size" &&
      state.type === "project" &&
      session.baseline &&
      state.preview?.target
    ) {
      await this.loadFolderStorage(session, state, state.preview.target);
      return;
    }
    if (
      input.type === "refresh-project-activity" &&
      state.type === "project" &&
      session.baseline &&
      state.preview?.target
    ) {
      return this.loadProjectActivity(session, state, state.preview.target);
    }
    if (state.type === "project" && session.baseline) {
      if (input.type === "git-activity-action" && state.preview?.target) {
        const controller = (session.gitActivity ??= new GitActivityController(
          state.preview.target,
        ));
        const gitActivityState = await controller.handle(
          input.action as GitActivityViewAction,
        );
        if (session.state === state)
          this.post(session, {
            type: "project-git-activity",
            revision: state.revision,
            state: gitActivityState,
          });
        return;
      }
      if (input.type === "project-actions")
        return this.projectActions(session, state);
      if (input.type === "project-action" && !session.acting) {
        session.acting = true;
        this.post(session, {
          type: "working",
          action: "projectAction",
          active: true,
        });
        try {
          await this.projectActions(session, state, { action: input.action });
        } finally {
          session.acting = false;
          this.post(session, {
            type: "working",
            action: "projectAction",
            active: false,
          });
        }
        return;
      }
      if (input.type === "load-project-documentation") {
        if (state.preview?.target)
          return this.projectDocumentation(
            session,
            state,
            state.preview.target,
          );
        this.post(session, {
          type: "project-documentation",
          revision: state.revision,
          kind: "unavailable",
          title: projectText(
            state.preview?.metadata ?? session.baseline.metadata,
            "title",
          ),
        });
        return;
      }
    }
    if (
      state.type === "project" &&
      state.preview &&
      !state.preview.alreadyAdded &&
      !state.preview.issue
    ) {
      const preview = state.preview;
      if (input.type === "draft" && preview.canDraft) {
        await this.runDraft(session, preview, state.summary, input.fields);
      } else if (input.type === "save") {
        if (session.draft && !session.draft.result) return;
        session.saving = true;
        this.post(session, { type: "working", action: "save", active: true });
        try {
          if (!session.baseline && preview.target.kind === "workspace") {
            const current = await localTarget(
              targetFile(preview.target),
              preview.target.kind,
            );
            if (current.key !== preview.target.key)
              throw new Error(
                t("The selected location changed. Choose it again."),
              );
          }
          const metadata = intakeMetadata(preview.metadata, input.fields);
          const summary = reviewedSummary(
            input.fields,
            state.summary,
            session.result,
          );
          const manifest = session.manifest ?? null;
          const project = session.baseline
            ? await this.organizer.catalog.edit(session.baseline.id, metadata, {
                baseline: session.baseline,
                summary,
                manifest,
              })
            : await this.organizer.catalog.add(
                metadata,
                preview.target,
                undefined,
                summary,
                manifest,
              );
          if (
            session.draft &&
            this.drafts.get(preview.target.key) === session.draft
          )
            this.drafts.delete(preview.target.key);
          this.organizer.clearCandidates([preview.target.key]);
          session.panel.dispose();
          void vscode.window.showInformationMessage(
            t(
              session.baseline
                ? "Saved project details for {0}."
                : "Added {0} to Lattix.",
              projectText(project.metadata, "title"),
            ),
          );
          if (
            input.addToWorkspace &&
            preview.target.kind === "folder" &&
            state.locations.length
          ) {
            await this.organizer
              .open(project, "add")
              .catch((error) =>
                vscode.window.showWarningMessage(
                  t("Project added to Lattix. {0}", errorMessage(error)),
                ),
              );
          }
        } finally {
          session.saving = false;
          this.post(session, {
            type: "working",
            action: "save",
            active: false,
          });
        }
      }
      return;
    }
    if (
      state.type !== "batch" ||
      (input.type !== "import" && input.type !== "ignore")
    )
      return;
    const selected = new Set(input.ids);
    const rows = state.rows.filter(
      (row) =>
        selected.has(row.target.id) && !row.alreadyAdded && !row.imported,
    );
    if (!rows.length) return;
    const draft = input.type === "import" && input.draft;
    if (draft && !vscode.workspace.isTrusted)
      throw new Error(t("Trust the workspace to use a project agent."));
    session.saving = true;
    this.post(session, { type: "working", action: "save", active: true });
    try {
      if (input.type === "ignore") {
        if (!state.canIgnore) return;
        const keys = rows.map((row) => row.target.key);
        await this.organizer.catalog.change((data) => {
          data.discovery.ignored = [
            ...new Set([...data.discovery.ignored, ...keys]),
          ];
        });
        state.rows = state.rows.filter((row) => !selected.has(row.target.id));
        this.organizer.clearCandidates(keys);
      } else {
        await this.importRows(session, state, rows, draft);
        if (!draft && rows.every((row) => row.imported || row.alreadyAdded)) {
          session.panel.dispose();
          return;
        }
      }
      this.post(session, { ...state, revision: state.revision });
    } finally {
      session.saving = false;
      this.post(session, { type: "working", action: "save", active: false });
    }
  }

  private async projectActions(
    session: Session,
    state: ProjectState,
    request?: { action?: ProjectAction },
  ): Promise<void> {
    if (!session.baseline) return;
    const actions = await this.details.actions(
      session.baseline.id,
      session.groupId,
      request,
    );
    if (this.session !== session || session.state !== state) return;
    if (actions)
      this.post(session, {
        type: "project-actions",
        revision: state.revision,
        ...actions,
      });
    else session.panel.dispose();
  }

  private async projectDocumentation(
    session: Session,
    state: ProjectState,
    target: Target,
  ): Promise<void> {
    if (session.projectDocumentation) return;
    const controller = new AbortController();
    session.projectDocumentation = controller;
    let response: Extract<IntakeMessage, { type: "project-documentation" }>;
    try {
      const roots = await projectDocumentationRoots(target);
      const result = await resolveProjectDocumentation(
        roots,
        this.globalStorage.fsPath,
      );
      if (controller.signal.aborted) return;
      if (result.kind === "site") {
        const basePath = result.root.endsWith(path.sep)
          ? result.root
          : result.root + path.sep;
        response = {
          type: "project-documentation",
          revision: state.revision,
          kind: "site",
          html: await smallText(result.entry, 2 * 1024 * 1024),
          baseUri: session.panel.webview
            .asWebviewUri(vscode.Uri.file(basePath))
            .toString(),
          title: projectText(state.preview!.metadata, "title"),
        };
      } else if (result.kind === "markdown") {
        const directory = path.dirname(result.path) + path.sep;
        response = {
          type: "project-documentation",
          revision: state.revision,
          kind: "markdown",
          text: result.text,
          baseUri: session.panel.webview
            .asWebviewUri(vscode.Uri.file(directory))
            .toString(),
          title: projectText(state.preview!.metadata, "title"),
        };
      } else {
        response = {
          type: "project-documentation",
          revision: state.revision,
          kind: "unavailable",
          title: projectText(state.preview!.metadata, "title"),
        };
      }
    } catch (error) {
      response = {
        type: "project-documentation",
        revision: state.revision,
        kind: "error",
        error: errorMessage(error),
        title: projectText(state.preview!.metadata, "title"),
      };
    } finally {
      session.projectDocumentation = undefined;
    }
    if (session.state === state && !controller.signal.aborted)
      this.post(session, response!);
  }

  private async runDraft(
    session: Session,
    preview: IntakePreview,
    summary: Summary | undefined,
    input?: IntakeFields,
  ): Promise<void> {
    if (this.disposed) return;
    const { target, metadata } = preview;
    const existing = this.drafts.get(target.key);
    if (existing && !existing.result) {
      session.draft = existing;
      return;
    }
    const controller = new AbortController();
    const job: DraftJob = {
      controller,
      target,
      projectId: session.baseline?.id,
      metadata,
      summary,
    };
    this.drafts.set(target.key, job);
    session.draft = job;
    this.post(session, { type: "working", action: "draft", active: true });

    let base = metadata;
    if (input) {
      try {
        base = intakeMetadata(base, input);
      } catch {
        /* A draft can fill incomplete fields. */
      }
    }
    const summaryInput = input
      ? { en: input.summary, "pt-BR": input.summaryPt }
      : (summary?.translations ??
        (summary ? { [locale()]: summary.text } : {}));
    const title = projectText(metadata, "title");
    let failure: string | undefined;
    try {
      const result = await backgroundProgress(
        t("Drafting {0} with an agent", title),
        async () => {
          const root = await projectRoot(target);
          controller.signal.throwIfAborted();
          return this.agents.backgroundDraft(
            root,
            base,
            summaryInput,
            controller.signal,
          );
        },
        { label: t("Cancel Draft"), run: () => controller.abort() },
      );
      if (!controller.signal.aborted) job.result = result;
    } catch (error) {
      if (!controller.signal.aborted) failure = errorMessage(error);
    }

    if (this.drafts.get(target.key) !== job) return;
    if (!job.result) this.drafts.delete(target.key);
    const current = this.session;
    if (current?.draft === job && current.state?.type === "project") {
      if (!job.result) current.draft = undefined;
      else if (this.matchesDraft(current, current.state, job)) {
        current.result = job.result;
        this.post(current, {
          type: "draft",
          revision: current.state.revision,
          ...job.result,
        });
      } else
        failure = t(
          "Project details changed while the draft was running. Start a new draft.",
        );
      this.post(current, { type: "working", action: "draft", active: false });
      if (failure) this.post(current, { type: "error", message: failure });
    } else if (failure) {
      void vscode.window.showErrorMessage(
        t("Draft failed for {0}. {1}", title, failure),
      );
    }
    if (job.result && !failure) void this.notifyDraftReady(job, title);
  }

  private async notifyDraftReady(job: DraftJob, title: string): Promise<void> {
    try {
      const review = t("Review Draft");
      const choice = await vscode.window.showInformationMessage(
        t("Draft ready for {0}.", title),
        review,
      );
      if (choice !== review || this.drafts.get(job.target.key) !== job) return;
      if (job.projectId) await this.edit({ id: job.projectId });
      else await this.add(vscode.Uri.parse(job.target.uri));
    } catch (error) {
      void vscode.window.showErrorMessage(errorMessage(error));
    }
  }

  private async importRows(
    session: Session,
    state: Extract<PanelState, { type: "batch" }>,
    rows: BatchRow[],
    draftSelected: boolean,
  ): Promise<void> {
    const analysis = draftSelected ? new AbortController() : undefined;
    session.analysis = analysis;
    const progress = (
      row: BatchRow,
      status?: BatchRow["analysis"],
      error?: string,
    ) => {
      row.analysis = status;
      row.importError = error;
      this.post(session, {
        type: "batch-progress",
        revision: state.revision,
        id: row.target.id,
        analysis: status,
        error,
      });
    };
    const available = async (row: BatchRow) => {
      const current = await localTarget(
        targetFile(row.target),
        row.target.kind,
      ).catch(() => undefined);
      if (current?.key === row.target.key) return true;
      progress(
        row,
        undefined,
        t("The selected location changed or is no longer accessible."),
      );
      return false;
    };
    const entries = new Map<
      BatchRow,
      Pick<Project, "metadata" | "summary"> & { manifest: Metadata | null }
    >();
    if (analysis)
      this.post(session, { type: "working", action: "analysis", active: true });
    try {
      const { projects } = await this.organizer.catalog.read();
      for (const row of rows) {
        if (analysis?.signal.aborted) break;
        progress(row);
        if (!(await available(row))) continue;
        if (analysis?.signal.aborted) break;
        try {
          const preview = await inspectIntake(row.target, projects);
          if (analysis?.signal.aborted) break;
          if (preview.alreadyAdded) {
            row.alreadyAdded = true;
            progress(row);
            continue;
          }
          if (preview.issue) {
            progress(row, undefined, preview.issue);
            continue;
          }
          const manifest = preview.manifest ?? null;
          if (!analysis || !preview.canDraft) {
            entries.set(row, { metadata: preview.metadata, manifest });
            continue;
          }
          progress(row, "running");
          const draft = await this.agents.backgroundDraft(
            await projectRoot(row.target),
            preview.metadata,
            {},
            analysis.signal,
          );
          if (analysis.signal.aborted) {
            progress(row, "canceled");
            break;
          }
          entries.set(row, { ...fillImportMetadata(preview, draft), manifest });
          progress(row, "done");
        } catch (error) {
          if (analysis?.signal.aborted) {
            progress(row, "canceled");
            break;
          }
          progress(row, analysis ? "failed" : undefined, errorMessage(error));
        }
      }
    } finally {
      session.analysis = undefined;
      if (analysis)
        this.post(session, {
          type: "working",
          action: "analysis",
          active: false,
        });
    }
    const ready = [];
    const byId = new Map(rows.map((row) => [row.target.id, row]));
    for (const [row, entry] of entries) {
      if (!analysis || (await available(row)))
        ready.push({ target: row.target, ...entry });
    }
    if (!ready.length) return;
    const added: string[] = [];
    for (const result of await this.organizer.catalog.import(ready)) {
      const row = byId.get(result.targetId)!;
      if (result.error) row.importError = result.error;
      else if (result.added) {
        row.imported = true;
        row.metadata = entries.get(row)!.metadata;
        added.push(row.target.key);
      } else row.alreadyAdded = true;
    }
    this.organizer.clearCandidates(added);
    if (added.length)
      void vscode.window.showInformationMessage(
        t(
          added.length === 1
            ? "Added {0} project to Lattix."
            : "Added {0} projects to Lattix.",
          added.length,
        ),
      );
  }
}

function reviewedSummary(
  fields: { summary: string; summaryPt: string },
  previous?: Summary,
  draft?: ProjectDraft,
): Summary | undefined {
  const en = fields.summary.trim();
  const pt = fields.summaryPt.trim();
  const text = en || pt;
  if (!text) return undefined;
  const legacy = !previous?.translations && previous?.text;
  if (
    previous &&
    en ===
      (previous.translations?.en ??
        (legacy && locale() === "en" ? legacy : "")) &&
    pt ===
      (previous.translations?.["pt-BR"] ??
        (legacy && locale() === "pt-BR" ? legacy : ""))
  )
    return previous;
  return {
    text,
    translations: { en: en || undefined, "pt-BR": pt || undefined },
    sources:
      draft && (en === draft.summary.en || pt === draft.summary["pt-BR"])
        ? draft.evidence
        : [],
    generatedAt: new Date().toISOString(),
  };
}
