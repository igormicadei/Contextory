# Work console and connection recovery

The work console has **Work**, **Requests** and **Approvals** destinations. Work starts with the current specification and a compact request queue. Open a request to see one plan at a time. Its brief and export/history actions expand on demand. Choose a specification and use **Specification details** for its plan, issues, decisions, evidence, outcome, usage or history.

Use **Tools** to open **Documentation**, **Knowledge**, **Versions & Releases**, **Agents**, **History**, **Code map**, **Architecture**, or **Help** in its own VS Code editor tab. Choosing a tool again reveals its existing tab. Open several tools together, move them between editor groups, or close them like other tabs. Project tools follow the selected workspace project and adapt when their editor group narrows.

In **Versions & Releases**, select a version to see its tagged notes, Git commits, and matching files from `artifacts/` and `dist/`. Contextory reads `docs/releases/<tag>.md` or the matching section of the configured changelog from the recorded tag commit. If neither is present, the commit list still shows the changes. Click a local file to open it. Right-click or use its action button to open it beside the tab, pick an editor, reveal it in File Explorer, open the containing directory in Windows Terminal, or copy the file or its path. Release plans and unreleased commits are available in the same tab.

In **Help**, expand a topic to find its guides, or search **Skills, agents and commands** by name or description. The bundled guides and reference are available independently of the project connection.

