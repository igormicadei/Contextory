<a id="responsibility-boundary"></a>
<a id="process-and-deployment-choices"></a>
<a id="records-and-invariants"></a>
<a id="transport-and-native-adapters"></a>
<a id="knowledge-and-source-flow"></a>
<a id="current-limits"></a>
<a id="protocol-references"></a>

<!-- Generated from .documentation/project.json; edit the bilingual corpus. -->

# Runtime architecture

<a id="process-boundaries"></a>

## Follow the process boundaries

| Component | Responsibility |
| --- | --- |
| Native agent | Conversation, model, sign-in, editing and native permissions |
| Editor extension and webviews | Trusted workspace setup, UI, source navigation and live theme integration |
| Isolated Node service | Role-scoped tools, workflow enforcement, ledger, search, checks and release observation |
| Analysis workers / Python parser | Bounded static extraction outside the Extension Host; no workspace module imports |
| SQLite storage | Authoritative records/revisions/artifacts and rebuildable graph/search projections |

Native MCP proxies connect to private local service descriptors. Hooks provide bounded lifecycle reminders and normalized metadata. Native/headless MCP, briefs and hooks share runtime guidance; provider-specific configuration remains in explicit adapters.

Native hooks enforce pending approval decisions before implementation and Stop, in addition to lifecycle reminders and normalized metadata. Agents may auto-approve only implementation maintenance/conflicts; process/outcome conflicts wait for human Approvals. Enforcement requires the host to trust and invoke the updated hooks.

<a id="editor-started-agent-conversations"></a>

## Draft in a separate model and hand off to native chat

The editor claims each intake draft from the project ledger. It sends the original request to a separate VS Code language model or an ephemeral read-only Codex session. The draft returns to its original queue entry. The implementation conversation stays in the native client.

A native host adapter may register registerVisibleQueueStarter with canStart(root) and open(root). The adapter returns a prompt submission handle only once its chat is visible. Contextory checks again for the same ready item, active work and pending reviews before submitting. Codex and Claude Code support the Stop handoff through trusted hooks. The built-in integration has no idle chat starter for either host. Other clients can use the Requests pickup prompt.

<a id="authoritative-versus-derived"></a>

## Preserve authoritative records

Requests, contracts, immutable revisions, decisions, check evidence, outcomes, Knowledge definitions and release records are authoritative project history. The source graph and lexical/vector indexes are projections that can be rebuilt. Rebuilding source analysis must not erase workflow history.

Each workspace project owns its ledger, sessions, leases, checks, references and releases. Cross-project routing validates current editor membership and preserves the caller’s role. A reference repository has an isolated read-only projection inside its owning project.

<a id="privacy-and-authority"></a>

## Understand privacy and authority

Contextory stores concise project explanations and observed metadata rather than native chat transcripts. Check output and indexed project content are retained locally. Human Knowledge review is enforced by service roles, but a process with unrestricted local filesystem access is not isolated from service credentials or SQLite by this design.

[Read storage and settings details](https://igormicadei.github.io/Contextory/en/reference.html)

<a id="worktrees"></a>

## Track work and exact chat sessions by checkout

Worktrees are verified through Git common-directory identity, not folder-name similarity. Associate requests, milestones and specifications with verified checkout IDs. A spec lease claimed with worktreeId binds source retrieval, independent checks, evidence, outcomes and commits to that checkout. Worktree source projections remain separate while project workflow history is shared. Moving or unavailable checkouts block mutations; unverified associations never redirect a native chat.

Associate only the exact Contextory session returned by session_attach and retain a hook-supplied nativeSessionId when available. Active sessions cannot be reassigned elsewhere. End checkout use records that the session is finished using that folder after all leases end; it does not stop a conversation or process. Unknown native sessions are not proof of inactivity. Independently opened sibling workspaces with their own existing ledgers are preserved; automatic ledger fusion is not performed.

## Sources

- src/providers/interaction/runs.ts
- src/providers/interaction/protocol.ts
- tests/integration/agent-interaction.test.ts
- src/extension.ts
- src/service/server.ts
- src/service/application.ts
- src/storage/ledger.ts
- src/codebase/worker.ts
- src/agents/instructions.ts
- src/hooks/approval.ts
- src/hooks/launcher.ts
- src/knowledge/catalog.ts
- src/core/workflow.ts
- tests/integration/approval-policy.test.ts
- src/editor/intake.ts
- src/editor/visible-queue.ts
- src/core/intake.ts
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
