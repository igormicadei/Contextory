# Work console and connection recovery

The work console has **Work**, **Requests** and **Approvals** destinations. Work summarizes completed, active and remaining planned steps across open requests, concise current work and actionable blockers. Queue a new request and follow its draft in Work; open details when you need the full plan or evidence. Open a request to see one plan at a time. Its brief and export/history actions expand on demand. Choose a specification and use **Specification details** for its plan, issues, decisions, evidence, outcome, usage or history.

Use **Tools** to open **Documentation**, **Knowledge**, **Versions & Releases**, **History**, **Code map**, **Architecture**, or **Help** in its own VS Code editor tab. Choosing a tool again reveals its existing tab. Open several tools together, move them between editor groups, or close them like other tabs. Project tools follow the selected workspace project and adapt when their editor group narrows.

In **Versions & Releases**, select a version to see its tagged notes, Git commits, and matching files from `artifacts/` and `dist/`. Contextory reads `docs/releases/<tag>.md` or the matching section of the configured changelog from the recorded tag commit. If neither is present, the commit list still shows the changes. Click a local file to open it. Right-click or use its action button to open it beside the tab, pick an editor, reveal it in File Explorer, open the containing directory in Windows Terminal, or copy the file or its path. Release plans and unreleased commits are available in the same tab.

In **Help**, expand a topic to find its guides, or search **Skills, agents and commands** by name or description. The bundled guides and reference are available independently of the project connection.

Continue coding conversations in your native Codex, Claude Code or IBM Bob client. Use **+ New request** in Work or Requests to queue the original text for a separate draft; inspect **Queued for planning** and copy the pickup prompt when ready. **Prepare release with agent** creates a prompt for the native conversation. See [Start an agent conversation](USER-GUIDE.md#start-an-agent-conversation).

The same view stacks in a narrow sidebar and splits work and details in a wide, shallow panel. Moving the view keeps the project, specification, drafts, expanded details and scroll positions. Native editor themes and keyboard controls remain active.

## Visual system

The shared tokens and the separation between Lattix visual references and Contextory workflows are described in [Lattix UI integration](lattix.md).

Work, Requests and Approvals share the Lattix UI visual language. Colors come from the active VS Code theme: the sidebar uses sidebar tokens, the horizontal panel uses panel tokens, and editor-tab tools use editor tokens. Text, borders, inputs, buttons and status colors use their corresponding VS Code tokens. Cards and controls use subtle foreground tints so they remain distinct across themes.

The console uses the system UI font with the editor font for project identifiers, 20px page titles, 16px section headings and 11px uppercase labels. It uses 6px, 8px, 10px and 14px corner radii with a 4px-to-20px spacing scale. Work presents a planned-step summary, compact current task and blockers, with an expandable request list; Requests keeps search, the selected request and progressive specification details together; Approvals keeps review decisions and optional baseline browsing in separate cards. Primary actions stay prominent while secondary actions use quiet controls. List actions remain easy to find by pointer and keyboard.

Project selection and identity badges use the same tokens and compact control shapes. Selecting a project still scopes its records and source, distinguishes duplicate project names, and ignores delayed responses from another project. The Lattix Projects manager and editable project-details screen are visual references; Contextory continues to use its existing workspace project selector and request/review workflows.

## Understand progress

Work counts completed, active and remaining planned specifications across open requests. Canceled steps are separate, completed-with-waivers stays explicit, and requests without planned steps are labeled. A completed step is not the same as a closed request: the dashboard keeps closure pending until the ledger records completion. Active and blocked requests appear first; expand the list for other work.

Expand **Milestones** below the overall bar for compact progress cards covering every open milestone, including upcoming milestones beyond the five visible request summaries. Each card names its request and shows completed, active and remaining steps. Milestones without specifications are visible as needing a plan and have no percentage; completed milestones remain visible with their completed status for 10 minutes, then hide automatically even when the dashboard is idle or their request closes. Older completed and canceled milestones stay in request history. The recorded completion time remains fixed through Git synchronization. A full bar can still say **milestone closure pending**. Select a milestone title to inspect its plan. Expansion survives refreshes and navigation within the project and resets when switching projects.

Criterion verification remains separate from implementation progress. A long implementation can have no passing check evidence yet. Use **Open work details** for independent/reported evidence, waivers, running checks, blockers and source freshness. Counts are recorded steps, not an estimate of hours, effort or finish date. Split large deliverables into meaningful independently verifiable steps for useful progress.

![Daily work sample](../.documentation/assets/work-overview.png)

## Keep the two sidebar views together

Run **Contextory: Restore Shared Sidebar** from the Command Palette or either view title, or use **Keep Projects and Work together** in Work. It moves only Projects and Current work to the shared Contextory container and expands both. The command preserves other layouts and the running service. When separated, the Projects activity entry uses the **Lattix** contextual name and icon; its extension owner remains Contextory.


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
