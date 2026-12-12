# Release v0.18.0

## Queue the next request while an agent works

Open Tools > Agents > Request queue to submit another request during the current job. Contextory saves the original text and uses a separate model call to draft the title, description and checks. You can review the draft, retry when drafting fails or remove a pending item.

A managed conversation or a trusted Codex or Claude Code Stop hook can offer the first ready request after the current work and its reviews finish. Agents can also check and take the next ready item through MCP.

[Read the request queue guide](user-guide.md)

## Read project context from Lattix

When the Lattix extension is available in the same trusted VS Code host, contextory_lattix_get returns catalog metadata and dependency observations for the exact linked folder. The project setting contextory.lattixEnabled controls the optional connection.

[Read the Lattix setup guide](user-guide.md)

## Audit disk use and clean release output

Use contextory_disk_usage_get to inspect generated output for a project, or the disk-audit CLI to rank a directory of projects. These reports never delete files. After publishing a Contextory release, npm run release:finish verifies the tag, downloads and documentation, keeps the latest stable VSIX and checksum locally, and cleans the build output. With the user-authorized release verified and no pending Contextory review, this documented command needs no extra Contextory approval; native client permissions still apply.

[Read the build and storage workflow](contributing.md)

## Install and verify

1. Download contextory-workspace-0.18.0.vsix and the matching .sha256 from the v0.18.0 GitHub release.
2. Compare the package SHA-256 with the accompanying checksum.
3. Choose Extensions > Install from VSIX, select the package, and reload the editor.

[Download the 0.18.0 release](https://github.com/igormicadei/Contextory/releases/tag/v0.18.0)

## Sources

- src/webview/intake.ts
- src/core/intake.ts
- src/editor/intake.ts
- src/hooks/launcher.ts
- src/service/lattix.ts
- src/storage/disk-usage.mts
- scripts/verify-release.mjs
- scripts/retain-release.mjs
- tests/integration/intake.test.ts
- tests/integration/lattix.test.ts
- tests/integration/storage-maintenance.test.ts
- tests/ui/agent-runs.spec.ts

