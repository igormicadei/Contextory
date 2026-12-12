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
