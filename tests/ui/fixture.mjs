const time = "2026-11-12T12:00:00Z";
const entity = (id, kind, title, data, parentId, state = "active") => ({
  id,
  kind,
  title,
  data,
  parentId,
  state,
  revision: 1,
  createdAt: time,
  updatedAt: time,
});
const dashboard = {
  references: [],
  catalog: { observed: 1, pendingChanges: 1, approved: 1, entries: 2 },
  approvalPolicy: { enabled: false, revision: 0 },
  checks: [],
  root: "C:/Projects/Checkout",
  projectId: "demo",
  sequence: 7,
  connections: ["codex", "claude", "bob"].map((provider) => ({
    provider,
    configured: provider === "codex",
    mcpSeen: provider === "codex" ? time : undefined,
    hookSeen: provider === "codex" ? time : undefined,
    lastEvent: "SessionStart",
  })),
  semantic: {
    ready: false,
    model: "Xenova/all-MiniLM-L6-v2",
    detail: "Lexical search ready. Optional local model not prepared.",
  },
  recipes: [],
  entities: [
    ...Array.from({ length: 7 }, (_, i) =>
      entity(`REQ-open-${i}`, "request", `Workspace improvement ${i + 1}`, {
        description: "Additional authorized work",
      }),
    ),
    entity(
      "REQ-closed",
      "request",
      "Completed cleanup",
      { description: "Old work" },
      undefined,
      "completed",
    ),
    entity("REQ-demo", "request", "Make checkout reliable", {
      description: "Keep customer orders safe when payment services are slow.",
    }),
    entity(
      "MS-demo",
      "milestone",
      "Reliable payment processing",
      {},
      "REQ-demo",
    ),
    entity(
      "SPEC-demo",
      "spec",
      "Retry temporary payment failures",
      {
        description: "Retry safely without charging the customer twice.",
        criteria: [
          {
            id: "AC-1",
            text: "A retry preserves the payment idempotency key.",
          },
        ],
        paths: ["src/payments.ts"],
      },
      "MS-demo",
      "implementing",
    ),
    entity(
      "SPEC-baseline",
      "spec",
      "Validate the payment gateway contract",
      {
        description: "Document the gateway retry guarantees.",
        criteria: [{ id: "AC-1", text: "Gateway guarantees are documented." }],
      },
      "MS-demo",
      "completed",
    ),
    entity(
      "ISS-demo",
      "finding",
      "Retries created duplicate charges",
      {
        observation: "The retry generated a new payment key.",
        impact: "Customers could be charged twice.",
        resolution: "Reuse the original key for every attempt.",
        sources: [{ path: "src/payments.ts", line: 14 }],
      },
      "SPEC-demo",
      "resolved",
    ),
    entity(
      "DEC-demo",
      "decision",
      "Preserve payment identity",
      {
        choice: "Keep one idempotency key per payment.",
        rationale: "Retries must refer to the same transaction.",
        alternatives: "Database locking adds contention.",
        consequences: "Store the key with the order.",
        provenance: "agent-authored",
      },
      "SPEC-demo",
    ),
    entity(
      "EV-demo",
      "evidence",
      "Payment unit tests",
      {
        origin: "contextory-runner",
        detail: "12 tests passed",
        criteria: ["AC-1"],
      },
      "SPEC-demo",
      "passed",
    ),
    entity(
      "OUT-demo",
      "outcome",
      "Safe retries",
      {
        summary: "Preserved transaction identity across retries.",
        issuesSummary: "Fixed duplicate payment keys.",
        decisionsSummary: "One key per payment.",
        limitations: "Third-party failures still return an error.",
        report: "Validated payment behavior.",
      },
      "SPEC-demo",
      "submitted",
    ),
  ],
  events: [
    {
      sequence: 7,
      type: "finding.resolved",
      entityId: "SPEC-demo",
      actor: "codex",
      time,
      data: {},
    },
  ],
};
const context = dashboard.entities
  .filter((e) => ["REQ-demo", "MS-demo", "SPEC-demo"].includes(e.id))
  .map((e) => ({ id: e.id, title: e.title, kind: e.kind }));
