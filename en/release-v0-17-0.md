# Release v0.17.0

## Start a conversation from Contextory

Open Tools > Agents from a trusted local project and send a prompt to Codex, Claude Code or IBM Bob. Follow replies as they arrive, send a follow-up, stop a run or respond to a permission request in the tab. Each conversation uses the selected project's Contextory tools.

[Read the agent setup guide](user-guide.md)

## Draft release notes with an agent

In Versions & Releases, choose Prepare release with agent to open an editable prompt. Send it to request a proposed version, release notes and checks for the selected project.

## Native runtime verification

Installed Codex and Claude Code runtimes completed prompts and follow-ups with local model fixtures. The IBM Bob IDE passed its editor smoke test. Bob Shell reached its ACP sign-in requirement. An authenticated Bob model reply still needs verification.

## Install and verify

1. Download contextory-workspace-0.17.0.vsix and its matching .sha256 from the v0.17.0 GitHub release.
2. Compare the package SHA-256 with the accompanying checksum.
3. Choose Extensions > Install from VSIX, select the package, and reload the editor.

[Download the 0.17.0 release](https://github.com/igormicadei/Contextory/releases/tag/v0.17.0)

## Sources

- src/extension.ts
- src/webview/agent-runs.ts
- src/webview/versions.ts
- src/providers/interaction/runs.ts
- src/providers/interaction/codex.ts
- src/providers/interaction/claude.ts
- src/providers/interaction/bob.ts
- tests/integration/agent-interaction.test.ts
- tests/ui/agent-runs.spec.ts
- scripts/agent-dispatch-smoke.ts
- tests/host/smoke.cjs

