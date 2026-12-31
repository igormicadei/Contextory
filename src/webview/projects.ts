import { renderDependencyGraph } from "./dependency-graph";
import type { DependencyGraph } from "../projects/dependency-graph";
import { ui, tx } from "../i18n";
import { escape, button } from "./html";
import type { Dashboard } from "../contracts/model";
import type { CleanupNode } from "../storage/cleanup";

type CleanupPlan = {
  id: string;
  revision: number;
  nodes: CleanupNode[];
  root: string;
  expiresAt: number;
  results: {
    id: string;
    path: string;
    state: string;
    error?: string;
    bytes: number;
  }[];
  volume?: { availableBytes: number };
  running?: boolean;
  auditFailure?: string;
  audit?: {
    at: string;
    removedLogicalBytes: number;
    availableBytesChange: number;
    remaining: {
      path: string;
      exists: boolean;
      bytes?: number;
      reason?: string;
    }[];
  };
};
type Worktree = {
  id: string;
  root: string;
  head: string;
  branch?: string;
  detached: boolean;
  primary: boolean;
  protected: boolean;
  files: { status: string; path: string }[];
  records: { id: string; title: string; state: string; kind: string }[];
  sessions: {
    id: string;
    revision: number;
    provider?: string;
    nativeSessionId?: string;
    state: string;
  }[];
  retirementBlockers: string[];
  eligible?: boolean;
  integrationBlockers?: string[];
  integrated?: boolean;
};
type Integration = { head: string; fingerprint: string; worktrees: Worktree[] };
const bytes = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1024 ** 2
      ? `${(n / 1024).toFixed(1)} KiB`
      : n < 1024 ** 3
        ? `${(n / 1024 ** 2).toFixed(1)} MiB`
        : `${(n / 1024 ** 3).toFixed(2)} GiB`;

