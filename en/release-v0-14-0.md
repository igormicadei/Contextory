# Release v0.14.0

## Open workspace tools in editor tabs

Documentation, Knowledge, Versions, History, Code map and Architecture open in reusable VS Code editor tabs from Tools. The tabs follow the selected project. Wide groups place navigation and details alongside content, and narrow groups stack the same controls.

[Explore the interface](walkthroughs.md)

## Keep Contextory data when moving a project

Rename or move a folder within the same VS Code profile to retain its project ID, knowledge, tracked work, artifacts and source index. For an existing project, open it once at its original path with this update and let Contextory connect. Then close the workspace, move the entire folder including .contextory-local/editor-project, and reopen it in the same profile.

Native setup and Rebuild Agent Hooks remove stale Contextory entries and keep one managed hook per supported event. Custom hooks and settings are preserved. The native client may ask you to review trust for the new path.

[Read the workspace and recovery guide](user-guide.md)

## Install and verify

1. Download contextory-workspace-0.14.0.vsix and its matching .sha256 from the v0.14.0 GitHub release.
2. Compare the package SHA-256 with the accompanying checksum.
3. Choose Extensions > Install from VSIX, install the package, then reload the editor and native integrations when prompted.

[Download the 0.14.0 release](https://github.com/igormicadei/Contextory/releases/tag/v0.14.0)

## Sources

- src/extension.ts
- src/webview/tools.ts
- media/sidebar.css
- src/storage/project-location.ts
- src/storage/ledger.ts
- src/service/server.ts
- src/providers/registration.ts
- src/providers/recovery.ts
- tests/ui/tools.spec.ts
- tests/integration/service.test.ts
- tests/integration/registration.test.ts
- tests/host/workspace.cjs

