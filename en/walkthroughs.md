# Interface walkthroughs

## Work and Requests

1. Open Contextory and select the owning Project. Work shows the current specification, recorded criterion evidence, running checks, blockers and latest meaningful work. An empty project offers a new request.
2. Choose Requests and + New request. Enter the request in What should change?, choose affected projects when needed, and select Queue request. Contextory drafts the title, description and checks separately. Open a tracked request to inspect its plan.
3. Expand a milestone, select its spec and open Specification details for the plan, issues, decisions, evidence, outcome, usage or history. The evidence counts describe recorded verification; they do not estimate time remaining.
4. Use Tools to open Documentation, Knowledge, Versions, Releases, History, Code map and Architecture in their own editor tabs. Selecting a tool again reveals its existing tab. Use editor groups to arrange the tabs.
5. Open Tools > Versions & Releases to browse the current project’s releases. Select a version to inspect its local packages or download a verified package from GitHub.

![Request list beside the selected specification.](../assets/panel-requests.png)

Requests in a horizontal editor Panel.

While a project switches, the UI shows Switching project and ignores replies from the previous project. Switching projects clears unfinished form drafts. During an operation, a progress indicator and status notice report activity or failure.

## Inspect architecture and source flow

1. Open Tools > Architecture or run Contextory: Explore Architecture. Select a subsystem, file and symbol in the coordinated map, tree and inspector.
2. Use Explore connections and the relationship/direction filters. Matrix rows depend on columns; a reciprocal marker identifies direct dependencies in both directions.
3. For detailed flow, place the editor cursor in a source function and run Contextory: Trace Flow from Here, or use Code map. Select a step to inspect calls, branches and source.
4. Use zoom, Fit, background drag and source buttons. If no indexed connections appear, choose another scope or Refresh code index and review coverage notices.

![Subsystem map, repository explorer and source inspector.](../assets/architecture-explorer.png)

Architecture explorer captured from Contextory.

![Flow steps, directed diagram and source inspector.](../assets/code-map-explorer.png)

Bounded source-flow explorer in Contextory.

## Use Approvals, Knowledge and Versions

1. Open the Approvals tab or the review alert to review pending items. The tab shows a pending count and contains no already-reviewed definitions. Use Tools > Knowledge for definition search and source coverage.
2. Read the agent’s plain-language explanation. Approve or Reject needs no comment; write instructions only when requesting changes. Source snapshots update automatically, and replies return to the linked conversation through trusted hooks. Use Reopen conversation when the native session has stopped.
3. Open Tools > Versions to inspect the current version, commits and release plans. Review version, files and changelog before applying; Publish is a separately authorized release action.

![Project versions and release details in the editor Panel.](../assets/panel-versions.png)

Versions captured from the application.

[Understand definition review and source freshness](knowledge.md)

[Understand release planning and publication](releases.md)

1. In compatible Claude Code sessions, the proposal owner receives the approval question in chat with Other available for free-text feedback. Feedback sends the owner into revision work on the same proposal and requires a fresh approval question. Other providers and uncertain sessions use the Approvals tab.
2. The project-scoped agent auto-approval switch is off by default and controlled by the human UI. Contextory records delegated decisions with separate agent/policy provenance. It never skips the revision loop or the fresh human approval required after free-text feedback.

## History, layout and keyboard use

1. Open Tools > History, or the selected request/specification history. Filter its scope and use Load older activity to page earlier events.
2. To use the horizontal layout, move Workspace Tasks to the editor Panel and resize it. Wide, short views place the request list beside the specification inspector.
3. Use Tab to reach controls, Enter or Space to activate map nodes, arrow keys on focused canvases and Ctrl+wheel to zoom. The interface follows the current editor theme and high-contrast colors.

![History filters and chronological audit events.](../assets/panel-history.png)

Project history in the editor Panel.

Resizing or docking preserves selection, drafts, expanded details and scroll within the same project. Narrow sidebars stack work and details; wide, shallow panels split them. Loading, errors and retained last-received data stay explicit. Screenshots show the production webview with isolated example records, not an authenticated native-agent chat.

## Sources

- src/webview/main.ts
- src/webview/architecture.ts
- src/webview/flow.ts
- src/webview/catalog.ts
- src/webview/versions.ts
- tests/ui/sidebar.spec.ts
- tests/ui/catalog.spec.ts
- src/extension.ts
- src/service/reconnect.ts
- src/service/rpc.ts
- src/webview/progress.ts
- tests/ui/console.spec.ts
- tests/integration/recipe-configuration.test.ts
- scripts/verify-background-startup.mjs
- src/knowledge/catalog.ts
- tests/integration/catalog.test.ts
- src/hooks/approval.ts
- src/hooks/launcher.ts
- src/hooks/observation.ts
- src/core/conversations.ts
- src/service/application.ts
- src/service/server.ts
- src/providers/clients.ts
- tests/integration/approval-conversations.test.ts
- tests/integration/approval-policy.test.ts
- tests/integration/registration.test.ts
- src/webview/releases.ts
- src/releases/files.ts
- tests/ui/tools.spec.ts

