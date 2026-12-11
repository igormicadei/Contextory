# Working on Contextory

For codebase questions and related changes, read [the codebase skill](skills/contextory-codebase/SKILL.md). For authorized implementation, also read [the workflow skill](skills/contextory-workflow/SKILL.md), recover existing tracked work, and follow its evidence/completion requirements. Read-only questions need no new request.

Use the tools advertised by this session. Older MCP connections may lack new codebase tools; use the packaged CLI (`node dist/contextory.mjs help`) or native `rg`/file reads and describe material coverage gaps. Inspect current cited source and re-query after relevant saves. Saved changes refresh the graph automatically; imported Graphify data must be regenerated/re-imported when stale. Detailed routing and freshness guidance lives in the codebase skill's reference.

Repository map:

Maintain the project catalog through advertised catalog tools: file responsibilities, rules/features with tests or explicit gaps, and UI location/element/trigger/behavior/states. Preserve original definitions and propose replacements/retirements for human Knowledge review. Include catalog coverage in outcomes. Use the portable `skills/contextory-migrate/SKILL.md` agent for existing-project baselines. Documentation can page all stored datasets through `contextory_project_export`; preserve provenance, current versus historical state and source freshness.

- `src/codebase`: persistent source projection, extractors, freshness and queries.
- `src/service`, `src/contracts`, `src/core`, `src/storage`: application/tool contracts, tracked work and authoritative ledger.
- `src/knowledge`, `src/analysis`, `src/editor`: project memory, source flow and editor integration.
- `src/releases`: project-wide Git observation, release plans, version adapters and recoverable tag publication. During an authorized release, review the existing Lattix documentation and update it for release-relevant Lattix behavior, configuration or version changes; align configured version files and lockfiles, changelog or `docs/releases/<tag>.md`, release/package metadata, generated docs and the final artifact with the proposed version. Versions are independent of requests; implementation does not authorize releasing this workspace.
- `src/providers/clients.ts`: host capability/discovery differences. Keep shared behavior independent of any host.
- `src/agents/instructions.ts`: shared runtime retrieval/workflow instructions for native/headless MCP, briefs and hook reminders.
- `src/webview`, `media`, `tests`: UI, assets and core/integration/analysis/UI/host validation.

Edit canonical portable skills in `skills/`. Run `npm run skills:sync` to regenerate their bundle and synchronize managed resources for Codex, Claude, Bob and generic clients without changing MCP/hooks. Do not edit `src/providers/skill-content.ts` or client skill copies independently. `npm run skills:check` checks bundle drift; `npm run skills:workspace-check` checks installed workspace copies. Client configuration is workspace-local and ownership-aware.

Use focused checks appropriate to the change; `npm run check` covers bundle drift, typecheck, build, backend and UI tests. Changes to tool transport or registration should include headless/service/registration integration checks. Validate revised skills with the skill-creator validator when available. Refresh the local VSIX/checksum when changing delivered resources; publishing or installing into a live editor is a separate action.

Use [the storage skill](skills/contextory-storage/SKILL.md) for disk audits, builds and releases. Run `npm run storage:audit` before large jobs. Keep transient build and test payloads in owned scratch and retain concise evidence. The package command leaves one rolling qualification VSIX and checksum under `.contextory-local/package/`. Upload the approved pair to its GitHub Release. After publication and closing the release checkout's development and validation processes, run `npm run release:finish` on the release workstation to verify the publication, retain the stable package and clean generated build output. For separate development cleanup, close consumers before running `npm run build:clean`.

Use `.artifacts/runs/<run-id>/` for new disposable run output, with `results/`, `fixtures/` and `scratch/` as needed. Keep reusable tests and small deterministic fixtures with the test sources. Use `rg --hidden -g '!.git'` for native searches and check ignored paths explicitly during cleanup inventory. A directory's purpose and ownership govern cleanup.

Every worktree commit includes the changes it needs in `docs/`, authored `.documentation/` sources, shared Contextory configuration and tracked agent instructions or skill copies. Inspect new and modified dot-prefixed files and add the related paths to the spec before the final checks. Contextory stages only declared paths.

Update `.gitignore` whenever a workflow introduces a generated output location. Keep installers, expanded runtime copies, raw test results and private workspace state out of Git. Record the run inputs and retain a concise report or a link to approved evidence. Keep real data in its approved storage and unregister completed linked worktrees through Git after checking their status, refs and untracked files.

See [development](docs/DEVELOPMENT.md), [code intelligence](docs/CODEBASE-INTELLIGENCE.md) and [native-agent architecture](docs/NATIVE-AGENT-ARCHITECTURE.md) for deeper details. Preserve unrelated uncommitted work and existing client configuration.
