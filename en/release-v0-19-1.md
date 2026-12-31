# Release v0.19.1

## Queue independent requests and steer the active task

Use `$add-queue <request>` in a trusted Codex or Claude Code hook, or Requests > + New request, to draft separate work while the current chat continues. Prefix `$priority` to keep a message in this chat.

After reviews, a ready request continues in a visible native chat or trusted completion hook.

[Read the request workflow guide](user-guide.md)

## Add optional Lattix project context

When available, the optional Lattix connection adds metadata and dependency observations for the linked folder. Project docs remain useful without Lattix.

[Read the Lattix setup guide](user-guide.md)

## Audit generated files and finish releases cleanly

Audits include dot-prefixed folders and separate reusable fixtures from per-run artifacts. Release completion verifies the GitHub VSIX and checksum, keeps the latest stable pair locally and cleans owned build output; older releases stay on GitHub.

Earlier assets are downloaded with GitHub CLI size and SHA-256 checks. Release plans preserve the reviewed documentation fingerprint across version edits.

[Read the build and storage workflow](contributing.md)

## Install and verify

1. Compare the package SHA-256 with the accompanying checksum.
2. Install the VSIX from Extensions and reload the editor.

[Download the 0.19.1 release](https://github.com/igormicadei/Contextory/releases/tag/v0.19.1)

## Sources

- src/webview/intake.ts
- src/hooks/launcher.ts
- src/service/lattix.ts
- src/storage/disk-usage.mts
- src/releases/manager.ts
- src/releases/docs-fingerprint.ts
- src/releases/github-download.ts
- scripts/verify-release.mjs
- scripts/retain-release.mjs
- tests/integration/releases.test.ts

