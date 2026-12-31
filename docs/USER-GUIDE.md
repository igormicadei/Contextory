<a id="reference-repositories-since-040"></a>
<a id="requirements"></a>
<a id="install-the-vsix"></a>
<a id="connect-a-native-agent"></a>
<a id="a-normal-day-of-work"></a>
<a id="use-the-sidebar-and-workbench"></a>
<a id="overview"></a>
<a id="requests"></a>
<a id="history"></a>
<a id="architecture"></a>
<a id="code-map"></a>
<a id="theme-behavior"></a>
<a id="search-and-shared-project-memory"></a>
<a id="export-request-reports"></a>
<a id="configuration-and-storage"></a>
<a id="upgrade-disconnect-and-uninstall"></a>
<a id="troubleshooting"></a>

<!-- Generated from .documentation/project.json; edit the bilingual corpus. -->

# Daily user guide

<a id="multiple-projects-in-one-workspace"></a>

## Multiple projects in one workspace

Open up to 16 trusted local, non-nested folders. The Project selector scopes Requests, Approvals, Knowledge, History, Versions and Architecture. Records, checks, evidence, source graphs, reference repositories and releases belong to each project independently. Removing a folder detaches it while retaining its storage.

To move an existing project, open it once at its original path after updating Contextory. Close the workspace, move the entire folder including .contextory-local/editor-project, and reopen it in the same VS Code profile. The project keeps its history and knowledge, and managed hooks use the current location. Use Contextory: Rebuild Agent Hooks to repair a provider's hook configuration. The native client may ask you to review trust for the new path.

After a verified move, Contextory can carry the user's existing Codex folder trust to the new path before restarting the Extension Host. Codex retains any explicit trust already set for the destination and reviews individual hooks separately. To recover an existing chat, let its active turn finish and choose Tools > Reconnect moved Codex chat. Select the saved chat from the old path, restart the Extension Host when prompted, and reopen the same chat from Codex history.

1. In New request, select every affected project. Each selected project receives its own linked local request.
2. Inspect Across projects for branch status. Each branch needs its own milestones, specs, lease, checks and completed outcome.
3. If creation partially succeeds, use Retry missing branches on the original owner. Retain the original operation ID and inputs in agent automation. Missing or offline branches keep the group incomplete.

![Request list beside the selected specification.](../.documentation/assets/panel-requests.png)

Requests in a horizontal editor Panel.

<a id="daily-work"></a>

## See what is done and what remains

Start in Work for daily use. The summary totals the planned steps across open requests and separates Done, In progress and Left. Completed requests remain available through the history/details link. New requests without specifications are identified as still needing a plan. Canceled steps are shown separately, and completed steps with waivers keep that distinction. Counts describe tracked steps, not hours, effort or an estimated finish date.

Expand Milestones below the overall bar to see a compact progress card for every open milestone, including upcoming work beyond the five visible request summaries. Cards name their request and show completed, active and remaining planned steps. Milestones needing a plan stay visible without a fabricated percentage. Completed milestones remain visible for 10 minutes with a completed label, then hide automatically without a refresh, including after their request closes. Their completion time stays fixed across later Git synchronization. Older completed milestones and canceled work remain in request history. A full bar on an open milestone can still show closure pending. Select a milestone title to inspect its plan. Expansion survives refreshes and navigation within the project and resets when changing projects.

Happening now shows a concise active task; Needs attention links to blocking findings. Each request shows its own completed/active/remaining steps. Active and blocked requests appear first; show all requests or collapse the list without leaving Work. A request whose steps are complete stays marked as waiting for closure until its recorded state is completed. Criterion verification remains a separate measure in the task and detailed request view.

1. Choose + New request in Work to queue your original request text. Follow drafting and native pickup from Queued for planning in the same view.
2. Use the review alert or Approvals for exact decisions. Choose Projects for the mapped collection. Open work details for the plan, issues, checks and history.
3. Use Keep Projects and Work together, or Contextory: Restore Shared Sidebar in the Command Palette or either view title, to bring the two native views into one Contextory tab. Other view placements and the service stay intact.