In **Agents**, select Codex, Claude Code or IBM Bob and send a prompt from the selected project. Continue in the same conversation, stop it, or start a new one. Review permission requests in the tab. **Prepare release with agent** in **Versions & Releases** opens an editable prompt for reviewing unreleased changes and drafting notes. For runtime and sign-in requirements, see [Start an agent conversation](USER-GUIDE.md#start-an-agent-conversation).

The same view stacks in a narrow sidebar and splits work and details in a wide, shallow panel. Moving the view keeps the project, specification, drafts, expanded details and scroll positions. Native editor themes and keyboard controls remain active.

## Visual system

The shared tokens and the separation between Lattix visual references and Contextory workflows are described in [Lattix UI integration](lattix.md).

Work, Requests and Approvals share the Lattix UI visual language. Colors come from the active VS Code theme: the sidebar uses sidebar tokens, the horizontal panel uses panel tokens, and editor-tab tools use editor tokens. Text, borders, inputs, buttons and status colors use their corresponding VS Code tokens. Cards and controls use subtle foreground tints so they remain distinct across themes.

The console uses the system UI font with the editor font for project identifiers, 20px page titles, 16px section headings and 11px uppercase labels. It uses 6px, 8px, 10px and 14px corner radii with a 4px-to-20px spacing scale. Work presents the current specification as a focus card with compact request rows; Requests keeps search, the selected request and progressive specification details together; Approvals keeps review decisions and optional baseline browsing in separate cards. Primary actions stay prominent while secondary actions use quiet controls. List actions remain easy to find by pointer and keyboard.

Project selection and identity badges use the same tokens and compact control shapes. Selecting a project still scopes its records and source, distinguishes duplicate project names, and ignores delayed responses from another project. The Lattix Projects manager and editable project-details screen are visual references; Contextory continues to use its existing workspace project selector and request/review workflows.

## Understand progress

The current-work card and specification plan show criteria with recorded passing independent checks, reported evidence, missing evidence, running checks, blockers and the latest meaningful work record. When available, the attempt start time comes from the actual lease-claim audit event.

These are recorded facts, not a percentage of implementation time or a finish estimate. A long implementation can have no check evidence yet. Agents should retain meaningful findings and decisions as work advances and split large deliverables into independently verifiable specifications. Evidence is matched to the current contract and attempt; its source freshness is rechecked at completion. Only a completed specification is complete.

## Review knowledge

The **Approvals** count and persistent review alert include pending change proposals. Observed definitions have optional baseline review and do not block work or trigger mandatory alerts. Agents can auto-approve compatible maintenance and implementation conflicts with an explicit rationale; conflicts involving process rules or results, changed behavioral contracts and retirements require human review before implementation. Native tool/Stop hooks enforce waiting. Stale proposals can be refreshed after inspecting linked files; human approval remains a separate action. Errors preserve the review reason. See [project knowledge](PROJECT-KNOWLEDGE.md) for audit history and regression investigation.

**Tools > Knowledge** browses definitions, source/test references, history and file coverage. Its search filters and page are independent of Approvals, and it has no approval forms. Moving between the two views preserves review drafts. Reviewed items leave the approval queue; an empty queue shows that no approvals are pending.

**Tools > Documentation** searches authored project explanations in English or Portuguese, with source freshness and related records. Architecture's **Explain this area** scopes it to the current source area; a request's **Related documentation** includes links on its descendants. The bundled documentation/Carbon runtime runs on demand through the existing Contextory connection. Reading needs no Python; generation requires Python 3.11+. See [Project documentation](PROJECT-DOCUMENTATION.md) for authoring, maintenance and explicit publication.

The editor also shows a view badge and offers **Review now** when the pending set changes. Notifications are deduplicated per project and exact record revisions, including across extension restarts. Dismissing a notification leaves the review alert available. Agents cannot approve their own definitions.

## Recover connections

Service startup and native bridge preparation run during extension activation, independently of whether the Contextory sidebar is visible. Explorer or another sidebar can stay open. Trust, workspace changes, installed-agent discovery and repaired startup configuration share the same automatic retry path. Explicitly paused agent setup remains paused. The editor smoke test waits for real automatic activation; it never calls `extension.activate()` to manufacture startup.

The editor probes its service every 20 seconds, with a five-second heartbeat timeout. Lost event streams, including a cleanly closed stream, cause the client to close and reconnect automatically. Connection establishment retries after 1, 2, 4, 8, 16 and then at most 30 seconds between attempts. Retries stop after a successful refresh or extension disposal. Closing every project stops scheduled retries.

During an outage, the view identifies the retained dashboard as the last received data and offers **Retry now**. Recovery does not replay failed user/tool mutations. If a mutation lost its response, recover it using its exact original operation ID and input. The native MCP bridge already re-reads the current descriptor and retries read-only discovery; a foreground readiness attempt has a 15-second budget while background discovery can continue for five minutes. A later request can start another window.

A request timeout is reported as `REQUEST_TIMEOUT`, separately from an unreachable service. Ordinary tool RPC calls use a 120-second budget, matching the native bridge; release operations retain their separate five-minute budget. A source query that exceeds its budget does not itself establish that the service is down. An independent regression reproduced a cold source query exceeding the previous 30-second default under concurrent load.

`contextory.checks` supports up to 256 recipes. Each recipe needs a unique ID, non-empty name and executable, and an array of string arguments; optional `timeoutMs` ranges from 1,000 to 1,800,000 milliseconds. Invalid changes preserve the connection and last valid recipe list. Use **Auto-fix safe issues** in the sidebar or run **Contextory: Auto-fix Check Settings**. The routine repairs only unambiguous metadata and structure; it leaves missing executables and other ambiguous command values for manual review, and does not execute checks.

Local logs behind this change included the 33-versus-30 recipe error and Windows `EPERM` while replacing private service descriptors. Descriptor replacement already retries transient Windows locks without deleting the previous file; automatic recovery now also covers a failed startup.

## Codex hooks and reloads

Contextory writes repaired hook files immediately. A native hook observation appears only after Codex loads the relevant trusted configuration and emits a supported lifecycle event. MCP and hook observations in **Tools** are separate from the editor's live service health; a historical observation is not a live probe of the native agent.

**Rebuild hooks** repairs only managed project hooks and their launcher. A changed repair now feeds the existing `contextory.restartAfterSetup` policy: prompt, automatic, or never. **Restart agent extensions** uses VS Code's Extension Host restart and interrupts active extension tasks. Unchanged repairs do not trigger another restart offer. Repeated rebuilding cannot approve hooks.

The installed Codex extension inspected on November 23, 2026 (`openai.chatgpt-26.51117.41037-win32-x64`) exposes no public hook-refresh or restart command. Contextory cannot force native trust or promise a running session immediately reloads its hook configuration. Review `/hooks` in the affected session, use the same workspace path casing, and resume the chat after restarting extensions when required. No private Codex commands or approval records are modified.

References: [OpenAI Hooks](https://learn.chatgpt.com/docs/hooks), [OpenAI developer commands](https://learn.chatgpt.com/docs/developer-commands), and the installed extension's contributed command manifest.

## Validation scope

Backend and browser regressions cover recipe limits, retry timing/disposal, evidence classification, persistent review alerts, stale-data recovery, project isolation and layout/theme/keyboard behavior. The isolated editor smoke test configures 33 checks, rejects duplicate IDs without disconnecting, stops its own disposable service process, waits for automatic descriptor rotation without a manual refresh, and verifies the original request survived. Native Codex trust interaction and notification dismissal remain human UI checks.
