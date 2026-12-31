import { ui, tx, setLanguage, normalizeLanguage } from "./i18n";
import * as vscode from "vscode";
import { conversationRecovery } from "./providers/conversations";
import type { Conversation } from "./core/conversations";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { lstat, mkdir, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import { spawn } from "node:child_process";
import { ServiceClient } from "./service/client";
import { activatePortfolio } from "./projects/host";
import {
  resolveEditorProjectStorage,
  sameProjectPath,
} from "./storage/project-location";
import { repairCheckRecipes } from "./verification/recipe-validation";
import { ReconnectLoop } from "./service/reconnect";
import { configureProvider } from "./providers/registration";
import { VisibleQueue, type VisibleQueueStarter } from "./editor/visible-queue";
import { workspaceFolderForRoot } from "./editor/workspace-folders";
import { restoreSharedSidebar } from "./editor/sidebar-layout";
import { draftRequest } from "./editor/intake";
import { queuePickup, type IntakeNotice } from "./contracts/intake";
import type { Entity } from "./contracts/model";
import { homedir, tmpdir } from "node:os";
import { findAgentLaunch } from "./providers/interaction/runtime";
import {
  carryCodexTrust,
  movedCodexThreads,
  oldCodexPath,
  resumeMovedCodexThread,
  withCodex,
} from "./providers/codex-relocation";
import { localReleaseFiles, openableReleaseFile } from "./releases/files";
import {
  downloadableAssets,
  githubReleaseAssets,
  saveGitHubReleaseAsset,
} from "./releases/github-download";
import { productHelp } from "./help/content";
import { isClient, nativeClientIds, clients } from "./providers/clients";
import { SetupReload, type ReloadMode } from "./providers/reload";
import {
  latestNativeAgent,
  detectedProviders,
  startupProviders,
  type RememberedAgent,
  type StartupAgent,
} from "./providers/startup";
import { editorCallGraph } from "./editor/calls";
import { webviewDocument } from "./webview/document";
import {
  isEditorTool,
  toolLabels,
  type EditorTool,
  type WebviewSurface,
} from "./webview/tools";
import type {
  Dashboard,
  AgentAutomation,
  FlowGraph,
  FlowInput,
  Provider,
  RelationshipGraph,
  WorkspaceInfo,
} from "./contracts/model";
type ToolNavigation = {
  path?: string;
  recordId?: string;
};
type ToolTab = {
  panel: vscode.WebviewPanel;
  ready: boolean;
  navigation?: ToolNavigation;
};
type SidebarNavigation =
  | { type: "selectRecord"; id: string }
  | { type: "navigate"; screen: "approvals" | "requests" };
type WorkspaceState =
  | { type: "projectChanging"; targetProjectId?: string }
  | {
      type: "restore";
      dashboard: Dashboard;
      projectId: string;
      automation: AgentAutomation;
    };
let active: ServiceClient | undefined;
const running = new Set<ServiceClient>();
export async function deactivate() {
  await Promise.allSettled([...running].map((client) => client.close()));
  running.clear();
  active = undefined;
}
export async function activate(context: vscode.ExtensionContext) {
  let portfolio: ReturnType<typeof activatePortfolio> | undefined;
  setLanguage(vscode.env.language);
  const output = vscode.window.createOutputChannel(tx("Contextory"));
  context.subscriptions.push(output);
  let view: vscode.WebviewView | undefined;
  const toolTabs = new Map<EditorTool, ToolTab>();
  let helpContent: ReturnType<typeof productHelp> | undefined;
  let workspaceState: WorkspaceState | undefined;
  let relationshipPanel: vscode.WebviewPanel | undefined;
  let lastRelationships: RelationshipGraph | undefined;
  let relationshipRequest = 0;
  let sidebarNavigation: SidebarNavigation | undefined;
  const projectClients = new Map<string, Promise<ServiceClient>>();
  const clientFolders = new Map<ServiceClient, vscode.WorkspaceFolder>();
  const failedClients = new Set<ServiceClient>();
  const configurationErrors = new Map<string, string>();
  const notifiedReviews = new Map<string, string>();
  let selectedRoot =
    context.workspaceState.get<string>("contextory.selectedProjectRoot") ??
    vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  let workspaceInfo: WorkspaceInfo | undefined;
  let syncing: Promise<void> | undefined;
  let membership = "";
  let lastGraph: FlowGraph | undefined;
  let lastSource: FlowInput["root"] | undefined;
  let lastSourceRoot: string | undefined;
  const agentKey = "contextory.lastAgent";
  const disabledKey = "contextory.disconnectedAgents";
  const restartExtensionHost = async () =>
    vscode.commands.executeCommand("workbench.action.restartExtensionHost");
  const setupReload = new SetupReload(
    context.workspaceState,
    async () =>
      (await vscode.window.showInformationMessage(
        tx(
          "Contextory installed or updated workspace MCP/hooks. Restart the Extension Host to reload native integrations, then resume your chat. Hook trust remains in the native client; restarting interrupts active extension tasks.",
        ),
        tx("Restart Extension Host"),
        tx("Later"),
      )) === tx("Restart Extension Host"),
    restartExtensionHost,
  );
  await setupReload.acknowledgeHostActivation();
  const offerSetupReload = () => {
    void setupReload
      .offer(
        vscode.workspace
          .getConfiguration("contextory")
          .get<ReloadMode>("restartAfterSetup", "prompt"),
      )
      .catch((error) => output.appendLine(ui`Setup reload: ${error.message}`));
  };
  const automation = (path = selectedRoot): AgentAutomation => ({
    reloadRequired: setupReload.pending,
    enabled: vscode.workspace
      .getConfiguration("contextory", path ? vscode.Uri.file(path) : undefined)
      .get("autoConnect", true),
    detected: detectedProviders(
      vscode.env.appName,
      vscode.extensions.all.map((extension) => extension.id),
    ),
    host: vscode.env.appName,
  });
  let connectionsPending = Promise.resolve();
  const queueConnections = <T>(work: () => Promise<T>): Promise<T> => {
    const next = connectionsPending.then(work);
    connectionsPending = next.then(
      () => {},
      () => {},
    );
    return next;
  };
  const projectKey = (key: string, path: string) =>
    `${key}:${createHash("sha256")
      .update(process.platform === "win32" ? path.toLowerCase() : path)
      .digest("hex")
      .slice(0, 24)}`;
  const editorPreferenceKey = (key: string, client: ServiceClient) =>
    `${key}:editor-project:${basename(client.storage)}`;
  const editorPreference = <T>(key: string, client: ServiceClient) =>
    context.globalState.get<T>(editorPreferenceKey(key, client)) ??
    context.workspaceState.get<T>(projectKey(key, client.root)) ??
    (vscode.workspace.workspaceFolders?.length === 1
      ? context.workspaceState.get<T>(key)
      : undefined);
  const rememberAgent = async (
    agent: RememberedAgent,
    client: ServiceClient,
  ) => {
    const workspace = editorPreference<RememberedAgent>(agentKey, client);
    if (!workspace || agent.at > workspace.at)
      await context.globalState.update(
        editorPreferenceKey(agentKey, client),
        agent,
      );
    const global = context.globalState.get<RememberedAgent>(agentKey);
    if (!global || agent.at > global.at)
      await context.globalState.update(agentKey, agent);
  };
  const rememberEditor = (editor: vscode.TextEditor | undefined) => {
    const folder =
      editor && vscode.workspace.getWorkspaceFolder(editor.document.uri);
    if (editor?.document.uri.scheme === "file" && folder) {
      lastSourceRoot = folder.uri.fsPath;
      lastSource = {
        path: relative(
          folder.uri.fsPath,
          editor.document.uri.fsPath,
        ).replaceAll("\\", "/"),
        position: {
          line: editor.selection.active.line,
          character: editor.selection.active.character,
        },
        start: "cursor",
      };
    }
  };
  rememberEditor(vscode.window.activeTextEditor);
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(rememberEditor),
    vscode.window.onDidChangeTextEditorSelection((e) =>
      rememberEditor(e.textEditor),
    ),
  );
  const post = (message: unknown) => {
    void view?.webview.postMessage(message);
    void relationshipPanel?.webview.postMessage(message);
    for (const { panel } of toolTabs.values())
      if (panel.visible) void panel.webview.postMessage(message);
  };
  const publishWorkspaceState = (state: WorkspaceState) => {
    workspaceState = state;
    if (state.type === "projectChanging")
      for (const tab of toolTabs.values()) tab.navigation = undefined;
    post(state);
  };
  const root = () => {
    const folders = vscode.workspace.workspaceFolders;
    if (
      !folders?.length ||
      folders.some((folder) => folder.uri.scheme !== "file")
    )
      throw new Error(tx("Open a trusted local folder to use Contextory."));
    if (folders.length > 16)
      throw new Error(
        tx("Contextory supports up to 16 local project folders per workspace."),
      );
    if (!vscode.workspace.isTrusted)
      throw new Error(
        tx(
          "Trust this workspace before connecting agents or running analysis/checks.",
        ),
      );
    return (
      folders.find(
        (folder) =>
          selectedRoot && sameProjectPath(folder.uri.fsPath, selectedRoot),
      )?.uri.fsPath ?? folders[0].uri.fsPath
    );
  };
  const selectedClient = (client: ServiceClient) =>
    clientFolders.get(client)?.uri.fsPath ===
    (
      vscode.workspace.workspaceFolders?.find(
        (f) => selectedRoot && sameProjectPath(f.uri.fsPath, selectedRoot),
      ) ?? vscode.workspace.workspaceFolders?.[0]
    )?.uri.fsPath;
  const postProject = (client: ServiceClient, message: object) => {
    if (selectedClient(client))
      post({
        ...message,
        projectId: workspaceInfo?.projects.find((p) => p.root === client.root)
          ?.id,
      });
  };
  const refresh = async () => {
    await synchronizeProjects();
    const client = await service();
    const dashboard = await client.call<Dashboard>("dashboard");
    if (!selectedClient(client)) return;
    dashboard.workspace = workspaceInfo;
    dashboard.configurationError = configurationErrors.get(client.root);
    const observed = latestNativeAgent(dashboard.connections);
    if (observed) await rememberAgent(observed, client);
    if (!selectedClient(client)) return;
    publishWorkspaceState({
      type: "restore",
      dashboard,
      projectId: dashboard.projectId,
      automation: automation(client.root),
    });
    reconnect.reset();
    post({
      type: "serviceConnection",
      state: "connected",
      checkedAt: new Date().toISOString(),
    });
    notifyReviews(client, dashboard);
  };
  const reconnect = new ReconnectLoop(
    async () => {
      root();
      await refresh();
    },
    (error, nextRetryAt) => {
      post({
        type: "serviceConnection",
        state: "reconnecting",
        nextRetryAt,
        text:
          error instanceof Error
            ? error.message
            : tx("Restoring the workspace connection."),
      });
    },
  );
  context.subscriptions.push({ dispose: () => reconnect.dispose() });
  const recover = (error: unknown) => {
    if (
      vscode.workspace.isTrusted &&
      vscode.workspace.workspaceFolders?.some((f) => f.uri.scheme === "file")
    )
      reconnect.request(error);
  };
  const notifyReviews = (client: ServiceClient, dashboard: Dashboard) => {
    const count = dashboard.catalog?.pendingChanges ?? 0;
    if (view)
      view.badge = count
        ? { value: count, tooltip: ui`${count} knowledge items await review` }
        : undefined;
    const key = projectKey("contextory.reviewNotification", client.root);
    const signature = dashboard.entities
      .filter((e) => e.kind === "knowledge_change" && e.state === "pending")
      .map((e) => `${e.id}:${e.revision}`)
      .sort()
      .join(",");
    if (
      !count ||
      notifiedReviews.get(key) === signature ||
      context.workspaceState.get<string>(key) === signature
    )
      return;
    notifiedReviews.set(key, signature);
    void Promise.resolve(context.workspaceState.update(key, signature))
      .then(async () => {
        const choice = await vscode.window.showInformationMessage(
          ui`${count} knowledge ${count === 1 ? tx("item needs") : tx("items need")} your review in ${client.root.split(/[\\/]/).pop()}.`,
          tx("Review now"),
        );
        if (choice !== tx("Review now")) return;
        const folder = clientFolders.get(client);
        if (!folder) return;
        await selectProjectRoot(folder.uri.fsPath);
        if (selectedClient(client))
          await showSidebar({ type: "navigate", screen: "approvals" });
      })
      .catch((error: Error) =>
        output.appendLine(ui`Knowledge review notification: ${error.message}`),
      );
  };
  const lattixConfiguration = new WeakMap<ServiceClient, symbol>();
  const configureLattix = async (
    client: ServiceClient,
    folder: vscode.WorkspaceFolder,
  ) => {
    const attempt = Symbol();
    lattixConfiguration.set(client, attempt);
    const enabled = () =>
      vscode.workspace.isTrusted &&
      vscode.workspace
        .getConfiguration("contextory", folder.uri)
        .get("lattixEnabled", true);
    const installed = vscode.extensions.getExtension<{
      mcpConfiguration?: () => Promise<{ args?: unknown }>;
    }>("lattix-local.lattix");
    let launch:
      | { node: string; script: string; descriptor: string }
      | undefined;
    if (installed && enabled()) {
      try {
        const api = await installed.activate();
        const entry = await api?.mcpConfiguration?.();
        const args = entry?.args;
        const script = join(installed.extensionPath, "dist", "mcp.cjs");
        if (
          Array.isArray(args) &&
          args.length === 2 &&
          typeof args[0] === "string" &&
          sameProjectPath(args[0], script) &&
          typeof args[1] === "string" &&
          isAbsolute(args[1])
        )
          launch = { node: client.node, script, descriptor: args[1] };
      } catch {
        // An optional companion must not delay or break the Contextory service.
      }
    }
    if (
      !clientFolders.has(client) ||
      lattixConfiguration.get(client) !== attempt
    )
      return;
    await client
      .call("lattix.configure", {
        clientId: client.id,
        launch: enabled() ? launch : undefined,
      })
      .catch(() => {});
  };
  const configureClient = async (
    client: ServiceClient,
    folder: vscode.WorkspaceFolder,
  ) => {
    const settings = vscode.workspace.getConfiguration(
      "contextory",
      folder.uri,
    );
    try {
      await client.call("configure", {
        recipes: settings.get("checks", []),
        pythonExecutable: settings.get("pythonExecutable", "python"),
        uiLanguage: vscode.env.language,
        cleanupHandleExecutable: settings.get("cleanup.handleExecutable", ""),
      });
      configurationErrors.delete(client.root);
    } catch (error) {
      if ((error as { code?: string }).code !== "INVALID_CHECKS") throw error;
      const text = ui`${error instanceof Error ? error.message : String(error)} The connection remains available; checks retain their last valid configuration.`;
      configurationErrors.set(client.root, text);
      output.appendLine(text);
    }
    void configureLattix(client, folder);
  };
  const autoFixCheckSettings = async (client: ServiceClient) => {
    const folder = clientFolders.get(client);
    if (!folder)
      throw new Error(tx("Select an active project from this workspace."));

    const settings = vscode.workspace.getConfiguration(
      "contextory",
      folder.uri,
    );
    const current = settings.get<unknown>("checks", []);
    const repair = repairCheckRecipes(current);
    if (repair.changes.length) {
      await settings.update(
        "checks",
        repair.value,
        vscode.ConfigurationTarget.WorkspaceFolder,
      );
      await configureClient(client, folder);
    }

    const summary = repair.changes.length
      ? ui`Applied ${repair.changes.length} safe check settings repair(s).`
      : repair.issues.length
        ? tx("No safe repairs were found.")
        : tx("Check settings are already valid.");
    const visibleChanges = repair.changes.slice(0, 6);
    const visibleIssues = repair.issues.slice(0, 8);
    const details = [
      ...visibleChanges,
      ...(repair.changes.length > visibleChanges.length
        ? [
            ui`${repair.changes.length - visibleChanges.length} additional safe repairs were applied.`,
          ]
        : []),
      ...(repair.issues.length
        ? [
            tx("Some settings still need manual review."),
            ...visibleIssues,
            ...(repair.issues.length > visibleIssues.length
              ? [
                  ui`${repair.issues.length - visibleIssues.length} more check settings issue(s) need review.`,
                ]
              : []),
          ]
        : []),
    ].join(" ");
    const text = details ? `${summary} ${details}` : summary;
    if (repair.issues.length) {
      const choice = await vscode.window.showWarningMessage(
        text,
        tx("Review settings"),
      );
      if (choice)
        await vscode.commands.executeCommand(
          "workbench.action.openWorkspaceSettings",
          "contextory.checks",
        );
    } else await vscode.window.showInformationMessage(text);
    await refresh();
  };
  const handleEvent = (
    client: ServiceClient,
    event: Record<string, unknown>,
  ) => {
    if (event.type === "health" && !failedClients.has(client)) {
      void processIntake(client);
      postProject(client, {
        type: "serviceConnection",
        state: "connected",
        checkedAt: event.checkedAt,
      });
      return;
    }
    if (event.type === "changed" || event.type === "connected") {
      void processIntake(client);
      void refresh().catch((error) =>
        post({ type: "notice", text: error.message }),
      );
    } else if (event.type === "editor.trace")
      void editorCallGraph(client.root, event.input as FlowInput).then(
        (graph) => client.call("editor.response", { id: event.id, graph }),
        (error) =>
          client.call("editor.response", {
            id: event.id,
            error: error.message,
          }),
      );
    else if (event.type === "portfolio.call" && event.clientId === client.id) {
      void (
        portfolio
          ? portfolio.call(
              String(event.name),
              event.args as Record<string, unknown>,
            )
          : Promise.reject(new Error("Portfolio is starting."))
      ).then(
        (result) =>
          client.call("portfolio.response", {
            id: event.id,
            clientId: client.id,
            result,
          }),
        (error) =>
          client.call("portfolio.response", {
            id: event.id,
            clientId: client.id,
            error: error.message,
          }),
      );
    } else if (event.type === "disconnected") {
      if (failedClients.has(client)) return;
      failedClients.add(client);
      const folder = clientFolders.get(client);
      if (folder) projectClients.delete(folder.uri.fsPath);
      membership = "";
      postProject(client, {
        type: "notice",
        text: tx(
          "Contextory service disconnected. Refresh to reconnect; native work can continue.",
        ),
      });
      clientFolders.delete(client);
      void client.close();
      running.delete(client);
      recover(
        new Error(
          String(event.message ?? tx("Contextory connection interrupted.")),
        ),
      );
    }
  };
  const service = async (folderRoot = root()): Promise<ServiceClient> => {
    root();
    const folder = await workspaceFolderForRoot(
      vscode.workspace.workspaceFolders,
      folderRoot,
    );
    if (!folder || !vscode.workspace.workspaceFolders?.includes(folder))
      throw new Error(
        tx("The selected project is no longer in this workspace."),
      );
    // Cache every alias under the actual opened folder, including concurrent calls.
    const key = folder.uri.fsPath;
    const existing = projectClients.get(key);
    if (existing)
      return existing.then((client) => {
        if (key === root()) active = client;
        return client;
      });
    let openingClient: ServiceClient | undefined;
    const opening = (async () => {
      const path = await realpath(key);
      const storage = await resolveEditorProjectStorage(
        path,
        join(context.globalStorageUri.fsPath, "projects"),
      );
      const client = new ServiceClient(
        path,
        storage,
        context.extensionUri.fsPath,
        vscode.workspace
          .getConfiguration("contextory", folder.uri)
          .get("nodeExecutable", "node"),
        join(context.globalStorageUri.fsPath, "embeddings"),
        (event) => handleEvent(client, event),
        (text) => output.appendLine(text),
        true,
      );
      openingClient = client;
      clientFolders.set(client, folder);
      running.add(client);
      if (key === root()) active = client;
      await client.start();
      for (const key of [agentKey, disabledKey]) {
        const stableKey = editorPreferenceKey(key, client);
        if (context.globalState.get(stableKey) === undefined)
          await context.globalState.update(
            stableKey,
            editorPreference(key, client),
          );
      }
      await configureClient(client, folder);
      if (portfolio)
        await client.call("portfolio.configure", {
          clientId: client.id,
          directory: portfolio.directory,
        });
      try {
        await prepareStartupAgents(client, true);
      } catch (error) {
        const text = ui`Startup agent configuration: ${error instanceof Error ? error.message : String(error)}`;
        output.appendLine(text);
        postProject(client, { type: "notice", text });
      }
      return client;
    })().catch(async (error) => {
      projectClients.delete(key);
      if (openingClient) {
        clientFolders.delete(openingClient);
        running.delete(openingClient);
        await openingClient.close();
      }
      throw error;
    });
    projectClients.set(key, opening);
    return opening;
  };
  const synchronizeProjects = (): Promise<void> =>
    (syncing ??= (async () => {
      const folders = vscode.workspace.workspaceFolders ?? [];
      root();
      const signature = JSON.stringify(
        folders.map((folder) => [folder.uri.toString(), folder.name]),
      );
      if (membership === signature) return;
      for (const [path, pending] of projectClients) {
        if (folders.some((folder) => folder.uri.fsPath === path)) continue;
        const removed = await pending.catch(() => undefined);
        if (removed) {
          await removed.close();
          running.delete(removed);
          clientFolders.delete(removed);
        }
        projectClients.delete(path);
      }
      const clients = await Promise.all(
        folders.map(async (folder) => {
          try {
            return await service(folder.uri.fsPath);
          } catch (error) {
            throw new Error(
              `${folder.name}: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }),
      );
      const projects = await Promise.all(
        clients.map(async (client, index) => ({
          id: (await client.call<{ projectId: string }>("health")).projectId,
          name: folders[index].name,
          root: client.root,
          storage: client.storage,
        })),
      );
      const workspaceId = `workspace:${createHash("sha256")
        .update(
          vscode.workspace.workspaceFile?.toString() ??
            JSON.stringify(projects.map((p) => p.root).sort()),
        )
        .digest("hex")
        .slice(0, 32)}`;
      for (const client of clients)
        await client.call("workspace.configure", {
          clientId: client.id,
          workspaceId,
          projects,
        });
      workspaceInfo = {
        id: workspaceId,
        projects: projects.map(({ storage: _storage, ...p }) => p),
        contexts: [],
      };
      membership = signature;
      selectedRoot = root();
      offerSetupReload();
    })().finally(() => {
      syncing = undefined;
    }));
  const run = async (work: () => Promise<unknown>, projectId?: unknown) => {
    post({ type: "busy", value: true, projectId });
    try {
      return await work();
    } catch (error) {
      const text =
        error instanceof Error
          ? error.message
          : tx("Contextory operation failed.");
      post({ type: "notice", text, projectId });
      output.appendLine(text);
      if ((error as { code?: string }).code === "SERVICE_UNAVAILABLE")
        recover(error);
      return undefined;
    } finally {
      post({ type: "busy", value: false, projectId });
    }
  };
  const registerAgent = async (
    client: ServiceClient,
    provider: Provider,
    remove = false,
  ) => {
    const result = await configureProvider(
      {
        root: client.root,
        provider,
        node: client.node,
        proxy: join(client.storage, "runtime/mcp-proxy.mjs"),
        hook: join(client.storage, "runtime/contextory-hook.mjs"),
        descriptor: join(client.storage, `${provider}.json`),
        hookDescriptor: join(client.storage, `${provider}-hook.json`),
        editorProjects: join(context.globalStorageUri.fsPath, "projects"),
      },
      remove,
    );
    await client.call("provider.configured", { provider, configured: !remove });
    if (
      !remove &&
      provider !== "generic" &&
      (result.connectionChanged || client.bridgeChanged)
    )
      await setupReload.changed(
        `${client.root}:${provider}`,
        `${result.connectionFingerprint}:${client.bridgeFingerprint}`,
        result.connectionChanged,
      );
    return result;
  };
  const codexExecutable = async () => {
    const extension = vscode.extensions.getExtension("openai.chatgpt");
    if (!extension) return undefined;
    const configured = vscode.workspace
      .getConfiguration("chatgpt")
      .inspect<string>("cliExecutable")?.globalValue;
    if (configured && !isAbsolute(configured)) return undefined;
    const platform =
      process.platform === "win32" ? "windows" : process.platform;
    const arch = process.arch === "arm64" ? "aarch64" : "x86_64";
    const executable =
      configured ||
      join(
        extension.extensionPath,
        "bin",
        `${platform}-${arch}`,
        process.platform === "win32" ? "codex.exe" : "codex",
      );
    return (await lstat(executable).catch(() => undefined))?.isFile()
      ? executable
      : undefined;
  };
  const queueWorkers = new Set<ServiceClient>();
  const visibleQueue = new VisibleQueue();
  async function processIntake(client: ServiceClient) {
    if (
      queueWorkers.has(client) ||
      !vscode.workspace.isTrusted ||
      !clientFolders.has(client)
    )
      return;
    queueWorkers.add(client);
    try {
      while (clientFolders.has(client)) {
        const entry = await client.call<Entity | null>("intake.begin", {
          clientId: client.id,
        });
        if (!entry) break;
        await draftQueuedRequest(client, entry);
      }
      if (clientFolders.has(client) && selectedClient(client))
        await visibleQueue.start(client.root, (id) =>
          clientFolders.has(client) && selectedClient(client)
            ? client.call<IntakeNotice | null>("intake.offer", {
                clientId: client.id,
                id,
              })
            : Promise.resolve(null),
        );
    } catch (error) {
      output.appendLine(String(error));
    } finally {
      queueWorkers.delete(client);
    }
  }
  async function draftQueuedRequest(client: ServiceClient, entry: Entity) {
    const locale = normalizeLanguage(vscode.env.language);
    let result;
    try {
      const draft = await draftRequest(
        String(entry.data.original),
        locale,
        async () => {
          const launch = await findAgentLaunch({
            provider: "codex",
            cwd: client.root,
            node: client.node,
            configured: vscode.workspace
              .getConfiguration("contextory")
              .inspect<string>("agentExecutable.codex")?.globalValue,
            bundled: await codexExecutable(),
          });
          return { ...launch, cwd: await realpath(tmpdir()) };
        },
      );
      result = { ok: true, draft };
    } catch {
      result = {
        ok: false,
        error: tx(
          "Could not draft the request. Check the available model or Codex connection and retry.",
        ),
      };
    }
    await client.call("intake.finish", {
      clientId: client.id,
      id: entry.id,
      operationId: randomUUID(),
      attempt: entry.data.attempt,
      result,
    });
  }
  const prepareMovedCodex = async (client: ServiceClient) => {
    const [previous] = await client.call<string[]>("project.previousRoots");
    if (!previous || !(await oldCodexPath(previous))) return;
    const executable = await codexExecutable();
    if (!executable) return;
    if (
      await withCodex(executable, client.root, (call) =>
        carryCodexTrust(call, previous, client.root),
      )
    ) {
      await setupReload.changed(`${client.root}:codex-trust`, previous, true);
      output.appendLine(ui`Codex folder trust restored for ${client.root}.`);
    }
  };
  const reconnectMovedCodexChat = async () => {
    const client = await service();
    const previous = await client.call<string[]>("project.previousRoots");
    const executable = await codexExecutable();
    if (!previous.length || !executable) {
      void vscode.window.showInformationMessage(
        tx(
          "A verified folder move and the local Codex extension are required to reconnect a saved chat.",
        ),
      );
      return;
    }
    const threads = await withCodex(executable, client.root, (call) =>
      movedCodexThreads(call, previous),
    );
    if (!threads.length) {
      void vscode.window.showInformationMessage(
        tx("No Codex chats were found at this project's previous paths."),
      );
      return;
    }
    const selected = await vscode.window.showQuickPick(
      threads.map((thread) => ({
        label: (thread.name || thread.preview || thread.id).slice(0, 140),
        description: thread.cwd,
        detail: thread.id,
        thread,
      })),
      {
        placeHolder: tx(
          "Choose a saved Codex chat after its active turn finishes",
        ),
      },
    );
    if (!selected || (await service()) !== client) return;
    await prepareMovedCodex(client);
    await withCodex(executable, client.root, (call) =>
      resumeMovedCodexThread(call, selected.thread, client.root),
    );
    const restart = tx("Restart Extension Host");
    if (
      (await vscode.window.showInformationMessage(
        tx(
          "The saved Codex chat now uses this folder. Restart the Extension Host and reopen it from Codex history.",
        ),
        restart,
      )) === restart
    )
      await restartExtensionHost();
  };
  const prepareStartupAgents = (
    client: ServiceClient,
    refreshExisting = false,
  ) =>
    queueConnections(async () => {
      const state = automation(client.root);
      if (!state.enabled) return;
      const current = await client.call<Dashboard>("dashboard");
      const preference = vscode.workspace
        .getConfiguration("contextory", vscode.Uri.file(client.root))
        .get<StartupAgent>("startupAgent", "auto");
      const disabled = editorPreference<Provider[]>(disabledKey, client) ?? [];
      const providers = startupProviders({
        preference,
        enabled: state.enabled,
        detected: state.detected,
        workspace: editorPreference<RememberedAgent>(agentKey, client),
        global: context.globalState.get<RememberedAgent>(agentKey),
        connections: current.connections,
        disabled,
      });
      const configured = current.connections
        .filter((connection) => connection.configured)
        .map((connection) => connection.provider);
      const targets = [
        ...new Set([
          ...providers,
          ...(refreshExisting && preference !== "none"
            ? configured.filter((provider) => !disabled.includes(provider))
            : []),
        ]),
      ];
      for (const provider of targets) {
        if (!automation(client.root).enabled) break;
        if (!refreshExisting && configured.includes(provider)) continue;
        try {
          await registerAgent(client, provider);
          if (provider === "codex") await prepareMovedCodex(client);
          output.appendLine(
            ui`Automatic connection ${provider}: workspace MCP/hooks ready for the native client.`,
          );
        } catch (error) {
          const text = `${provider}: ${error instanceof Error ? error.message : String(error)}`;
          output.appendLine(ui`Automatic connection failed: ${text}`);
          postProject(client, {
            type: "notice",
            text: ui`Automatic connection needs attention: ${text}`,
          });
        }
      }
    });
  const connect = async (provider: Provider, remove = false) => {
    const client = await service();
    const result = await queueConnections(async () => {
      const result = await registerAgent(client, provider, remove);
      if (!remove && provider === "codex") await prepareMovedCodex(client);
      const disabled = (
        editorPreference<Provider[]>(disabledKey, client) ?? []
      ).filter((p) => p !== provider);
      if (remove) disabled.push(provider);
      await context.globalState.update(
        editorPreferenceKey(disabledKey, client),
        disabled,
      );
      if (!remove) await rememberAgent({ provider, at: Date.now() }, client);
      return result;
    });
    postProject(client, { type: "notice", text: result.instruction });
    await refresh();
    offerSetupReload();
    return result;
  };
  const rebuildHooks = async (provider?: unknown) => {
    const client = await service();
    if (
      provider !== undefined &&
      (!isClient(String(provider)) || provider === "generic")
    )
      throw new Error(
        tx("Choose Codex, Claude Code or IBM Bob to rebuild hooks."),
      );
    const picked =
      provider === undefined
        ? await vscode.window.showQuickPick(
            nativeClientIds.map((id) => ({
              label: clients[id].label,
              provider: id,
            })),
            {
              placeHolder: ui`Rebuild Contextory hooks for ${client.root.split(/[\\/]/).pop()}`,
            },
          )
        : { provider: provider as Exclude<Provider, "generic"> };
    if (!picked) return;
    const result = await queueConnections(() =>
      client.call<{
        instruction: string;
        status: string;
        changedFiles: string[];
        launcherChanged: boolean;
      }>("tools/call", {
        name: "contextory_hooks_rebuild",
        arguments: { operationId: randomUUID(), provider: picked.provider },
      }),
    );
    output.appendLine(
      `${picked.provider}: ${result.status}. ${result.instruction}`,
    );
    postProject(client, { type: "notice", text: result.instruction });
    if (result.changedFiles.length || result.launcherChanged) {
      await setupReload.changed(
        `hooks:${client.root}:${picked.provider}`,
        createHash("sha256").update(JSON.stringify(result)).digest("hex"),
        true,
      );
    }
    await refresh();
    offerSetupReload();
    return result;
  };
  const setAutoConnect = async (enabled: boolean) => {
    const projectRoot = root();
    await vscode.workspace
      .getConfiguration("contextory", vscode.Uri.file(projectRoot))
      .update(
        "autoConnect",
        enabled,
        vscode.workspace.workspaceFolders?.length === 1
          ? vscode.ConfigurationTarget.Workspace
          : vscode.ConfigurationTarget.WorkspaceFolder,
      );
    if (
      !vscode.workspace.isTrusted ||
      !vscode.workspace.workspaceFolders?.length ||
      vscode.workspace.workspaceFolders.some(
        (folder) => folder.uri.scheme !== "file",
      )
    )
      return;
    const client = await service(projectRoot);
    postProject(client, {
      type: "automation",
      automation: automation(projectRoot),
    });
    await prepareStartupAgents(client);
    await refresh();
  };
  const trace = async (
    provided?: FlowInput,
    options?: Pick<FlowInput, "view" | "limits">,
    inPanel = true,
  ) => {
    let input = provided;
    if (!input) {
      rememberEditor(vscode.window.activeTextEditor);
      if (!lastSource)
        throw new Error(tx("Place the cursor inside a source function first."));
      if (lastSourceRoot && lastSourceRoot !== root())
        await selectProjectRoot(lastSourceRoot);
      input = {
        root: lastSource,
        view: /\.(?:[cm]?[jt]sx?|py)$/.test(lastSource.path) ? "flow" : "calls",
        limits: {
          callDepth: vscode.workspace
            .getConfiguration("contextory", vscode.Uri.file(root()))
            .get("flowDepth", 5),
        },
      };
    }
    const client = await service();
    input.overlays =
      input.codebaseId && input.codebaseId !== "current"
        ? undefined
        : Object.fromEntries(
            vscode.workspace.textDocuments
              .filter(
                (doc) =>
                  doc.isDirty &&
                  doc.uri.scheme === "file" &&
                  vscode.workspace.getWorkspaceFolder(doc.uri)?.uri.fsPath ===
                    clientFolders.get(client)?.uri.fsPath,
              )
              .map((doc) => [
                relative(
                  clientFolders.get(client)!.uri.fsPath,
                  doc.uri.fsPath,
                ).replaceAll("\\", "/"),
                doc.getText(),
              ]),
          );
    if (options) input = { ...input, ...options };
    const graph = await client.call<FlowGraph>(
      "tools/call",
      { name: "contextory_flow_trace", arguments: input },
      15000,
    );
    if (!selectedClient(client)) return graph;
    lastGraph = graph;
    if (inPanel) showTool("map", undefined, true);
    postProject(client, { type: "flow", graph });
    return graph;
  };
  const document = (
    webview: vscode.Webview,
    surface: WebviewSurface = "sidebar",
  ) =>
    webviewDocument({
      language: vscode.env.language,
      script: webview
        .asWebviewUri(
          vscode.Uri.joinPath(context.extensionUri, "dist/webview.js"),
        )
        .toString(),
      stylesheet: webview
        .asWebviewUri(
          vscode.Uri.joinPath(context.extensionUri, "media/sidebar.css"),
        )
        .toString(),
      cspSource: webview.cspSource,
      nonce: randomBytes(24).toString("hex"),
      surface,
      workspaceName:
        vscode.workspace.name ?? vscode.workspace.workspaceFolders?.[0]?.name,
      workspacePath: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
    });
  const showRelationships = async (id: string) => {
    const request = ++relationshipRequest;
    const client = await service();
    const graph = await client.call<RelationshipGraph>("tools/call", {
      name: "contextory_impact_get",
      arguments: { id, direction: "both", depth: 5, limit: 60 },
    });
    if (request !== relationshipRequest || !selectedClient(client))
      return graph;
    lastRelationships = graph;
    if (!relationshipPanel) {
      const created = vscode.window.createWebviewPanel(
        "contextory.relationships",
        tx("Contextory: Relationships"),
        vscode.ViewColumn.Beside,
        { enableScripts: true, localResourceRoots: [context.extensionUri] },
      );
      relationshipPanel = created;
      created.webview.html = document(created.webview, "relationships");
      created.webview.onDidReceiveMessage(
        (message) => {
          void receive(message, created.webview);
        },
        undefined,
        context.subscriptions,
      );
      created.onDidDispose(() => {
        relationshipPanel = undefined;
      });
    }
    relationshipPanel.reveal(vscode.ViewColumn.Beside);
    await relationshipPanel.webview.postMessage({
      type: "relationships",
      graph,
      projectId: workspaceInfo?.projects.find((p) => p.root === client.root)
        ?.id,
    });
    return graph;
  };
  const syncTool = (tool: EditorTool, tab: ToolTab) => {
    if (tool === "help" || !tab.ready || !tab.panel.visible) return;
    if (workspaceState) {
      void tab.panel.webview.postMessage({
        ...workspaceState,
        synchronize: true,
      });
      if (tool === "map" && lastGraph && workspaceState.type === "restore")
        void tab.panel.webview.postMessage({
          type: "flow",
          graph: lastGraph,
          projectId: workspaceState.projectId,
        });
    }
    if (tab.navigation) {
      const navigation = tab.navigation;
      tab.navigation = undefined;
      void tab.panel.webview.postMessage({
        type: "navigate",
        screen: tool,
        ...navigation,
      });
    }
  };
  const showTool = (
    tool: EditorTool,
    navigation?: ToolNavigation,
    beside = false,
  ) => {
    const existing = toolTabs.get(tool);
    if (existing) {
      if (navigation) existing.navigation = navigation;
      existing.panel.reveal(undefined, beside);
      syncTool(tool, existing);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      `contextory.${tool}`,
      tx(toolLabels[tool]),
      {
        viewColumn: beside
          ? vscode.ViewColumn.Beside
          : vscode.ViewColumn.Active,
        preserveFocus: beside,
      },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [context.extensionUri],
      },
    );
    const tab = { panel, ready: false, navigation };
    toolTabs.set(tool, tab);
    context.subscriptions.push(panel);
    panel.webview.onDidReceiveMessage((message) => {
      void receive(message, panel.webview);
    });
    panel.onDidChangeViewState(({ webviewPanel }) => {
      if (webviewPanel.visible) syncTool(tool, tab);
    });
    panel.onDidDispose(() => toolTabs.delete(tool));
    panel.webview.html = document(panel.webview, tool);
  };
  const openSource = async (source: {
    worktreeId?: string;
    codebaseId?: string;
    path: string;
    line?: number;
    character?: number;
  }) => {
    if (
      typeof source.path !== "string" ||
      source.path.includes("..") ||
      /^[\\/]|^[A-Za-z]:/.test(source.path)
    )
      throw new Error(tx("Source link must stay in this workspace."));
    const client = await service();
    const path = await client.call<string>("source.resolve", {
      path: source.path,
      codebaseId: source.codebaseId,
      worktreeId: source.worktreeId,
    });
    const uri = vscode.Uri.file(path);
    const document = await vscode.workspace.openTextDocument(uri);
    const position = document.validatePosition(
      new vscode.Position(source.line ?? 0, source.character ?? 0),
    );
    await vscode.window.showTextDocument(document, {
      selection: new vscode.Range(position, position),
      preview: true,
    });
  };
  const exportReport = async (requestId?: string) => {
    const client = await service();
    if (!requestId) {
      const dashboard = await client.call<Dashboard>("dashboard");
      const requests = dashboard.entities.filter((e) => e.kind === "request");
      if (!requests.length)
        throw new Error(tx("Create a request before exporting its report."));
      const picked =
        requests.length === 1
          ? requests[0].id
          : (
              await vscode.window.showQuickPick(
                requests.map((e) => ({
                  label: e.title,
                  description: e.id,
                  id: e.id,
                })),
                { placeHolder: tx("Choose the request to export") },
              )
            )?.id;
      if (!picked) return;
      requestId = picked;
    }
    const result = await client.call<{ artifact: string }>("tools/call", {
      name: "contextory_report_export",
      arguments: { format: "report", requestId },
    });
    const uri = vscode.Uri.file(
      join(client.storage, "artifacts", result.artifact),
    );
    await vscode.window.showTextDocument(uri);
    return uri;
  };
  const deliverSidebarNavigation = async (webview?: vscode.Webview) => {
    const navigation = sidebarNavigation;
    if (
      navigation &&
      (await webview?.postMessage(navigation)) &&
      sidebarNavigation === navigation
    )
      sidebarNavigation = undefined;
  };
  const showSidebar = async (navigation: SidebarNavigation) => {
    sidebarNavigation = navigation;
    await vscode.commands.executeCommand("contextory.tasks.focus");
    await deliverSidebarNavigation(view?.webview);
  };
  const selectProjectRoot = async (folderRoot: string, recordId?: string) => {
    const folder = await workspaceFolderForRoot(
      vscode.workspace.workspaceFolders,
      folderRoot,
    );
    if (!folder || !vscode.workspace.workspaceFolders?.includes(folder))
      throw new Error(
        tx("The selected project is no longer in this workspace."),
      );
    const path = folder.uri.fsPath;
    selectedRoot = path;
    lastGraph = undefined;
    lastRelationships = undefined;
    relationshipRequest++;
    sidebarNavigation = recordId
      ? { type: "selectRecord", id: recordId }
      : undefined;
    publishWorkspaceState({
      type: "projectChanging",
      targetProjectId: workspaceInfo?.projects.find((p) =>
        [...clientFolders].some(
          ([c, f]) => c.root === p.root && f.uri.fsPath === path,
        ),
      )?.id,
    });
    await context.workspaceState.update("contextory.selectedProjectRoot", path);
    if (selectedRoot !== path) return;
    await refresh();
    if (selectedRoot !== path) return;
    await deliverSidebarNavigation(view?.webview);
  };
  const receive = async (raw: unknown, sender?: vscode.Webview) => {
    if (!raw || typeof raw !== "object") return;
    const message = raw as Record<string, unknown>;
    if (message.type === "showProjects" || message.type === "restoreSidebar") {
      await vscode.commands.executeCommand(
        message.type === "showProjects"
          ? "contextory.projects.focus"
          : "contextory.restoreSidebar",
      );
      return;
    }
    if (message.type === "intakeAction") {
      const project =
        workspaceState?.type === "restore"
          ? workspaceState.dashboard
          : undefined;
      if (
        !sender ||
        sender !== view?.webview ||
        !project ||
        message.projectId !== project.projectId ||
        !active ||
        !selectedClient(active) ||
        !vscode.workspace.isTrusted
      )
        return;
      const client = active;
      const operationId =
        typeof message.operationId === "string"
          ? message.operationId
          : randomUUID();
      try {
        switch (message.action) {
          case "copyIntake":
            if (
              project.intake?.some(
                (entry) => entry.id === message.id && entry.state === "ready",
              )
            ) {
              await vscode.env.clipboard.writeText(
                queuePickup(String(message.id)),
              );
              void vscode.window.showInformationMessage(
                tx(
                  "Queue pickup prompt copied. Paste it into your agent chat.",
                ),
              );
            }
            break;
          case "queue":
            await client.call("intake.start", {
              operationId,
              prompt: message.prompt,
              projectIds: message.projectIds,
              workspaceId: workspaceInfo?.id,
            });
            await sender.postMessage({
              type: "agentIntakeAccepted",
              projectId: project.projectId,
              operationId,
            });
            break;
          case "retryIntake":
          case "discardIntake":
            await client.call(
              message.action === "retryIntake"
                ? "intake.retry"
                : "intake.discard",
              { id: message.id, operationId },
            );
            break;
        }
        void processIntake(client);
      } catch (error) {
        await sender.postMessage({
          type: "agentIntakeError",
          projectId: project.projectId,
          operationId,
          text:
            error instanceof Error
              ? error.message
              : tx("Contextory operation failed."),
        });
      }
      return;
    }
    if (sender && sender === toolTabs.get("help")?.panel.webview) {
      if (message.type !== "helpGuide" || typeof message.id !== "string")
        return;
      try {
        const help = await (helpContent ??= productHelp(
          context.extensionUri.fsPath,
          normalizeLanguage(vscode.env.language),
        ));
        const guide = help.guide(message.id, (path) =>
          sender
            .asWebviewUri(
              vscode.Uri.joinPath(context.extensionUri, ".documentation", path),
            )
            .toString(),
        );
        if (!guide) throw new Error(`Unknown Help guide: ${message.id}`);
        await sender.postMessage({
          type: "helpContent",
          requestId: message.requestId,
          guide,
          ...(message.includeDirectory ? { directory: help.directory } : {}),
        });
      } catch (error) {
        helpContent = undefined;
        output.appendLine(String(error));
        await sender.postMessage({
          type: "helpError",
          requestId: message.requestId,
          text: tx("Could not load the bundled Contextory guides."),
        });
      }
      return;
    }
    if (
      message.type !== "selectProject" &&
      message.projectId &&
      workspaceInfo?.projects.find((p) => p.root === active?.root)?.id !==
        message.projectId
    )
      return;
    await run(async () => {
      switch (message.type) {
        case "restartAgents":
          await vscode.commands.executeCommand(
            "contextory.restartAgentExtensions",
          );
          break;
        case "reconnectMovedCodexChat":
          await reconnectMovedCodexChat();
          break;
        case "checkConnections":
          await vscode.commands.executeCommand("contextory.checkConnections");
          break;
        case "checkSettings":
          await vscode.commands.executeCommand(
            "workbench.action.openWorkspaceSettings",
            "contextory.checks",
          );
          break;
        case "autoFixCheckSettings":
          await autoFixCheckSettings(await service());
          break;
        case "selectProject": {
          await synchronizeProjects();
          const project = workspaceInfo?.projects.find(
            (p) => p.id === message.targetProjectId,
          );
          const client =
            project &&
            [...clientFolders].find(([client]) => client.root === project.root);
          if (!client)
            throw new Error(
              tx("Select an active project from this workspace."),
            );
          await selectProjectRoot(
            client[1].uri.fsPath,
            typeof message.recordId === "string" ? message.recordId : undefined,
          );
          break;
        }
        case "ready":
          if (isEditorTool(message.surface)) {
            const tab = toolTabs.get(message.surface);
            if (tab && tab.panel.webview === sender) {
              tab.ready = true;
              syncTool(message.surface, tab);
            }
          }
          await refresh();
          if (
            message.surface === "map" &&
            lastGraph &&
            workspaceState?.type === "restore"
          )
            void sender?.postMessage({
              type: "flow",
              graph: lastGraph,
              projectId: workspaceState.projectId,
            });
          if (lastRelationships && message.surface === "relationships")
            void sender?.postMessage({
              type: "relationships",
              graph: lastRelationships,
            });
          if (message.surface === "sidebar")
            await deliverSidebarNavigation(sender);
          break;
        case "openApprovals":
          await showSidebar({ type: "navigate", screen: "approvals" });
          break;
        case "openTool":
          if (!isEditorTool(message.tool)) break;
          if (
            typeof message.path === "string" ||
            typeof message.recordId === "string"
          )
            showTool(message.tool, {
              path: typeof message.path === "string" ? message.path : undefined,
              recordId:
                typeof message.recordId === "string"
                  ? message.recordId
                  : undefined,
            });
          else showTool(message.tool);
          break;
        case "agentRelease": {
          if (sender !== toolTabs.get("versions")?.panel.webview) break;
          const client = await service();
          const dashboard = await client.call<Dashboard>("dashboard");
          if (dashboard.projectId !== message.projectId) break;
          const prompt = ui`Review the current branch and exact unreleased commits in ${basename(client.root)}. Draft concise natural-language release notes from the changes those commits actually contain: lead with the user-visible outcome, group meaningful additions, improvements and fixes, call out breaking changes or migration steps, and omit internal-only work unless users need to know. Do not put commit hashes, branch names, raw commit inventories or ledger interval entries in the narrative; Contextory retains them as release metadata. Review and update repository-owned Lattix documentation only if this project has Lattix-specific source, configuration or behavior affected by these commits. Create and link a Lattix page only when such a project has no canonical page; do not add a placeholder to unrelated projects. Update current version/download/install information and other changed behavior. List the required checks and artifacts. Keep this turn to review and preparation in chat. Ask for separate authorization before editing files, committing, tagging, pushing, or publishing.`;
          await vscode.env.clipboard.writeText(prompt);
          void vscode.window.showInformationMessage(
            tx("Release review prompt copied. Paste it into your agent chat."),
          );
          break;
        }
        case "releaseDownload": {
          if (
            sender !== toolTabs.get("versions")?.panel.webview ||
            typeof message.id !== "string"
          )
            break;
          const client = await service();
          const current = await client.call<Dashboard>("dashboard");
          if (
            current.projectId !== message.projectId ||
            !vscode.workspace.isTrusted
          )
            break;
          const detail = await client.call<{ release?: Entity }>("tools/call", {
            name: "contextory_version_get",
            arguments: { releaseId: message.id, limit: 1 },
          });
          const tag = detail.release?.data.tag;
          if (
            typeof tag !== "string" ||
            !["tagged", "published", "observed"].includes(detail.release!.state)
          )
            break;
          const release = await githubReleaseAssets(client.root, tag);
          const assets = downloadableAssets(release);
          if (!assets.length) {
            void vscode.window.showInformationMessage(
              tx("This GitHub Release has no downloadable packages."),
            );
            break;
          }
          const pick = await vscode.window.showQuickPick(
            assets.map(({ name }) => ({ label: name })),
            { placeHolder: tx("Choose a GitHub Release asset") },
          );
          if (!pick) break;
          const target = await vscode.window.showSaveDialog({
            defaultUri: vscode.Uri.file(
              join(homedir(), "Downloads", pick.label),
            ),
            saveLabel: tx("Save verified release asset"),
          });
          if (target?.scheme !== "file") break;
          await vscode.window.withProgress(
            {
              location: vscode.ProgressLocation.Notification,
              title: tx("Downloading and verifying the release asset…"),
            },
            () => saveGitHubReleaseAsset(release, pick.label, target.fsPath),
          );
          void vscode.window.showInformationMessage(
            ui`Verified release asset saved to ${target.fsPath}.`,
          );
          break;
        }
        case "releaseFiles":
        case "releaseFileAction": {
          if (sender !== toolTabs.get("versions")?.panel.webview) break;
          const client = await service();
          const dashboard = await client.call<Dashboard>("dashboard");
          if (dashboard.projectId !== message.projectId) break;
          const versions =
            dashboard.versioning?.releases.map(({ version }) => version) ?? [];
          if (message.type === "releaseFiles") {
            await sender?.postMessage({
              type: "releaseFiles",
              requestId: message.requestId,
              projectId: dashboard.projectId,
              files: await localReleaseFiles(client.root, versions),
              windowsTerminal: process.platform === "win32",
            });
            break;
          }
          const path =
            typeof message.path === "string" &&
            (await openableReleaseFile(client.root, message.path, versions));
          if (!path)
            throw new Error(
              tx("This release file is no longer available in the project."),
            );
          const uri = vscode.Uri.file(path);
          switch (message.action) {
            case "open":
              await vscode.commands.executeCommand("vscode.open", uri);
              break;
            case "side":
              await vscode.commands.executeCommand(
                "vscode.open",
                uri,
                vscode.ViewColumn.Beside,
              );
              break;
            case "with":
              await vscode.commands.executeCommand("explorer.openWith", uri);
              break;
            case "reveal":
              await vscode.commands.executeCommand("revealFileInOS", uri);
              break;
            case "terminal":
              if (process.platform === "win32")
                await new Promise<void>((resolve, reject) => {
                  const terminal = spawn("wt.exe", ["-d", dirname(path)], {
                    cwd: dirname(path),
                    detached: true,
                    stdio: "ignore",
                  });
                  terminal.once("error", reject);
                  terminal.once("spawn", resolve);
                  terminal.unref();
                });
              break;
            case "copy":
              await vscode.commands.executeCommand("revealInExplorer", uri);
              await vscode.commands.executeCommand("filesExplorer.copy");
              break;
            case "path":
              await vscode.commands.executeCommand("copyFilePath", uri);
              break;
            case "relative":
              await vscode.commands.executeCommand("copyRelativeFilePath", uri);
              break;
          }
          break;
        }
        case "refresh":
          await refresh();
          break;
        case "referenceAdd": {
          const client = await service();
          const folders = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: false,
            openLabel: tx("Analyze as reference"),
            title: tx("Choose a reference codebase"),
          });
          const folder = folders?.[0];
          if (!folder || folder.scheme !== "file") break;
          const reference = await client.call<{ id: string }>("tools/call", {
            name: "contextory_codebase_change",
            arguments: {
              action: "add",
              root: folder.fsPath,
              operationId: randomUUID(),
            },
          });
          const listed = await client.call<{ references: unknown[] }>(
            "tools/call",
            { name: "contextory_codebase_list", arguments: {} },
          );
          await sender?.postMessage({
            type: "referenceAdded",
            projectId: workspaceInfo?.projects.find(
              (p) => p.root === client.root,
            )?.id,
            codebaseId: reference.id,
            references: listed.references,
          });
          await refresh();
          break;
        }
        case "traceReference":
          await trace(message.input as FlowInput, undefined, true);
          break;
        case "autoConnect":
          if (typeof message.enabled === "boolean")
            await setAutoConnect(message.enabled);
          break;
        case "approvalPolicy": {
          if (
            typeof message.enabled !== "boolean" ||
            !Number.isInteger(message.expectedRevision)
          )
            break;
          const client = await service();
          const policy = await client.call<Dashboard["approvalPolicy"]>(
            "approvalPolicy.change",
            {
              enabled: message.enabled,
              expectedRevision: Number(message.expectedRevision),
              operationId: randomUUID(),
            },
          );
          if (policy) postProject(client, { type: "approvalPolicy", policy });
          await refresh();
          break;
        }
        case "checkSkipPolicy": {
          if (!Number.isInteger(message.expectedRevision)) break;
          const client = await service();
          const current = await client.call<Dashboard>("dashboard");
          if (
            current.projectId !== message.projectId ||
            !current.checkSkipPolicy ||
            current.checkSkipPolicy.revision !==
              Number(message.expectedRevision)
          )
            break;
          let recipeIds = [...(current.checkSkipPolicy.allowedRecipeIds ?? [])];
          if (message.clearStale === true) {
            if (!current.checkSkipPolicy.staleRecipeIds.length) break;
          } else {
            const recipeId = String(message.recipeId ?? "");
            const recipe = current.recipes.find(
              (candidate) =>
                candidate.id === recipeId && candidate.category === "test",
            );
            if (!recipe || typeof message.enabled !== "boolean") break;
            recipeIds = recipeIds.filter((id) => id !== recipeId);
            if (message.enabled) recipeIds.push(recipeId);
          }
          const policy = await client.call<Dashboard["checkSkipPolicy"]>(
            "checkSkipPolicy.change",
            {
              recipeIds,
              expectedRevision: Number(message.expectedRevision),
              operationId: randomUUID(),
            },
          );
          if (policy) postProject(client, { type: "checkSkipPolicy", policy });
          await refresh();
          break;
        }
        case "rebuildHooks":
          await rebuildHooks(message.provider);
          break;
        case "connect":
          if (isClient(String(message.provider)))
            await connect(message.provider as Provider);
          break;
        case "disconnect":
          if (isClient(String(message.provider)))
            await connect(message.provider as Provider, true);
          break;
        case "openConversation": {
          const client = await service();
          const result = await client.call<{
            origin?: Conversation;
            projectId: string;
          }>("conversation.get", { id: message.id });
          const recovery =
            result.origin &&
            conversationRecovery(result.origin, result.projectId);
          if (!recovery || recovery.kind === "unavailable") {
            postProject(client, {
              type: "notice",
              text: tx("No exact conversation is linked to this item."),
            });
          } else if (
            recovery.kind === "command" &&
            (await vscode.commands.getCommands(true)).includes(recovery.command)
          ) {
            await vscode.commands.executeCommand(
              recovery.command,
              recovery.sessionId,
            );
            postProject(client, {
              type: "notice",
              text: tx(
                "Requested the linked conversation from the native client. Review responses remain scoped to its saved session ID.",
              ),
            });
          } else if (recovery.kind === "terminal") {
            const terminal = vscode.window.createTerminal({
              name: tx("Contextory conversation"),
              cwd: client.root,
            });
            terminal.show();
            terminal.sendText(recovery.command);
            postProject(client, {
              type: "notice",
              text: tx(
                "Resuming the saved Codex conversation in the terminal. The Codex extension has no documented targeted reopen command.",
              ),
            });
          } else {
            await vscode.env.clipboard.writeText(recovery.sessionId);
            postProject(client, {
              type: "notice",
              text: tx(
                "Conversation ID copied. Open it from your native client's history to continue.",
              ),
            });
          }
          break;
        }
        case "portfolioProject":
          if (typeof message.portfolioProjectId === "string")
            await portfolio?.project(message.portfolioProjectId);
          break;
        case "portfolioDetails":
          await portfolio?.details((await service()).root);
          break;
        case "portfolioDependencies":
          await vscode.commands.executeCommand(
            "contextory.projects.projectMenu",
          );
          break;
        case "tool": {
          let projectId = message.projectId;
          try {
            const client = await service();
            projectId = workspaceInfo?.projects.find(
              (p) => p.root === client.root,
            )?.id;
            const result = await client.call(
              "tools/call",
              {
                name: message.name,
                arguments: {
                  ...(message.arguments as object),
                  workspaceId: workspaceInfo?.id,
                },
              },
              String(message.name).startsWith("contextory_release") ||
                message.name === "contextory_version_get"
                ? 300000
                : 120000,
            );
            await sender?.postMessage({
              type: "toolResult",
              projectId,
              requestId: message.requestId,
              result,
            });
          } catch (error) {
            await sender?.postMessage({
              type: "toolError",
              projectId,
              requestId: message.requestId,
              code: (error as { code?: string }).code,
              text:
                error instanceof Error
                  ? error.message
                  : tx("Contextory operation failed."),
            });
            throw error;
          }
          if (
            message.name !== "contextory_workspace_get" &&
            message.name !== "contextory_docs_get"
          )
            await refresh();
          break;
        }
        case "trace":
          await trace(
            message.input as FlowInput | undefined,
            message.options as Pick<FlowInput, "view" | "limits"> | undefined,
            false,
          );
          break;
        case "expand": {
          const client = await service();
          const graph = await client.call<FlowGraph>(
            "tools/call",
            { name: "contextory_flow_expand", arguments: message.arguments },
            15000,
          );
          if (!selectedClient(client)) break;
          lastGraph = graph;
          postProject(client, { type: "flow", graph });
          break;
        }
        case "source":
          await openSource(
            message.source as {
              path: string;
              line?: number;
              character?: number;
            },
          );
          break;
        case "relationships":
          if (typeof message.id === "string")
            await showRelationships(message.id);
          break;
        case "openRecord":
          if (typeof message.id === "string")
            await showSidebar({ type: "selectRecord", id: message.id });
          break;
        case "report":
          await exportReport(
            typeof message.requestId === "string"
              ? message.requestId
              : undefined,
          );
          break;
        case "graphExport": {
          if (!lastGraph) break;
          const content =
            message.format === "json"
              ? JSON.stringify(lastGraph, null, 2)
              : message.format === "svg" &&
                  typeof message.content === "string" &&
                  message.content.length < 2 * 1024 * 1024
                ? message.content
                : undefined;
          if (content)
            await vscode.window.showTextDocument(
              await vscode.workspace.openTextDocument({
                language: message.format === "json" ? "json" : "xml",
                content,
              }),
            );
          break;
        }
        case "index": {
          const client = await service();
          const sources = await client.call("index.sources", {}, 120000);
          postProject(client, {
            type: "notice",
            text: ui`Workspace indexed: ${JSON.stringify(sources)}`,
          });
          if ((await client.call<Dashboard>("dashboard")).semantic.ready)
            await client.call("index.vectors", {}, 600000);
          await refresh();
          break;
        }
        case "prepareSemantic":
          await vscode.commands.executeCommand("contextory.prepareSemantic");
          break;
        case "cancelAnalysis":
          await (
            await service()
          ).call("analysis.cancel", { codebaseId: message.codebaseId });
          break;
      }
    }, message.projectId);
  };
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider("contextory.tasks", {
      resolveWebviewView(value) {
        view = value;
        view.webview.options = {
          enableScripts: true,
          localResourceRoots: [context.extensionUri],
        };
        view.webview.html = document(view.webview);
        view.webview.onDidReceiveMessage(
          (message) => {
            void receive(message, view?.webview);
          },
          undefined,
          context.subscriptions,
        );
      },
    }),
  );
  context.subscriptions.push(
    vscode.commands.registerCommand("contextory.restoreSidebar", async () => {
      try {
        await restoreSharedSidebar((id, ...args) =>
          vscode.commands.executeCommand(id, ...args),
        );
        return true;
      } catch (error) {
        void vscode.window.showErrorMessage(
          ui`Could not restore the shared sidebar: ${error instanceof Error ? error.message : String(error)}`,
        );
        return false;
      }
    }),
  );
  const command = (id: string, handler: () => Promise<unknown>) =>
    context.subscriptions.push(
      vscode.commands.registerCommand(id, () => run(handler)),
    );
  command("contextory.refresh", refresh);
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "contextory.rebuildHooks",
      (provider?: string) => run(() => rebuildHooks(provider)),
    ),
  );
  command("contextory.restartAgentExtensions", async () => {
    const client = await service().catch(() => undefined);
    if (client) {
      const dashboard = await client.call<Dashboard>("dashboard");
      if (
        dashboard.connections.some(
          (c) => c.provider === "codex" && c.configured,
        )
      )
        await queueConnections(() => prepareMovedCodex(client));
    }
    await restartExtensionHost();
  });
  command("contextory.reconnectMovedCodexChat", reconnectMovedCodexChat);
  command("contextory.checkConnections", async () => {
    const dashboard = await (await service()).call<Dashboard>("dashboard");
    const text =
      dashboard.connections
        .filter((c) => c.configured)
        .map(
          (c) =>
            ui`${c.provider}: MCP ${c.mcpCurrent ? tx("observed in this service") : tx("waiting for native traffic")}; hooks ${c.provider === "generic" ? tx("not used") : c.hookCurrent ? tx("observed in this service") : tx("not yet observed (check native trust/reload)")}`,
        )
        .join("\n") || tx("No configured native connections.");
    output.appendLine(text);
    output.show(true);
    const choice = await vscode.window.showInformationMessage(
      text,
      tx("Restart Extension Host"),
    );
    if (choice)
      await vscode.commands.executeCommand("contextory.restartAgentExtensions");
  });
  command("contextory.autoFixCheckSettings", async () =>
    autoFixCheckSettings(await service()),
  );
  command("contextory.connectNativeCodex", () => connect("codex"));
  command("contextory.connectNativeClaude", () => connect("claude"));
  command("contextory.connectNativeBob", () => connect("bob"));
  command("contextory.connectGenericMcp", () => connect("generic"));
  command("contextory.toggleAutoConnect", () =>
    setAutoConnect(!automation().enabled),
  );
  command("contextory.disconnectProvider", async () => {
    const provider = await vscode.window.showQuickPick(
      ["codex", "claude", "bob", "generic"],
      { placeHolder: tx("Disconnect Contextory from this native agent") },
    );
    if (provider) await connect(provider as Provider, true);
  });
  command("contextory.traceFlowFromHere", () => trace());
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "contextory.exportReport",
      (requestId?: string) => run(() => exportReport(requestId)),
    ),
  );
  command("contextory.openPlan", async () =>
    vscode.window.showTextDocument(
      vscode.Uri.joinPath(context.extensionUri, "docs/NATIVE-AGENT-PLAN.md"),
    ),
  );
  command("contextory.indexWorkspace", async () => {
    const client = await service();
    const result = await client.call("index.sources", {}, 120000);
    if ((await client.call<Dashboard>("dashboard")).semantic.ready)
      await client.call("index.vectors", {}, 600000);
    return result;
  });
  command("contextory.openArchitecture", async () => showTool("architecture"));
  command("contextory.prepareSemantic", async () => {
    const client = await service();
    await mkdir(client.embeddings, { recursive: true });
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: tx("Contextory: Preparing optional local semantic search"),
      },
      () =>
        new Promise<void>((resolve, reject) => {
          const child = spawn(
            client.node,
            [
              join(
                context.extensionUri.fsPath,
                "scripts/prepare-embeddings.mjs",
              ),
              client.embeddings,
            ],
            {
              windowsHide: true,
              shell: false,
              stdio: ["ignore", "pipe", "pipe"],
            },
          );
          child.stdout.on("data", (chunk) => output.append(String(chunk)));
          child.stderr.on("data", (chunk) => output.append(String(chunk)));
          child.once("error", reject);
          child.once("exit", (code) =>
            code === 0
              ? resolve()
              : reject(
                  new Error(
                    tx(
                      "Local model preparation failed. See Contextory output; lexical search remains available.",
                    ),
                  ),
                ),
          );
        }),
    );
    await refresh();
  });
  context.subscriptions.push(
    vscode.extensions.onDidChange(() => {
      for (const [client, folder] of clientFolders)
        void configureLattix(client, folder);
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration("contextory")) return;
      void (async () => {
        if (!projectClients.size) await startWhenReady();
        for (const pending of projectClients.values()) {
          const client = await pending;
          const folder = clientFolders.get(client)!;
          if (
            event.affectsConfiguration("contextory.autoConnect", folder.uri) ||
            event.affectsConfiguration("contextory.startupAgent", folder.uri)
          )
            await prepareStartupAgents(client);
          if (
            event.affectsConfiguration("contextory.checks", folder.uri) ||
            event.affectsConfiguration(
              "contextory.pythonExecutable",
              folder.uri,
            ) ||
            event.affectsConfiguration(
              "contextory.lattixEnabled",
              folder.uri,
            ) ||
            event.affectsConfiguration(
              "contextory.cleanup.handleExecutable",
              folder.uri,
            )
          ) {
            await configureClient(client, folder);
          }
        }
        offerSetupReload();
        if (projectClients.size) await refresh();
      })().catch((error) => output.appendLine(error.message));
    }),
  );
  context.subscriptions.push(
    vscode.workspace.onDidChangeTextDocument((event) => {
      const folder = vscode.workspace.getWorkspaceFolder(event.document.uri);
      const pending = folder && projectClients.get(folder.uri.fsPath);
      if (pending)
        void pending
          .then((client) => client.call("analysis.invalidate"))
          .catch(() => {});
    }),
  );
  const startWhenReady = async () => {
    if (
      vscode.workspace.isTrusted &&
      vscode.workspace.workspaceFolders?.length &&
      vscode.workspace.workspaceFolders.every(
        (folder) => folder.uri.scheme === "file",
      )
    ) {
      try {
        await refresh();
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error);
        output.appendLine(text);
        post({ type: "notice", text });
        recover(error);
      }
    }
  };
  context.subscriptions.push(
    vscode.workspace.onDidGrantWorkspaceTrust(() => {
      void startWhenReady();
    }),
  );
  const ready = startWhenReady();
  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      membership = "";
      lastGraph = undefined;
      lastRelationships = undefined;
      sidebarNavigation = undefined;
      publishWorkspaceState({ type: "projectChanging" });
      if (!vscode.workspace.workspaceFolders?.length) {
        reconnect.reset();
        for (const pending of projectClients.values())
          void pending.then((client) => client.close());
        projectClients.clear();
        workspaceInfo = undefined;
        post({
          type: "notice",
          text: tx("Open a trusted local project folder to use Contextory."),
        });
        return;
      }
      void startWhenReady();
    }),
    vscode.extensions.onDidChange(() => {
      if (
        !vscode.workspace.isTrusted ||
        !vscode.workspace.workspaceFolders?.length ||
        vscode.workspace.workspaceFolders.some(
          (folder) => folder.uri.scheme !== "file",
        )
      )
        return;
      void synchronizeProjects()
        .then(async () => {
          for (const pending of projectClients.values()) {
            const client = await pending;
            const folder = clientFolders.get(client);
            if (folder) void configureLattix(client, folder);
            await prepareStartupAgents(client);
          }
          offerSetupReload();
          await refresh();
        })
        .catch((error) => {
          output.appendLine(error.message);
          recover(error);
        });
    }),
  );
  portfolio = activatePortfolio(context, {
    openWorkspace: async (folderRoot, section) => {
      if (
        !(await workspaceFolderForRoot(
          vscode.workspace.workspaceFolders,
          folderRoot,
        ))
      ) {
        if (
          !vscode.workspace.updateWorkspaceFolders(
            vscode.workspace.workspaceFolders?.length ?? 0,
            0,
            { uri: vscode.Uri.file(folderRoot) },
          )
        )
          throw new Error(
            tx("Could not add the project folder to this workspace."),
          );
        const deadline = Date.now() + 10000;
        while (
          !(await workspaceFolderForRoot(
            vscode.workspace.workspaceFolders,
            folderRoot,
          )) &&
          Date.now() < deadline
        )
          await new Promise((resolve) => setTimeout(resolve, 100));
      }
      await selectProjectRoot(folderRoot);
      if (isEditorTool(section)) showTool(section);
    },
    projectTool: async (folderRoot, name, args) =>
      (await service(folderRoot)).call<Record<string, unknown>>("tools/call", {
        name,
        arguments: args,
      }),
    copyMcp: async () => {
      await vscode.commands.executeCommand("contextory.connectGenericMcp");
    },
  });
  for (const client of running)
    void client
      .call("portfolio.configure", {
        clientId: client.id,
        directory: portfolio.directory,
      })
      .catch((error) => output.appendLine(error.message));
  return {
    ready,
    projects: async () => {
      await synchronizeProjects();
      return workspaceInfo;
    },
    selectProject: async (projectId: string) => {
      await synchronizeProjects();
      const project = workspaceInfo?.projects.find((p) => p.id === projectId);
      const entry =
        project &&
        [...clientFolders].find(([client]) => client.root === project.root);
      if (!entry) throw new Error(tx("Unknown workspace project."));
      await selectProjectRoot(entry[1].uri.fsPath);
    },
    registerVisibleQueueStarter: (starter: VisibleQueueStarter) => {
      const registration = visibleQueue.register(starter);
      for (const client of clientFolders.keys()) void processIntake(client);
      return registration;
    },
    health: async () => (await service()).call("health"),
    tool: async (name: string, args: unknown) =>
      (await service()).call("tools/call", { name, arguments: args }),
    trace,
    relationships: showRelationships,
    openSource,
    refresh,
    storage: async () => (await service()).storage,
    sidebarViews: () => ({
      projects: portfolio?.isVisible() ?? false,
      work: view?.visible ?? false,
    }),
    openProjectDetails: (projectId: string) => portfolio?.project(projectId),
    operationId: () => randomUUID(),
  };
}