![Daily Work overview with completed, active and remaining steps](../.documentation/assets/work-overview.png)

Rendered sample: overall step progress, concise active work, actionable blockers and per-request progress remain in the daily Work view.

<a id="prepare-the-connection-at-startup"></a>

## Prepare connections at startup

Service startup and native bridge preparation run when the extension activates, even while Explorer or another sidebar is visible. Trust, folder, installed-agent and repaired runtime changes enter the same recovery path. Auto-connect pauses remain respected.

Auto-connect defaults to on and contextory.startupAgent defaults to auto, preparing all detected supported agents. Use the footer Auto-connect switch to pause automatic setup. Existing connections, sessions and records remain available. A manually disconnected provider stays opted out until reconnected.

Startup choices are auto, last-used, codex, claude, bob and none. Contextory prepares workspace-local configuration; native clients control trust, MCP reload, sign-in and session startup.

![Contextory sidebar with request progress and native agent controls.](../.documentation/assets/companion-sidebar.png)

Contextory sidebar captured from the application; records are examples.

<a id="start-an-agent-conversation"></a>

## Start an agent conversation

Start a conversation in the Codex, Claude Code or IBM Bob chat sidebar for your trusted project. Continue the work, review permissions and reopen conversations in that client.

In Versions & Releases, select Prepare release with agent to copy a review prompt for the selected project. Paste it into the native chat to request a proposed version, release notes and checks.

<a id="queue-a-request"></a>

## Queue a request while an agent works

To submit from a trusted Codex or Claude Code chat, start the message with $add-queue and follow it with the request. The UserPromptSubmit hook saves the request before the model receives it and reports the queue entry ID. The /add-queue alias also works if the client forwards it to the hook.

In Contextory, choose Requests > + New request, write the request in What should change?, choose affected projects where applicable, then select Queue request. When the current agent receives a clearly unrelated new request, it can add that request to the same queue and continue its assignment.

Related follow-ups, corrections, questions and ambiguous messages stay in the current conversation. Start a message with $priority to keep it in the current chat even when it asks for separate work. The normal scope and approval rules still apply.

Contextory saves the original text and drafts a title, description and checks in a separate VS Code language-model call or a temporary read-only Codex session. If you need a specific Codex CLI, set contextory.agentExecutable.codex in user settings. Expand an entry to review the original and draft, retry drafting, or remove it. The original text defines the scope.

Ready requests are taken in submission order. A trusted Codex or Claude Code Stop hook can offer the next ready item to the session that finished its tracked request and reviews. The hook briefly waits when an editor is already drafting. Idle startup requires an integration that opens a visible native chat. For other clients or when no handoff arrives, choose Copy pickup prompt on the first ready row and paste it into an idle native chat.

<a id="optional-lattix-connection"></a>

## Connect to Lattix when available

With Lattix available in the same trusted VS Code extension host, Contextory uses its published MCP configuration. Link the exact project folder in Lattix. Ask the agent to use contextory_lattix_get for catalog metadata and dependency versions observed for that folder. Review version observations against project sources before making changes.

Set contextory.lattixEnabled to false to disable the connection for a project. The tool reports availability and partial results when relevant. Contextory requests and code tools continue to work independently.

[Read the Lattix integration and UI reference](lattix.md)

<a id="lattix-ui-design"></a>

## Use the Lattix UI system in Contextory

Contextory uses the Lattix layout and design system as a visual reference for Work, Requests, Approvals and the editor-tool tabs. It keeps the existing Contextory project selector, request intake, review governance and progress workflows.

Colors resolve through VS Code theme variables: the sidebar uses sidebar tokens, the horizontal panel uses panel tokens and editor tabs use editor tokens. Cards and controls use subtle foreground tints. The system uses 20px page titles, 16px section headings, 6px/8px/10px/14px radii and 4px-to-20px spacing. Status badges use readable text over token tints, with a clear primary action and quiet secondary controls.

<a id="configure-checks"></a>

## Configure checks

Example workspace recipe

