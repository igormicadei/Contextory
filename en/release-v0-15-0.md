# Release v0.15.0

## Reconnect the same Codex chat after a folder move

When Contextory verifies a workspace move, it can carry the Codex trust already granted to the previous folder to the new path before restarting the Extension Host. Codex respects an explicit trust setting for the destination and reviews individual hooks separately.

Let the active turn finish. In Tools, choose Reconnect moved Codex chat and select the conversation from the old path. Restart the Extension Host and reopen the same conversation in Codex history. The chat retains its ID and history while it discovers Contextory at the new folder.

[Read the workspace and recovery guide](user-guide.md)

## Open release files from their own tab

Tools > Releases groups local versioned packages and checksums from artifacts and dist for the selected project. Click a file to open it in VS Code. Right-click and choose Open containing folder to reveal the file in Explorer.

[Explore the interface](walkthroughs.md)

## Find guides and use the dedicated planning and implementation skills

Open Tools > Help to read the bundled Contextory guides without a project connection. Choose Skills, agents and commands to look up registered portable skills, client support, MCP tool names, VS Code commands and the standalone CLI reference.

Ask your agent to use contextory-plan for a substantial request. It traces the current source, reproduces regressions, compares approaches and plans scoped refactoring with behavior-based checks. Ask the implementation agent to use contextory-implement with the same tracked plan. It records the implementation and executes the acceptance and regression checks. The same native session can take both roles.

## Install and verify

1. Download contextory-workspace-0.15.0.vsix and its matching .sha256 from the v0.15.0 GitHub release.
2. Compare the package SHA-256 with the accompanying checksum.
3. Choose Extensions > Install from VSIX, install the package, then reload the editor and native integrations when prompted.

[Download the 0.15.0 release](https://github.com/igormicadei/Contextory/releases/tag/v0.15.0)

## Sources

- src/providers/codex-relocation.ts
- src/extension.ts
- src/service/server.ts
- src/releases/files.ts
- src/webview/releases.ts
- src/webview/tools.ts
- scripts/codex-resume-smoke.ts
- tests/integration/registration.test.ts
- tests/integration/release-files.test.ts
- tests/ui/tools.spec.ts
- src/help/content.ts
- src/webview/help.ts
- skills/contextory-plan/SKILL.md
- skills/contextory-implement/SKILL.md