export class ProjectViews {
  worktreeId = "";
  private worktrees: Worktree[] = [];
  private plan?: CleanupPlan;
  private integrations?: Integration;
  private selected = new Set<string>();
  private releaseSelected = new Set<string>();
  private requests = new Map<string, { kind: string; sequence: number }>();
  private sequence = 0;
  private latest = new Map<string, number>();
  private graph?: DependencyGraph;
  private portfolioId = "";
  private graphFocus: string | undefined;
  private loading = new Set<string>();
  private error = "";
  private reviewing = false;
  private dependencies: Record<string, unknown>[] = [];
  private loadedWorktrees = false;
  private loadedPortfolio = false;
  private project?: {
    metadata: { title: string; description: string };
    summary?: unknown;
  };
  constructor(
    private send: (message: Record<string, unknown>) => void,
    private render: () => void,
    private dashboard: () => Dashboard | undefined,
  ) {}
  reset() {
    this.worktreeId = "";
    this.worktrees = [];
    this.plan = undefined;
    this.integrations = undefined;
    this.selected.clear();
    this.releaseSelected.clear();
    this.requests.clear();
    this.loading.clear();
    this.error = "";
    this.reviewing = false;
    this.dependencies = [];
    this.loadedWorktrees = false;
    this.loadedPortfolio = false;
    this.project = undefined;
    this.graph = undefined;
    this.portfolioId = "";
    this.graphFocus = undefined;
    this.latest.clear();
  }
  private call(kind: string, name: string, args: Record<string, unknown> = {}) {
    const sequence = ++this.sequence,
      id = `projects:${kind}:${sequence}`;
    this.latest.set(kind, sequence);
    this.requests.set(id, { kind, sequence });
    this.loading.add(kind);
    this.error = "";
    this.send({ type: "tool", name, requestId: id, arguments: args });
  }
  activate(screen: string) {
    if (!this.loadedWorktrees && !this.loading.has("worktrees"))
      this.call("worktrees", "contextory_worktree_get");
    if (
      (screen === "dependencies" || screen === "project") &&
      !this.loadedPortfolio &&
      !this.loading.has("portfolio")
    )
      this.call("portfolio", "lattix_projects_list", { offset: 0, limit: 100 });
  }
  message(message: Record<string, any>) {
    const id = String(message.requestId ?? ""),
      request = this.requests.get(id);
    if (!request) return;
    this.requests.delete(id);
    if (this.latest.get(request.kind) !== request.sequence) return;
    this.loading.delete(request.kind);
    if (message.type === "toolError") {
      this.error = String(
        message.text ?? tx("The operation could not be completed."),
      );
      return;
    }
    if (message.type !== "toolResult") return;
    const result = message.result;
    if (request.kind === "worktrees") {
      this.worktrees = result.worktrees ?? [];
      this.loadedWorktrees = true;
    }
    if (request.kind === "plan" || request.kind === "cleanup") {
      this.plan = result;
      this.selected.clear();
      this.reviewing = false;
    }
    if (request.kind === "integrations" || request.kind === "integrate") {
      if (request.kind === "integrate")
        this.call("integrations", "contextory_release_integrations_get");
      else this.integrations = result;
      this.releaseSelected.clear();
    }
    if (request.kind === "associate" || request.kind === "protect")
      this.call("worktrees", "contextory_worktree_get");
    if (request.kind === "portfolio") {
      const normalize = (s: string) =>
        s.replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
      const root = this.dashboard()?.root;
      const project = (result.projects ?? []).find((p: any) =>
        (p.targets ?? []).some(
          (target: any) =>
            target.kind === "folder" &&
            typeof target.label === "string" &&
            root &&
            normalize(target.label) === normalize(root),
        ),
      );
      if (project) {
        this.loadedPortfolio = true;
        this.project = project;
        this.portfolioId = project.id;
        this.call("dependencies", "lattix_dependencies_list", {
          projectId: project.id,
        });
        this.call("graph", "lattix_dependency_graph_get", {
          projectId: project.id,
        });
      } else {
        const offset =
          Number(result.offset ?? 0) + (result.projects ?? []).length;
        if (offset < Number(result.total ?? 0) && offset > 0)
          this.call("portfolio", "lattix_projects_list", {
            offset,
            limit: 100,
          });
        else {
          this.loadedPortfolio = true;
          this.call("graph", "lattix_dependency_graph_get");
        }
      }
    }
    if (request.kind === "graph") this.graph = result;
    if (request.kind === "session")
      this.call("worktrees", "contextory_worktree_get");
    if (request.kind === "dependencies")
      this.dependencies = Array.isArray(result) ? result : [];
  }
  scope() {
    const opts = this.worktrees
      .map(
        (w) =>
          ui`<option value="${escape(w.id)}" ${w.id === this.worktreeId ? "selected" : ""}>${escape(w.branch ?? tx("Detached"))} · ${escape(w.root)}${w.primary ? " · " + tx("Primary") : ""}</option>`,
      )
      .join("");
    return ui`<div class="checkout-scope"><label for="project-checkout">Checkout</label><select id="project-checkout" name="projectCheckout" ${this.loading.has("plan") || this.loading.has("cleanup") ? "disabled" : ""}><option value="">Connected project checkout</option>${opts}</select><span class="muted">Native chat scope changes only through an explicit session association.</span></div>`;
  }
  navigation() {
    return ui`<nav class="project-destinations" aria-label="Project workspace">${[
      ["project", "Overview"],
      ["development", "Development"],
      ["documentation", "Documentation"],
      ["dependencies", "Dependencies"],
      ["storage", "Storage"],
      ["versions", "Releases"],
      ["worktrees", "Worktrees"],
    ]
      .map(([id, label]) => button("openTool", tx(label), `data-tool="${id}"`))
      .join("")}</nav>`;
  }
  overview() {
    return ui`<section class="project-maintenance"><div class="section-heading"><h1>${escape(this.project?.metadata.title ?? this.dashboard()?.root ?? tx("Project overview"))}</h1>${button("projectMetadata", tx("Project details"))}</div><p>${escape(this.project?.metadata.description ?? tx("Organize the project, continue development and maintain its worktrees, storage and releases."))}</p>${this.notice()}<div class="project-summary-grid"><article><h2>Development</h2><p>Requests, milestones, specifications and native conversations share the project history.</p>${button("openTool", tx("Open development"), 'data-tool="development"')}</article><article><h2>Maintenance</h2><p>Review storage and completed work before cleanup or release preparation.</p>${button("openTool", tx("Review storage"), 'data-tool="storage"')}</article></div></section>`;
  }
  private chosen() {
    const nodes = this.plan?.nodes ?? [];
    return nodes
      .filter((n) => this.selected.has(n.id))
      .filter(
        (n) =>
          !nodes.some(
            (parent) =>
              parent.id !== n.id &&
              this.selected.has(parent.id) &&
              n.category !== "worktree" &&
              parent.category !== "worktree" &&
              n.path.startsWith(parent.path + "/"),
          ),
      );
  }
  private covered(node: CleanupNode) {
    return this.chosen().some(
      (n) =>
        n.id === node.id ||
        (n.category !== "worktree" && node.path.startsWith(n.path + "/")),
    );
  }
  private select(node: CleanupNode, checked: boolean) {
    const nodes = this.plan?.nodes ?? [];
    if (checked) {
      if (node.eligible) this.selected.add(node.id);
      else
        for (const n of nodes.filter(
          (n) => n.eligible && n.path.startsWith(node.path + "/"),
        ))
          this.selected.add(n.id);
    } else {
      for (const n of nodes)
        if (
          n.id === node.id ||
          n.path.startsWith(node.path + "/") ||
          node.path.startsWith(n.path + "/")
        )
          this.selected.delete(n.id);
    }
    this.selected = new Set(this.chosen().map((n) => n.id));
    this.reviewing = false;
    this.render();
  }
  storage() {
    const nodes = this.plan?.nodes ?? [],
      chosen = this.chosen(),
      total = chosen.reduce((sum, n) => sum + n.bytes, 0);
    const tree = (parent?: string): string =>
      nodes
        .filter((n) => n.parentId === parent)
        .map((node) => {
          const children = nodes.some((n) => n.parentId === node.id),
            descendants = nodes.some(
              (n) => n.eligible && n.path.startsWith(node.path + "/"),
            );
          const checkbox = ui`<input type="checkbox" data-cleanup-id="${escape(node.id)}" aria-label="${escape(node.path)}" ${this.covered(node) ? "checked" : ""} ${(!node.eligible && !descendants) || this.loading.has("cleanup") ? "disabled" : ""}>`;
          const row = ui`<div class="cleanup-node"><label>${checkbox}<span class="cleanup-path">${escape(node.path)}</span></label><span>${bytes(node.bytes)}</span><span class="cleanup-kind">${escape(tx(node.category))}</span></div><p class="muted cleanup-reason">${escape(tx(node.reason))}</p>`;
          return children
            ? ui`<details open class="cleanup-branch"><summary>${escape(node.path)}</summary>${row}<div class="cleanup-children">${tree(node.id)}</div></details>`
            : ui`<div class="cleanup-leaf">${row}</div>`;
        })
        .join("");
    return ui`<section class="project-maintenance"><div class="section-heading"><h1>Storage & cleanup</h1>${button("projectAnalyze", tx("Analyze cleanup"), this.loading.has("cleanup") ? "disabled" : "", "primary")}</div><p class="muted">Classify project output, inspect retained content and choose exact removal targets.</p>${this.scope()}<label class="cleanup-filter">Optional project-relative folder<input name="cleanupPath" placeholder="For example: test-results"></label>${this.notice()}${this.loading.has("plan") ? ui`<p role="status">Inspecting files, worktrees and active consumers…</p>` : ""}${this.plan ? ui`<p class="muted">${escape(this.plan.root)} · ${nodes.filter((n) => n.eligible).length} selectable folders · ${bytes(this.plan.volume?.availableBytes ?? 0)} available</p><div class="cleanup-tree">${tree()}</div><div class="cleanup-selection"><strong>${bytes(total)} selected</strong><span>${chosen.length} removal units</span>${button("projectSuggested", tx("Select generated output"))}${button("projectReview", tx("Review selected"), chosen.length && !this.loading.has("cleanup") ? "" : "disabled", "primary")}</div>${this.reviewing ? ui`<section class="cleanup-review" aria-label="Review selected cleanup"><h2>Review selected cleanup</h2><ul>${chosen.map((n) => ui`<li>${escape(n.path)} · ${bytes(n.bytes)}</li>`).join("")}</ul><p>Protected content stays in place. The operation checks this selection again before removal.</p><div class="actions">${button("projectCancelReview", tx("Back"))}${button("projectClean", tx("Clean selected"), this.loading.has("cleanup") ? "disabled" : "", "primary")}</div></section>` : ""}${this.plan.auditFailure ? ui`<p role="alert">${escape(this.plan.auditFailure)}</p>` : ""}${this.plan.results.length ? ui`<section aria-live="polite"><h2>Cleanup results</h2>${this.plan.results.map((r) => ui`<p><strong>${escape(r.state)}</strong> ${escape(r.path)}${r.error ? ui` — ${escape(r.error)}` : ""}</p>`).join("")}${this.plan.audit ? ui`<p>Fresh residual audit</p><p>${bytes(this.plan.audit.removedLogicalBytes)} logical bytes removed · ${bytes(Math.abs(this.plan.audit.availableBytesChange ?? 0))} volume change · ${this.plan.audit.remaining.filter((r) => r.exists).length} paths remain</p>` : ui`<p>Run a new analysis to verify the remaining content.</p>`}</section>` : ""}` : ui`<p class="empty-state">Analyze cleanup to build a current selection tree. Unknown, retained and active content is preserved.</p>`}<p class="muted">Sizes are logical file bytes. Agent routines use the same planner and executor. No process is stopped automatically.</p></section>`;
  }
  worktreeView() {
    const records = (this.dashboard()?.entities ?? []).filter(
      (e) =>
        ["request", "milestone", "spec"].includes(e.kind) &&
        !["completed", "completed_with_waivers", "cancelled"].includes(e.state),
    );
    return ui`<section class="project-maintenance"><div class="section-heading"><h1>Worktrees</h1>${button("projectWorktrees", tx("Refresh"))}</div><p>Track where requests, milestones and specifications are developed, with exact session associations.</p>${this.notice()}${this.worktrees
      .map(
        (w) =>
          ui`<article class="worktree-card"><div class="section-heading"><h2>${escape(w.branch ?? tx("Detached checkout"))}</h2><span>${w.primary ? tx("Primary") : w.integrated ? tx("Integrated") : tx("Separate work")}</span></div><code>${escape(w.root)}</code><p class="muted">${escape(w.head)}</p><h3>Associated work</h3>${w.records.length ? w.records.map((r) => ui`<p>${escape(r.id)} · ${escape(r.title)} · ${escape(r.state)}</p>`).join("") : ui`<p class="muted">No tracked work is associated.</p>`}<label>Associate tracked work<select data-worktree-record="${escape(w.id)}"><option value="">Choose a record</option>${records.map((r) => ui`<option value="${escape(r.id)}">${escape(r.id)} · ${escape(r.title)}</option>`).join("")}</select></label>${button("projectAssociate", tx("Associate"), `data-id="${escape(w.id)}"`)}<h3>Chat sessions</h3>${w.sessions.length ? w.sessions.map((s) => ui`<p>${escape(String(s.provider ?? ""))} · ${escape(s.id)} · ${escape(String(s.nativeSessionId ?? tx("Native identity unavailable")))} · ${escape(s.state)} ${s.state === "active" ? button("projectEndSession", tx("End checkout use"), `data-id="${escape(w.id)}" data-session="${escape(s.id)}" data-revision="${s.revision}"`) : ""}</p>`).join("") : ui`<p class="muted">No exact session association is recorded. This does not prove inactivity.</p>`}<label>Associate exact session<select data-worktree-session="${escape(w.id)}"><option value="">Choose a session</option>${(
            this.dashboard()?.entities ?? []
          )
            .filter(
              (e) =>
                e.kind === "session" &&
                !e.data.worktreeId &&
                e.state === "active",
            )
            .map(
              (e) =>
                ui`<option value="${escape(e.id)}">${escape(e.id)} · ${escape(e.title)}</option>`,
            )
            .join(
              "",
            )}</select></label>${button("projectSession", tx("Associate session"), `data-id="${escape(w.id)}"`)}<details><summary>Files and retirement state</summary><p>${escape(w.retirementBlockers.join(" ") || tx("Eligible for Git retirement after consumer verification."))}</p><ul>${w.files
            .slice(0, 100)
            .map(
              (f) =>
                ui`<li><code>${escape(f.status)} ${escape(f.path)}</code></li>`,
            )
            .join(
              "",
            )}</ul>${w.files.length > 100 ? ui`<p>Inspect the full file inventory with the worktree tool before reconciliation.</p>` : ""}</details></article>`,
      )
      .join("")}</section>`;
  }
  releaseView() {
    return ui`<section class="release-integrations"><div class="section-heading"><h2>Completed worktrees</h2>${button("projectIntegrations", tx("Review finished work"))}</div><p class="muted">Integrate eligible completed work through its retained branches before preparing the final release snapshot.</p>${this.notice()}${this.integrations ? ui`${this.integrations.worktrees.map((w) => ui`<label class="integration-choice"><input type="checkbox" data-integration-id="${escape(w.id)}" ${w.eligible ? "" : "disabled"} ${this.releaseSelected.has(w.id) ? "checked" : ""}><span>${escape(w.branch ?? w.root)}<small>${escape(w.integrated ? tx("Already integrated") : (w.integrationBlockers ?? []).join(" ") || tx("Ready for verified integration"))}</small></span></label>`).join("")}${button("projectIntegrate", tx("Integrate selected work"), this.releaseSelected.size && !this.loading.has("integrate") ? "" : "disabled")}` : ""}</section>`;
  }
  dependencyView() {
    return ui`<section class="project-maintenance"><div class="section-heading"><h1>Dependencies</h1>${button("projectDependencies", tx("Refresh"))}</div><p class="muted">Provider and consumer relationships share the project collection. Install and update actions retain their concrete preview and confirmation.</p>${this.notice()}${this.dependencies.length ? ui`<div class="table-scroll"><table><thead><tr><th>Provider</th><th>Installed</th><th>Available</th><th>State</th></tr></thead><tbody>${this.dependencies.map((d) => ui`<tr><td>${escape(String((d.source as { name?: string; url?: string })?.name ?? (d.source as { url?: string })?.url ?? d.providerId))}</td><td>${escape(String(d.installed ?? tx("Unknown")))}</td><td>${escape(String(d.available ?? tx("Unknown")))}</td><td>${escape(String(d.status))}</td></tr>`).join("")}</tbody></table></div>` : ui`<p>No dependency observations are linked to this project yet.</p>`}<section class="mapped-dependency-graph"></section>${button("projectDependencyActions", tx("Install or update dependencies"))}</section>`;
  }
  private notice() {
    return this.error
      ? ui`<p role="alert" class="error">${escape(this.error)}</p>`
      : "";
  }
  action(action: string | undefined, element: Element) {
    if (!action?.startsWith("project")) return false;
    const data = (element as HTMLElement).dataset;
    switch (action) {
      case "projectAnalyze": {
        const path = (
          document.querySelector(
            '[name="cleanupPath"]',
          ) as HTMLInputElement | null
        )?.value.trim();
        this.selected.clear();
        this.reviewing = false;
        this.call("plan", "contextory_cleanup_plan", {
          ...(this.worktreeId ? { worktreeId: this.worktreeId } : {}),
          ...(path ? { paths: [path] } : {}),
        });
        break;
      }
      case "projectSuggested":
        this.selected = new Set(
          this.plan?.nodes
            .filter((n) => n.eligible && n.category === "generated")
            .map((n) => n.id),
        );
        this.selected = new Set(this.chosen().map((n) => n.id));
        break;
      case "projectReview":
        this.reviewing = this.chosen().length > 0;
        break;
      case "projectCancelReview":
        this.reviewing = false;
        break;
      case "projectClean":
        if (this.plan && this.reviewing && !this.loading.has("cleanup"))
          this.call("cleanup", "contextory_cleanup_change", {
            action: "apply",
            planId: this.plan.id,
            expectedRevision: this.plan.revision,
            selected: this.chosen().map((n) => n.id),
            operationId: crypto.randomUUID(),
            authorization:
              "The user reviewed and selected these exact candidates in Storage and clicked Clean selected.",
          });
        break;
      case "projectWorktrees":
        this.call("worktrees", "contextory_worktree_get");
        break;
      case "projectAssociate": {
        const id = (
          document.querySelector(
            `[data-worktree-record="${CSS.escape(data.id ?? "")}"]`,
          ) as HTMLSelectElement | null
        )?.value;
        const record = this.dashboard()?.entities.find((e) => e.id === id);
        if (record)
          this.call("associate", "contextory_worktree_change", {
            action: "associate",
            worktreeId: data.id,
            recordId: record.id,
            expectedRevision: record.revision,
            reason: "User selected this worktree for the tracked record.",
            operationId: crypto.randomUUID(),
          });
        break;
      }
      case "projectSession": {
        const id = (
          document.querySelector(
            `[data-worktree-session="${CSS.escape(data.id ?? "")}"]`,
          ) as HTMLSelectElement | null
        )?.value;
        const session = this.dashboard()?.entities.find(
          (e) => e.id === id && e.kind === "session",
        );
        if (session)
          this.call("session", "contextory_worktree_change", {
            action: "session",
            worktreeId: data.id,
            sessionId: session.id,
            expectedRevision: session.revision,
            reason:
              "The user selected this exact Contextory session for checkout use.",
            operationId: crypto.randomUUID(),
          });
        break;
      }
      case "projectEndSession":
        this.call("session", "contextory_worktree_change", {
          action: "end-session",
          worktreeId: data.id,
          sessionId: data.session,
          expectedRevision: Number(data.revision),
          reason:
            "The user explicitly ended this exact session checkout use. No conversation or process was stopped.",
          operationId: crypto.randomUUID(),
        });
        break;
      case "projectIntegrations":
        this.call("integrations", "contextory_release_integrations_get");
        break;
      case "projectIntegrate":
        if (this.integrations && this.releaseSelected.size)
          this.call("integrate", "contextory_release_integrations_change", {
            fingerprint: this.integrations.fingerprint,
            expectedHead: this.integrations.head,
            worktreeIds: [...this.releaseSelected],
            operationId: crypto.randomUUID(),
            authorization:
              "The user selected these completed worktrees for release integration.",
          });
        break;
      case "projectDependencies":
        this.loadedPortfolio = false;
        this.activate("dependencies");
        break;
      case "projectDependencyActions":
        this.send({ type: "portfolioDependencies" });
        break;
      case "projectMetadata":
        this.send({ type: "portfolioDetails" });
        break;
      default:
        return false;
    }
    this.render();
    return true;
  }
  mount(root: HTMLElement) {
    const graph = root.querySelector<HTMLElement>(".mapped-dependency-graph");
    if (graph && this.graph)
      renderDependencyGraph(
        graph,
        this.graph,
        this.graphFocus ?? this.portfolioId,
        (id) => this.send({ type: "portfolioProject", portfolioProjectId: id }),
        tx,
        (id) => {
          this.graphFocus = id;
        },
      );
    const picker = root.querySelector<HTMLSelectElement>(
      '[name="projectCheckout"]',
    );
    if (picker)
      picker.onchange = () => {
        this.worktreeId = picker.value;
        this.plan = undefined;
        this.selected.clear();
        this.reviewing = false;
        this.render();
      };
    for (const input of root.querySelectorAll<HTMLInputElement>(
      "[data-cleanup-id]",
    )) {
      const node = this.plan?.nodes.find(
        (n) => n.id === input.dataset.cleanupId,
      );
      if (!node) continue;
      input.indeterminate =
        !this.covered(node) &&
        this.chosen().some((n) => n.path.startsWith(node.path + "/"));
      input.onchange = () => this.select(node, input.checked);
    }
    for (const input of root.querySelectorAll<HTMLInputElement>(
      "[data-integration-id]",
    ))
      input.onchange = () => {
        if (input.checked)
          this.releaseSelected.add(input.dataset.integrationId!);
        else this.releaseSelected.delete(input.dataset.integrationId!);
        this.render();
      };
  }
}
