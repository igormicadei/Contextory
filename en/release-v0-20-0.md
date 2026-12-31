# Release v0.20.0

## Release summary

Contextory 0.20.0 adds a portable, read-only project layout audit and cleanup workflow for Python, Rust, web and other projects. It reports documentation, tests, generated and retained outputs, deployment configuration and worktrees without moving files. Managed Git operations preserve unrelated untracked files and reconcile an external merge only when its source, parents and resulting tree can be verified. Cleanup guidance reuses the current checkout, reconciles detached changes and evidence into it, and retires safe inactive worktrees through Git. The cleanup script checks for consumers before traversing generated output and stops only operating-system-verified processes after explicit PID confirmation, while protecting editors, services and ledger owners. The v0.19.5 bilingual release page and redirects are restored. Existing project paths are not migrated automatically.

## Install and verify

1. Download the v0.20.0 VSIX and matching .sha256 checksum from GitHub.
2. Verify the VSIX SHA-256 against the checksum, then install it through Extensions > Install from VSIX.

[Download the v0.20.0 release](https://github.com/igormicadei/Contextory/releases/tag/v0.20.0)

## Sources

- docs/releases/v0.20.0.md

