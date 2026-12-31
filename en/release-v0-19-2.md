# Release v0.19.2

## Recover setup after an Extension Host reload

Activation clears a stale setup-change notice when the saved provider fingerprints are unchanged. A later real setup change can still raise the configured notice or restart action.

## Keep release planning and history reliable

Release planning accepts the reviewed schema 2 documentation manifest without migrating its schema or changing its audit history. Release-history reconciliation verifies the exact local and remote published tag and never moves a Git ref.

## Apply the Lattix visual system across workspace tools

Work, Requests, Approvals and project context use the refreshed Lattix visual system while retaining Contextory's existing project, request and review workflows.

## Refresh dependencies and release guidance

Updated the cross-spawn and minimatch dependency locks; full and production dependency audits reported zero vulnerabilities. The release workflow now requires reviewing the canonical Lattix documentation and aligning version files, release notes, package metadata, generated docs and the final artifact. The Lattix page remains current because this release changes no Lattix behavior or configuration.

## Install and verify

1. Compare the VSIX SHA-256 with the accompanying checksum file.
2. In VS Code, choose Extensions: Install from VSIX, select the package and reload the window.

[Download the 0.19.2 release](https://github.com/igormicadei/Contextory/releases/tag/v0.19.2)

## Sources

- src/extension.ts
- src/providers/reload.ts
- src/releases/manager.ts
- src/releases/docs-fingerprint.ts
- src/releases/git.ts
- src/releases/config.ts
- src/service/lattix.ts
- package.json
- package-lock.json
- AGENTS.md
- docs/lattix.md
- docs/PROJECT-RELEASES.md
- skills/contextory-workflow/SKILL.md
- tests/core/reload.test.ts
- tests/integration/releases.test.ts
- tests/ui/theme.spec.ts