```json
{
  "contextory.checks": [{
    "id": "unit", "name": "Unit tests",
    "executable": "node", "args": ["--test"], "timeoutMs": 120000,
    "category": "test"
  }]
}
```

Use executable plus argument arrays for real project checks. The agent invokes a configured recipe, polls its job and maps independently produced evidence to each current criterion. Source, contract or attempt changes can invalidate older evidence.

Recipes default to category other. Set category to test only for tests. In Approvals, a human can enable skipping a selected exact test recipe; the permission is off by default and becomes stale if the recipe definition changes. A skip requires a reason, active spec lease and affected criteria, and is recorded with the actor, time, recipe fingerprint, source snapshot and criterion waivers. Documentation, security, integrity, migration, release and storage checks remain mandatory. Attach current supporting evidence alongside the waiver when useful, but keep the waiver required and do not report that evidence as a pass.

Configure up to 256 recipes. Invalid settings keep the service connection and its last valid recipe list. Choose Auto-fix safe issues in the sidebar alert or run Contextory: Auto-fix Check Settings. The routine can wrap one recipe object in an array, generate missing or duplicate IDs, derive a blank name, add a missing args array and convert an unambiguous timeout value in seconds to timeoutMs. It never invents an executable, changes supplied arguments, deletes recipes or runs checks. Remaining issues stay available through Review settings.

<a id="agent-models-and-usage-024"></a>

## Read model and usage records

The Usage section in Specification details and contextory_usage_get show observed metadata. Codex can report per-request token counts, Claude provides model metadata, and Bob’s documented hooks currently supply neither. Missing counts remain unavailable. Session/lease correlation is exact; unassigned observations remain unassigned.

Counts are not billing or quota estimates. Cached and reasoning tokens are subsets. Contextory does not read or mirror native conversations to calculate usage.

<a id="resume-an-existing-chat"></a>

## Recover a connection or existing chat

1. Keep the project editor open and run Contextory: Check Native Connections. Read current-service MCP and hook observations in Output > Contextory.
2. Ask the existing agent to rediscover its advertised tools and make a read-only workspace/context call. If tools are missing, use Contextory: Restart Agent Extensions and reopen the chat as needed.
3. For missing or stale hooks, use Rebuild hooks in the footer or Contextory: Rebuild Agent Hooks. Select the project/provider, inspect repaired files and review native hook trust.
4. After one unchanged repair, inspect native trust and service logs. Repeating repairs cannot approve hooks. On Codex, /hooks approvals can differ for C: and c: path casing.

The proxy keeps discovery available during delayed startup and retries readiness for up to five minutes, with foreground waits bounded to 15 seconds. It rereads descriptors after restarts and never automatically replays a dispatched mutation. A contract mismatch needs the displayed reload/restart action.

If you choose Later after an agent setup change, the reload notice stays until the Extension Host activates again. Reload the VS Code window or restart the Extension Host; Contextory clears the notice at activation and keeps setup fingerprints so unchanged configuration does not prompt again.

<a id="project-documentation-link"></a>

## Project explanations

Use Tools > Documentation to find explanations linked to current source and tracked work. The bundled documentation/Carbon capability requires no external plugin; generation runs on demand.

[Read the project documentation guide](PROJECT-DOCUMENTATION.md)

<a id="interface-language"></a>

## Follow the VS Code display language

Contextory follows the editor's display language for built-in labels, command titles, settings descriptions, native dialogs and webview controls. English and Brazilian Portuguese are supported. pt/pt-br select pt-BR; other unsupported locales fall back to English. The sidebar, horizontal panel, architecture, source flow and relationships share the same locale, including accessibility labels and dates.

1. Use VS Code's Configure Display Language command and choose English or Brazilian Portuguese. Install the language pack through VS Code if needed, then restart as requested by the editor.
2. Open Contextory. New webview documents take vscode.env.language, and the editor configures that normalized language for every connected project.
3. Ask the agent to read contextory_context_get. uiLanguage and contentLanguageInstruction tell it to write every new UI-facing record in the editor language, even when the conversation uses another language.