const historyEvents = Array.from({ length: 85 }, (_, i) => ({
  sequence: 85 - i,
  type: "decision.created",
  entityId: "DEC-demo",
  actor: "codex",
  time,
  data: {},
  title: `Recorded design decision: Preserve payment identity (${85 - i})`,
  context,
}));
dashboard.events = historyEvents.slice(0, 3);
const graph = {
  id: "graph-demo",
  snapshotId: "snapshot-demo",
  root: { path: "src/payments.ts", symbol: "checkout" },
  view: "flow",
  engine: "typescript",
  partial: false,
  unsaved: false,
  durationMs: 24,
  limits: {
    callDepth: 5,
    nodes: 150,
    edges: 300,
    targetsPerCall: 10,
    timeoutMs: 2000,
  },
  nodes: [
    ["n1", "function", "checkout", 0],
    ["n2", "branch", "payment succeeded?", 0],
    ["n3", "call", "saveOrder()", 1],
    ["n4", "call", "retryPayment()", 1],
  ].map(([id, kind, label, depth], i) => ({
    id,
    kind,
    label,
    depth,
    source: { path: "src/payments.ts", line: 10 + i, character: 0 },
  })),
  edges: [
    { id: "e1", from: "n1", to: "n2", kind: "entry" },
    { id: "e2", from: "n2", to: "n3", kind: "branch", label: "true" },
    { id: "e3", from: "n2", to: "n4", kind: "branch", label: "false" },
  ],
  frontier: [{ nodeId: "n4", reason: "depth", handle: "n4" }],
  gaps: ["Static possible paths only. Runtime dispatch may be unresolved."],
};
const send = (data) => window.postMessage(data, "*");
const previewTabs = new Map();
const preview = (window.contextoryPreview = window.opener
  ?.contextoryPreview ?? {
  sidebar: window,
  openTool(message) {
    const { tool, path, recordId } = message;
    const current = previewTabs.get(tool);
    const navigation =
      path !== undefined || recordId !== undefined
        ? { type: "navigate", screen: tool, path, recordId }
        : undefined;
    if (current && !current.window.closed) {
      if (navigation && current.ready)
        current.window.postMessage(navigation, location.origin);
      else if (navigation) current.navigation = navigation;
      current.window.focus();
    } else {
      const tab = window.open(`/${tool}.html${location.search}`, "_blank");
      if (tab) previewTabs.set(tool, { window: tab, navigation });
    }
  },
  ready(tool, tab) {
    const current = previewTabs.get(tool);
    if (current?.window !== tab) return;
    current.ready = true;
    if (current.navigation)
      tab.postMessage(current.navigation, location.origin);
    current.navigation = undefined;
  },
});
const related = (entity) => ({
  id: entity.id,
  kind: entity.kind,
  title: entity.title,
  description: entity.data.description ?? entity.data.choice ?? "",
  state: entity.state,
  revision: entity.revision,
  sources:
    entity.data.sources ?? (entity.data.paths ?? []).map((path) => ({ path })),
});
const relationshipGraph = {
  origin: "SPEC-demo",
  subject: related(dashboard.entities.find((e) => e.id === "SPEC-demo")),
  direction: "both",
  partial: false,
  depth: 5,
  limit: 60,
  nodes: dashboard.entities
    .filter((e) =>
      ["REQ-demo", "MS-demo", "DEC-demo", "REQ-open-0"].includes(e.id),
    )
    .map((e) => ({ ...related(e), depth: 1 }))
    .concat([
      {
        id: "source:src/payments.ts#checkout",
        kind: "source",
        title: "checkout in src/payments.ts",
        description: "Workspace source symbol checkout.",
        sources: [{ path: "src/payments.ts", symbol: "checkout" }],
        depth: 1,
      },
    ]),
  edges: [
    {
      id: "r1",
      source: "REQ-demo",
      target: "MS-demo",
      kind: "contains",
      rationale: "Project hierarchy",
    },
    {
      id: "r2",
      source: "MS-demo",
      target: "SPEC-demo",
      kind: "contains",
      rationale: "Project hierarchy",
    },
    {
      id: "r3",
      source: "SPEC-demo",
      target: "DEC-demo",
      kind: "contains",
      rationale: "Payment identity must survive retries.",
    },
    {
      id: "r4",
      source: "SPEC-demo",
      target: "source:src/payments.ts#checkout",
      kind: "implements",
      rationale: "Checkout reuses the order's idempotency key on each attempt.",
    },
    {
      id: "r5",
      source: "SPEC-demo",
      target: "REQ-open-0",
      kind: "related_to",
      rationale: "The follow-up request uses the same payment contract.",
    },
  ],
};
window.contextoryMessages = [];
const automation = {
  enabled: true,
  detected: ["codex", "claude"],
  host: "Visual Studio Code",
};
const architecture = {
  status: {
    state: "ready",
    snapshotId: "fixture",
    indexedAt: time,
    files: 12,
    symbols: 38,
    edges: 82,
    partial: true,
    gaps: ["Dynamic call targets remain unresolved."],
    changedFiles: 0,
  },
  conventions: ["Keep payment retries idempotent."],
  subsystems: [
    { name: "src/payments", files: 4, symbols: 16, paths: ["src/payments.ts"] },
    { name: "src/service", files: 3, symbols: 12, paths: ["src/service.ts"] },
  ],
  dependencies: [{ from: "src/service", to: "src/payments", count: 3 }],
  entryPoints: [{ path: "src/main.ts", line: 0 }],
  hubs: [{ name: "charge", path: "src/payments.ts", line: 14, references: 5 }],
};
const referenceCodebase = {
  id: "ref-legacy",
  name: "Legacy checkout",
  root: "C:/Projects/LegacyCheckout",
  role: "reference",
};
const catalogDefinition = {
  category: "feature",
  title: "Payment retries",
  description: "Retries preserve the original payment identity.",
  sources: [{ path: "src/payments.ts", symbol: "checkout" }],
  tests: [],
  testGap: "Gateway recovery still needs a behavioral test.",
};
const catalogBaseline = entity(
  "KN-observed",
  "knowledge",
  catalogDefinition.title,
  { content: catalogDefinition },
  "SPEC-demo",
  "observed",
);
const catalogScenario = new URLSearchParams(location.search).get("catalog");
let catalogBaselineStale = catalogScenario === "missing";
let failCatalogReview = catalogScenario === "changed-during-review";
const catalogUi = {
  category: "ui",
  title: "Retry payment control",
  description: "Recover from a failed charge.",
  sources: [{ path: "src/payments.ts" }],
  tests: [{ path: "tests/checkout.spec.ts" }],
  ui: {
    location: "Payment summary footer",
    element: "Retry payment button",
    trigger: "Click or keyboard activation",
    behavior: "Resubmit with the original payment identity",
    states: "Disabled while payment is processing",
  },
};
const catalogApproved = entity(
  "KN-approved",
  "knowledge",
  catalogUi.title,
  { content: catalogUi },
  "SPEC-demo",
  "approved",
);
const catalogProposal = entity(
  "KCH-demo",
  "knowledge_change",
  "revise: Retry payment control",
  {
    targetId: catalogApproved.id,
    targetRevision: 1,
    action: "revise",
    reason: "Show progress during recovery",
    explanation: {
      change: "Show progress during recovery",
      approvalReason:
        "The payment interaction changes and needs your decision.",
      behavior: "Show progress and disable repeat submission",
    },
    origin: {
      projectId: "demo",
      provider: "codex",
      nativeSessionId: "demo-session",
      specId: "SPEC-demo",
      sessionId: "SES-demo",
    },
    before: catalogUi,
    content: {
      ...catalogUi,
      ui: {
        ...catalogUi.ui,
        states: "Show progress and disable repeat submission",
      },
    },
  },
  "SPEC-demo",
  "pending",
);
if (catalogScenario === "observations-only") {
  catalogProposal.state = "auto_approved";
  dashboard.catalog.pendingChanges = 0;
  catalogApproved.data.maintenanceReview = {
    actor: "codex",
    mode: "agent-auto",
    reason:
      "Resolved helper conflict; payment result and process rules preserved.",
  };
  catalogApproved.data.lastChangeId = "KCH-auto";
}
const releaseFixture = entity(
  "REL-demo",
  "release",
  "Version 1.1.0",
  {
    version: "1.1.0",
    tag: "v1.1.0",
    remote: "origin",
    head: "abc123",
    commits: [
      { hash: "abc123", subject: "feat: navigation <script>unsafe</script>" },
    ],
    semantic: [
      { id: "DEC-demo", revision: 1, title: "Keep navigation stable" },
    ],
    files: [
      {
        path: "package.json",
        before: '{"version":"1.0.0"}',
        after: '{"version":"1.1.0"}',
      },
    ],
  },
  undefined,
  "prepared",
);
const previousRelease = entity(
  "REL-previous",
  "release",
  "Version 0.14.0",
  {
    version: "0.14.0",
    tag: "v0.14.0",
    commits: [
      { hash: "f17da44", subject: "feat: reliable workspace navigation" },
    ],
    semantic: [],
    files: [],
  },
  undefined,
  "observed",
);
const olderRelease = entity(
  "REL-older",
  "release",
  "Version 0.13.0",
  {
    version: "0.13.0",
    tag: "v0.13.0",
    commits: [{ hash: "a18114a", subject: "fix: preserve request history" }],
    semantic: [],
    files: [],
  },
  undefined,
  "observed",
);
const demoGuideGroups = [
  {
    id: "start",
    title: "Getting started",
    guides: [
      { id: "overview", title: "Overview" },
      { id: "install", title: "Installation" },
    ],
  },
  {
    id: "recovery",
    title: "Setup and troubleshooting",
    guides: [{ id: "troubleshooting", title: "Troubleshooting" }],
  },
];
let releasePrepared = false;
window.acquireVsCodeApi = () => ({
  getState() {},
  setState() {},
  postMessage(message) {
    window.contextoryMessages.push(message);
    if (message.type === "helpGuide") {
      const overview = message.id === "overview";
      send({
        type: "helpContent",
        requestId: message.requestId,
        ...(message.includeDirectory
          ? {
              directory: {
                guideGroups: demoGuideGroups,
                skills: [
                  { name: "contextory-plan", description: "Plan a change." },
                  {
                    name: "contextory-implement",
                    description: "Implement and verify the plan.",
                  },
                ],
                agents: [
                  { name: "Codex", skillPath: ".agents/skills", hooks: true },
                ],
                tools: [
                  {
                    name: "contextory_workspace_get",
                    description: "List projects.",
                  },
                ],
                editor: [
                  {
                    name: "contextory.checkConnections",
                    description: "Check Native Connections",
                  },
                ],
                cli: [
                  {
                    name: "projects [group-id]",
                    description: "List projects.",
                  },
                ],
              },
            }
          : {}),
        guide: {
          id: message.id,
          title: demoGuideGroups
            .flatMap(({ guides }) => guides)
            .find(({ id }) => id === message.id)?.title,
          sections: [
            {
              id: "start",
              title: "Getting started",
              blocks: [
                ...(overview
                  ? [
                      {
                        type: "link",
                        text: "Open the installation guide",
                        href: "install",
                      },
                      {
                        type: "link",
                        text: "Get help with setup",
                        href: "troubleshooting",
                      },
                    ]
                  : [
                      {
                        type: "paragraph",
                        text:
                          message.id === "install"
                            ? "Install Contextory from its VSIX package."
                            : "Check your native agent connection.",
                      },
                    ]),
              ],
            },
          ],
        },
      });
      return;
    }
    if (message.type === "releaseFiles") {
      send({
        type: "releaseFiles",
        requestId: message.requestId,
        windowsTerminal: true,
        files: [
          {
            version: "0.14.0",
            path: "artifacts/contextory-workspace-0.14.0.vsix",
          },
        ],
      });
    }
    if (message.type === "tool" && message.name === "contextory_docs_get") {
      const scenario = new URLSearchParams(location.search).get(
        "documentation",
      );
      if (scenario === "error")
        send({
          type: "toolError",
          requestId: message.requestId,
          text: "Documentation corpus is malformed",
        });
      else if (message.arguments.section === "job")
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: {
            state: "passed",
            data: {
              action: "validate",
              result: {
                valid: false,
                errors: ["Source changed; review the explanation"],
              },
            },
          },
        });
      else {
        const portuguese = message.arguments.locale === "pt-BR";
        const sections =
          scenario === "missing" || message.arguments.query === "no matches"
            ? []
            : [
                {
                  id: "docs:payments#retry",
                  pageId: "payments",
                  sectionId: "retry",
                  pageTitle: "Payment behavior",
                  title: portuguese ? "Repetir pagamentos" : "Retry a payment",
                  text: portuguese
                    ? "A repetição preserva a identidade do pagamento."
                    : "Retries preserve the payment identity. <script>alert('unsafe')</script>",
                  sources: [{ path: "src/payments.ts", line: 14 }],
                  records: [
                    {
                      id: "SPEC-demo",
                      title: "Retry failed payments",
                      state: "implementing",
                      kind: "spec",
                      revision: 1,
                    },
                  ],
                  freshness: { state: "stale", changed: ["src/payments.ts"] },
                  provenance:
                    "Authored explanation; source freshness and record approval are separate.",
                  truncated: false,
                },
              ];
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: {
            state: scenario === "missing" ? "missing" : "available",
            name: "Checkout",
            schemaVersion: 2,
            sections,
            total: sections.length,
            nextOffset: null,
            note: "Page all sections; authored explanations need source review.",
          },
        });
      }
    }
    if (message.type === "tool" && message.name === "contextory_docs_run")
      send({
        type: "toolResult",
        requestId: message.requestId,
        result: { jobId: "JOB-docs", state: "running" },
      });
    if (message.type === "tool") {
      const wt = {
        id: "wt-primary",
        root: dashboard.root,
        head: "a".repeat(40),
        branch: "main",
        primary: true,
        detached: false,
        protected: true,
        files: [],
        records: [],
        sessions: [],
        retirementBlockers: ["Primary checkout"],
      };
      const nodes = [
        {
          id: "runs",
          path: ".artifacts/runs",
          bytes: 8,
          files: 2,
          category: "generated",
          eligible: true,
          reason: "Disposable fixture output",
        },
        {
          id: "nested",
          parentId: "runs",
          path: ".artifacts/runs/nested",
          bytes: 5,
          files: 1,
          category: "generated",
          eligible: true,
          reason: "Disposable fixture output",
        },
        {
          id: "evidence",
          path: "artifacts/releases",
          bytes: 17,
          files: 1,
          category: "protected",
          eligible: false,
          reason: "Retained release evidence",
        },
      ];
      let result;
      if (message.name === "contextory_worktree_get")
        result = {
          available: true,
          worktrees: [
            wt,
            {
              ...wt,
              id: "wt-task",
              root: "C:/Projects/Task",
              branch: undefined,
              detached: true,
              primary: false,
              protected: false,
              records: [
                {
                  id: "SPEC-done",
                  kind: "spec",
                  state: "completed",
                  title: "Finished task",
                },
              ],
              sessions: [
                {
                  id: "SES-fixture",
                  revision: 1,
                  provider: "codex",
                  nativeSessionId: "exact-chat",
                  state: "active",
                },
              ],
              retirementBlockers: ["An associated native session is active."],
            },
          ],
        };
      if (message.name === "contextory_cleanup_plan")
        result = {
          id: "clean-fixture",
          revision: 1,
          root: dashboard.root,
          nodes,
          expiresAt: Date.now() + 60000,
          results: [],
          volume: { availableBytes: 1024 },
        };
      if (message.name === "contextory_cleanup_change")
        result = {
          id: "clean-fixture",
          revision: 3,
          root: dashboard.root,
          nodes,
          results: message.arguments.selected.map((id) => ({
            id,
            path: nodes.find((n) => n.id === id).path,
            state: "removed",
            bytes: nodes.find((n) => n.id === id).bytes,
          })),
          audit: {
            removedLogicalBytes: 8,
            remaining: [{ path: ".artifacts/runs", exists: false }],
            worktrees: { worktrees: [wt] },
          },
        };
      if (message.name === "contextory_worktree_change")
        result = {
          id: message.arguments.sessionId ?? message.arguments.recordId,
        };
      if (message.name === "contextory_release_integrations_get")
        result = {
          head: "a".repeat(40),
          fingerprint: "b".repeat(64),
          worktrees: [
            {
              ...wt,
              id: "wt-done",
              primary: false,
              eligible: true,
              branch: "finished-feature",
              integrationBlockers: [],
            },
          ],
        };
      if (message.name === "contextory_release_integrations_change")
        result = { integrated: message.arguments.worktreeIds };
      if (message.name === "lattix_projects_list")
        result = {
          projects: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              metadata: { title: "Taskwright", description: "Shared library" },
              targets: [{ kind: "folder", label: dashboard.root }],
            },
          ],
          total: 1,
          offset: 0,
        };
      if (message.name === "lattix_dependencies_list") result = [];
      if (message.name === "lattix_dependency_graph_get")
        result = {
          nodes: [
            { id: "11111111-1111-4111-8111-111111111111", title: "Taskwright" },
            { id: "app", title: "Consumer app" },
            { id: "shell", title: "Shell" },
          ],
          edges: [
            {
              consumerId: "app",
              providerId: "11111111-1111-4111-8111-111111111111",
              evidence: [
                {
                  kind: "declared",
                  path: "package.json",
                  detail: "taskwright: ^1",
                },
              ],
            },
            {
              consumerId: "shell",
              providerId: "app",
              evidence: [
                {
                  kind: "recorded",
                  path: "C:/Projects/Shell",
                  detail: "Existing install",
                },
              ],
            },
          ],
          gaps: [],
          observedAt: time,
        };
      if (result !== undefined) {
        queueMicrotask(() =>
          send({ type: "toolResult", requestId: message.requestId, result }),
        );
        return;
      }
    }
    queueMicrotask(() => {
      if (
        message.type === "tool" &&
        message.name === "contextory_version_get"
      ) {
        const paged = (items) => ({
          items,
          total: items.length,
          nextOffset: null,
        });
        const releases = [
          ...(releasePrepared ? [releaseFixture] : []),
          previousRelease,
          olderRelease,
        ];
        const release = releases.find(
          (record) => record.id === message.arguments.releaseId,
        );
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: release
            ? {
                release,
                commits: paged(release.data.commits),
                semantic: paged(release.data.semantic),
                notes:
                  release === previousRelease
                    ? {
                        path: "docs/releases/v0.14.0.md",
                        markdown:
                          '<!-- Generated release notes -->\n\n<a id="changes"></a>\n\n## What’s changed\n\n- **Workspace navigation** is more reliable.\n- [Read the full guide](https://example.com/guide)\n- [Local reference](../USER-GUIDE.md)\n\n<script>unsafe</script>',
                        truncated: false,
                      }
                    : undefined,
              }
            : {
                available: true,
                currentVersion:
                  releaseFixture.state === "prepared" ? "1.0.0" : "1.1.0",
                branch: "main",
                head: "abc123",
                dirty: false,
                recommendedBump: "minor",
                unreleasedCount: 1,
                gaps: [],
                unreleased: paged(releaseFixture.data.commits),
                releases: paged(
                  releases.map((record) => ({
                    ...record,
                    ...record.data,
                    commitCount: record.data.commits.length,
                    semanticCount: record.data.semantic.length,
                    files: record.data.files.map(({ path }) => path),
                  })),
                ),
              },
        });
      }
      if (
        message.type === "tool" &&
        message.name === "contextory_release_prepare"
      ) {
        releasePrepared = true;
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: releaseFixture,
        });
      }
      if (
        message.type === "tool" &&
        message.name === "contextory_release_change"
      ) {
        releaseFixture.state = {
          apply: "tagged",
          publish: "published",
          cancel: "cancelled",
          recover: "tagged",
        }[message.arguments.action];
        releaseFixture.revision += 2;
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: releaseFixture,
        });
      }
      if (
        message.type === "tool" &&
        message.name === "contextory_entity_get" &&
        message.arguments.id === releaseFixture.id
      ) {
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: releaseFixture,
        });
      }
      if (
        message.type === "tool" &&
        message.name === "contextory_catalog_get"
      ) {
        const records = [catalogApproved, catalogBaseline].filter(
          (r) =>
            (!message.arguments.pendingOnly || r.state === "observed") &&
            (!message.arguments.category ||
              r.data.content.category === message.arguments.category) &&
            (!message.arguments.query ||
              JSON.stringify(r.data.content)
                .toLowerCase()
                .includes(message.arguments.query.toLowerCase())),
        );
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: {
            entries: 2,
            approved: [catalogBaseline, catalogApproved].filter(
              (r) => r.state === "approved",
            ).length,
            observed: catalogBaseline.state === "observed" ? 1 : 0,
            retired: 0,
            pendingChanges: ["pending", "changes_requested"].includes(
              catalogProposal.state,
            )
              ? 1
              : 0,
            records: message.arguments.offset
              ? []
              : records.map((r) => ({
                  ...r,
                  freshness: {
                    state:
                      r.id === catalogBaseline.id && catalogBaselineStale
                        ? "stale"
                        : "current",
                    changed:
                      r.id === catalogBaseline.id && catalogBaselineStale
                        ? ["src/payments.ts"]
                        : [],
                  },
                })),
            proposals:
              ["pending", "changes_requested"].includes(
                catalogProposal.state,
              ) && !message.arguments.offset
                ? [
                    {
                      ...catalogProposal,
                      freshness: { state: "current", changed: [] },
                    },
                  ]
                : [],
            nextOffset: null,
            proposalsNextOffset: null,
            total: records.length,
            inventory: {
              total: 2,
              described: 0,
              files: message.arguments.offset
                ? []
                : [{ path: "src/payments.ts", described: false }],
              nextOffset: null,
            },
          },
        });
      }
      if (
        message.type === "tool" &&
        message.name === "contextory_catalog_review"
      ) {
        if (failCatalogReview && message.arguments.id === catalogBaseline.id) {
          failCatalogReview = false;
          catalogBaselineStale = false;
          catalogBaseline.revision++;
          send({
            type: "toolError",
            requestId: message.requestId,
            code: "STALE_CATALOG",
            text: "Sources changed during review and were refreshed automatically. Check the latest item and try again.",
          });
          return;
        }
        if (message.arguments.action === "refresh") {
          catalogBaselineStale = false;
          catalogBaseline.revision++;
          send({
            type: "toolResult",
            requestId: message.requestId,
            result: catalogBaseline,
          });
          return;
        }
        if (message.arguments.id === catalogBaseline.id) {
          catalogBaseline.state =
            message.arguments.action === "approve" ? "approved" : "retired";
          catalogBaseline.revision++;
        } else {
          catalogProposal.state =
            message.arguments.action === "feedback"
              ? "changes_requested"
              : message.arguments.action === "approve"
                ? "approved"
                : "rejected";
          catalogProposal.revision++;
          if (message.arguments.action === "feedback")
            catalogProposal.data.feedback = {
              reason: message.arguments.reason,
            };
          if (catalogProposal.state === "approved") {
            catalogApproved.data.content = catalogProposal.data.content;
            catalogApproved.revision++;
          }
        }
        const resultMessage = {
          type: "toolResult",
          requestId: message.requestId,
          result: { reviewed: true },
        };
        dashboard.catalog = {
          entries: 2,
          approved: [catalogBaseline, catalogApproved].filter(
            (r) => r.state === "approved",
          ).length,
          observed: catalogBaseline.state === "observed" ? 1 : 0,
          retired: catalogBaseline.state === "retired" ? 1 : 0,
          pendingChanges: ["pending", "changes_requested"].includes(
            catalogProposal.state,
          )
            ? 1
            : 0,
        };
        const reviewed = () => {
          send(resultMessage);
          send({ type: "restore", dashboard, automation });
        };
        if (catalogScenario === "slow") setTimeout(reviewed, 500);
        else reviewed();
      }
      if (message.type === "ready" || message.type === "refresh")
        send({ type: "restore", dashboard, automation });
      if (message.type === "ready") preview.ready(message.surface, window);
      if (message.type === "approvalPolicy") {
        dashboard.approvalPolicy = {
          enabled: message.enabled,
          revision: dashboard.approvalPolicy.revision + 1,
        };
        send({ type: "restore", dashboard, automation });
      }
      if (message.type === "autoConnect") {
        automation.enabled = message.enabled;
        send({ type: "automation", automation });
      }
      if (message.type === "ready" && message.surface === "flow")
        send({ type: "flow", graph });
      if (message.type === "ready" && message.surface === "relationships")
        send({ type: "relationships", graph: relationshipGraph });
      if (message.type === "relationships") {
        if (document.body.dataset.surface === "relationships")
          send({ type: "relationships", graph: relationshipGraph });
        else window.open("/relationships.html", "_blank");
      }
      if (message.type === "openRecord")
        preview.sidebar.postMessage(
          { type: "selectRecord", id: message.id },
          location.origin,
        );
      if (message.type === "trace" || message.type === "expand")
        send({ type: "flow", graph });
      if (message.type === "openTool") preview.openTool(message);
      if (message.type === "intakeAction" && message.action === "queue") {
        send({
          type: "agentIntakeAccepted",
          projectId: message.projectId,
          operationId: message.operationId,
        });
        if (message.projectId === dashboard.projectId) {
          const ready = entity(
            "INT-ready",
            "intake",
            "Drafted request",
            {
              original: message.prompt,
              draft: {
                description: "Add a keyword filter to requests.",
                criteria: ["Matching requests remain visible."],
              },
            },
            undefined,
            "ready",
          );
          send({
            type: "restore",
            dashboard: { ...dashboard, intake: [ready] },
          });
        }
      }
      if (message.type === "openApprovals")
        preview.sidebar.postMessage(
          { type: "navigate", screen: "approvals" },
          location.origin,
        );
      if (message.type === "referenceAdd") {
        dashboard.references = [referenceCodebase];
        send({
          type: "referenceAdded",
          codebaseId: referenceCodebase.id,
          references: dashboard.references,
        });
      }
      if (
        message.type === "tool" &&
        message.name === "contextory_codebase_change"
      ) {
        dashboard.references = [];
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: { removed: message.arguments.codebaseId },
        });
        send({ type: "restore", dashboard, automation });
      }
      if (
        message.type === "tool" &&
        message.name === "contextory_code_architecture_get"
      )
        send({
          type: "toolResult",
          requestId: message.requestId,
          result:
            message.arguments.codebaseId === referenceCodebase.id
              ? {
                  ...architecture,
                  codebase: referenceCodebase,
                  subsystems: [
                    {
                      name: "src/legacy",
                      files: 4,
                      symbols: 16,
                      paths: ["src/payments.ts"],
                    },
                  ],
                }
              : architecture,
        });
      if (
        message.type === "tool" &&
        message.name === "contextory_code_context_get"
      ) {
        if (message.arguments.query === "fail") {
          send({
            type: "notice",
            text: "Source index unavailable; retry the query.",
          });
          return;
        }
        const empty = message.arguments.query === "missing";
        const symbols = [
          {
            id: "code:charge",
            kind: "function",
            name: "charge",
            path: "src/payments.ts",
            line: 14,
            signature: "export function charge(order: Order)",
            reason: "query",
            origin: "native",
            language: "typescript",
          },
          {
            id: "code:checkout",
            kind: "function",
            name: "checkout",
            path: "src/service.ts",
            line: 4,
            signature: "export function checkout()",
            reason: "calls",
            origin: "native",
            language: "typescript",
          },
          {
            id: "code:save",
            kind: "function",
            name: "saveOrder",
            path: "src/payments.ts",
            line: 24,
            signature: "function saveOrder()",
            reason: "calls",
            origin: "native",
            language: "typescript",
          },
        ];
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: {
            ...(message.arguments.codebaseId === referenceCodebase.id
              ? { codebase: referenceCodebase }
              : {}),
            snapshotId: "fixture",
            symbols: empty ? [] : symbols,
            records:
              empty || message.arguments.codebaseId === referenceCodebase.id
                ? []
                : [
                    {
                      id: "DEC-demo",
                      title: "Preserve payment identity",
                      description: "Retries use one idempotency key.",
                      reason: "references_source",
                    },
                  ],
            relationships: empty
              ? []
              : [
                  {
                    source: "code:checkout",
                    target: "code:charge",
                    kind: "calls",
                    category: "resolved",
                    extractor: "fixture",
                    path: "src/service.ts",
                    line: 4,
                  },
                  {
                    source: "code:charge",
                    target: "code:save",
                    kind: "calls",
                    category: "resolved",
                    extractor: "fixture",
                    path: "src/payments.ts",
                    line: 16,
                  },
                  {
                    source: "code:checkout",
                    target: "code:save",
                    kind: "imports",
                    category: "resolved",
                    extractor: "fixture",
                    path: "src/service.ts",
                    line: 0,
                  },
                ],
            truncated: false,
          },
        });
      }
      if (message.type === "tool" && message.name === "contextory_search")
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: {
            hits: [
              {
                id: "DEC-demo",
                title: "Preserve payment identity",
                excerpt: "Retries use one idempotency key.",
                revision: "1",
                via: ["lexical"],
                source: { path: "src/payments.ts", line: 14 },
              },
            ],
          },
        });
      if (message.type === "tool" && message.name === "contextory_usage_get")
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: {
            origin: "native-hook",
            availability: "partial",
            attempts: 3,
            measuredAttempts: 2,
            groups: [
              {
                provider: "codex",
                model: "fixture-model",
                attempts: 3,
                measuredAttempts: 2,
                tokens: {
                  inputTokens: 1000,
                  outputTokens: 200,
                  cachedInputTokens: 600,
                  reasoningTokens: null,
                  totalTokens: 1200,
                },
              },
            ],
            records: [],
            totalRecords: 3,
            nextOffset: null,
            note: "Observed native metadata only; missing counts are unavailable, not zero. No transcripts are read.",
          },
        });
      if (
        message.type === "tool" &&
        message.name === "contextory_history_get"
      ) {
        const events = historyEvents.filter(
          (e) =>
            (!message.arguments.before ||
              e.sequence < message.arguments.before) &&
            (!message.arguments.entityId ||
              e.context.some((c) => c.id === message.arguments.entityId)),
        );
        const page = events.slice(0, message.arguments.limit);
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: {
            events: page,
            nextBefore:
              events.length > page.length ? page.at(-1).sequence : null,
          },
        });
      }
      if (
        message.type === "tool" &&
        message.name === "contextory_request_change"
      ) {
        dashboard.entities.push(
          entity("REQ-created", "request", message.arguments.title, {
            description: message.arguments.description,
          }),
        );
        send({
          type: "toolResult",
          requestId: message.requestId,
          result: { id: "REQ-created" },
        });
        send({ type: "restore", dashboard });
      }
      if (message.type === "connect") {
        dashboard.connections.find(
          (c) => c.provider === message.provider,
        ).configured = true;
        send({ type: "restore", dashboard });
      }
    });
  },
});