Existing requests, definitions, decisions, reports and source identifiers keep their original text. Localization translates source-owned interface messages before dynamic values are inserted; it never rewrites stored prose, code, paths, IDs or tool keys. Raw code/command output and unknown diagnostics retain their original language. Change language in VS Code and reload; Contextory has no competing language preference.

![Portuguese Contextory interface around original English project entries](../.documentation/assets/knowledge-pt-BR.png)

Built-in controls follow Brazilian Portuguese; stored sample definitions remain exactly as authored.

The project's language is set only through authenticated editor configuration and persists in that project's service storage. Standalone/headless projects default to English; attaching to an editor-managed ledger retains its last configured language. Native hooks repeat the content-language instruction after session starts and before tools, including pending-review responses. This is an instruction to the native agent, not a language detector or automatic translation of its output.

<a id="help-and-portable-work"></a>

## Open Contextory Help and use the planning and implementation skills

Open Tools > Help and expand a guide topic. The bundled guides cover getting started, daily work, code and project knowledge, troubleshooting, development, agent skills and releases. Links between guides open the destination topic. Choose Skills, agents and commands to search the separate reference by name or description. Help is available without a project connection.

Ask your agent to use contextory-plan for a substantial request. It traces the current source, reproduces regressions, compares approaches and plans scoped refactoring with behavior-based checks. Ask the implementation agent to use contextory-implement with the same tracked plan. It records the implementation and executes the acceptance and regression checks. The same native session can take both roles.

<a id="collection"></a>

## One collection and project workspace

The Contextory activity view combines the project collection with Current work. Open project details for metadata, locations, documentation, dependencies, artifacts and activity; use the shared navigation for Development, Documentation, Dependencies, Storage, Releases and Worktrees. Existing request, specification, approval and release screens retain their workflows.

Contextory keeps its extension identity. There is one service, native-agent runtime, documentation pipeline and setup. The imported Lattix modules retain their source provenance and compatibility names. The standalone Lattix broker, MCP server and skill installer are not included.

A Project Details editor tab starts with the mapped project name, followed by Project Details. Reopening the same project reveals its existing panel. Saved project-name changes update the native tab title while the form preserves unsaved edits and its reload warning.

<a id="cleanup"></a>

## Classify and select project cleanup

Project Details > Folder storage offers sortable Folder, Size and Share headers for the first-level and nested-folder tables. Activate a header twice to switch ascending/descending order, using a mouse or Enter/Space. Sizes and shares compare bytes rather than formatted text. Analyze cleanup routes to the opened workspace folder even when Windows path casing differs; distinct worktrees remain separate.

In Storage, choose the checkout and optionally a project-relative folder, then Analyze cleanup. A folder tree separates generated, reinstallable, protected and unknown content. Only verified eligible candidate IDs can be selected; parent selections count descendants once. Review selected shows exact removal units before Clean selected. Agents use the same contextory_cleanup_plan and contextory_cleanup_change executor with explicit user authorization, plan revision and operation ID. The older disk-usage/audit commands remain read-only.

contextory.storage.json schemaVersion 1 declares generated entries with path, kind (generated or reinstallable), reason and recreate command. A familiar folder name alone never authorizes removal. Tracked files, pinned evidence, private state, retained releases, nested repositories, junctions, symlinks, changed contents and unknown consumers remain protected. Windows requires a locally usable Sysinternals Handle executable configured in contextory.cleanup.handleExecutable; Unix uses lsof. Contextory never accepts tool licenses, elevates, changes ACLs or stops processes.

Plans expire and revalidate contents, file identities, Git ownership, retention and OS consumers before removal. Per-unit results distinguish removed, partial and blocked states. The final residual/worktree audit reports remaining content and logical removed bytes separately from free-volume change, which may be affected by other activity. Exact retries return retained results and never delete recreated data.

<a id="worktrees"></a>

## Track work and exact chat sessions by checkout

Worktrees are verified through Git common-directory identity, not folder-name similarity. Associate requests, milestones and specifications with verified checkout IDs. A spec lease claimed with worktreeId binds source retrieval, independent checks, evidence, outcomes and commits to that checkout. Worktree source projections remain separate while project workflow history is shared. Moving or unavailable checkouts block mutations; unverified associations never redirect a native chat.

Associate only the exact Contextory session returned by session_attach and retain a hook-supplied nativeSessionId when available. Active sessions cannot be reassigned elsewhere. End checkout use records that the session is finished using that folder after all leases end; it does not stop a conversation or process. Unknown native sessions are not proof of inactivity. Independently opened sibling workspaces with their own existing ledgers are preserved; automatic ledger fusion is not performed.

<a id="integration"></a>

## Integrate finished work before preparing a release

In Releases, Review finished work previews exact worktree heads and blockers. Integrate selected work retains detached source branches and follows normal milestone ? request ? main readiness and verified merges. Active leases/sessions/jobs, unfinished work, dirty files, unrelated histories, moved refs and conflicts block unsafe integration. Preparing a release pauses while eligible finished work awaits integration. Re-run final checks, then prepare the ordinary release plan from the resulting main HEAD. No tag or publication occurs during integration.

Cleanup inspects every linked checkout, including inactive detached tasks. A checkout is retired only after unique commits and every required tracked, untracked and ignored path are integrated, already present or safely retained, and OS consumers are absent. Unknown or dirty content remains blocked with its inventory. Git retains a named source branch, removes only a clean retired worktree without force and verifies that its registration is gone. Active source and live service/deployment checkouts stay separate.

Request readiness can exclude a fully canceled archived milestone when every spec remains canceled and inactive, its source branch is not checked out, all required refs agree and are already preserved in the request, and recorded commits remain reachable. Its original criteria and findings stay in history with their original states; they are not reported as passed or resolved. Required production work still needs completed verified milestones and resolved blockers. Missing, divergent, unique or active work and requests containing only canceled work remain blocked. The readiness checks run again before a merge.

## Sources

- src/webview/versions.ts
- src/providers/interaction/runtime.ts
- src/webview/main.ts
- src/providers/clients.ts
- src/providers/registration.ts
- src/service/workspace.ts
- src/storage/project-location.ts
- src/core/usage.ts
- tests/ui/workspace.spec.ts
- src/extension.ts
- src/service/reconnect.ts
- src/service/rpc.ts
- src/webview/progress.ts
- tests/ui/console.spec.ts
- tests/integration/recipe-configuration.test.ts
- scripts/verify-background-startup.mjs
- src/i18n/index.ts
- src/i18n/pt-BR.json
- package.nls.json
- package.nls.pt-br.json
- src/webview/document.ts
- src/service/application.ts
- src/service/server.ts
- src/hooks/launcher.ts
- tests/core/i18n.test.ts
- tests/integration/i18n.test.ts
- tests/ui/i18n.spec.ts
- src/verification/recipe-validation.ts
- src/verification/checks.ts
- src/core/workflow.ts
- src/webview/catalog.ts
- src/contracts/tools.ts
- package.json
- tests/core/recipe-validation.test.ts
- tests/ui/sidebar.spec.ts
- src/providers/codex-relocation.ts
- scripts/codex-resume-smoke.ts
- src/help/content.ts
- src/webview/help.ts
- skills/contextory-plan/SKILL.md
- skills/contextory-implement/SKILL.md
- src/agents/instructions.ts
- src/core/intake.ts
- src/editor/intake.ts
- src/webview/intake.ts
- tests/integration/intake.test.ts
- tests/ui/agent-runs.spec.ts
- src/service/lattix.ts
- tests/integration/lattix.test.ts
- src/editor/visible-queue.ts
- media/sidebar.css
- src/webview/tools.ts
- tests/ui/theme.spec.ts
- tests/ui/tools.spec.ts
- src/projects/service.ts
- src/projects/migration.ts
- src/projects/dependency-graph.ts
- src/projects/lattix/intake-panel.ts
- src/webview/projects.ts
- src/webview/dependency-graph.ts
- src/storage/cleanup.ts
- src/worktrees/manager.ts
- src/service/application.ts
- tests/integration/unification.test.ts
- tests/integration/dependency-graph.test.ts
- tests/ui/projects.spec.ts
