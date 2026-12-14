# Release history and preserved documents

## Contextory 0.20.0

Contextory 0.20.0 adds a portable, read-only project layout audit and cleanup workflow for Python, Rust, web and other projects. It reports documentation, tests, generated and retained outputs, deployment configuration and worktrees without moving files. Managed Git operations preserve unrelated untracked files and reconcile an external merge only when its source, parents and resulting tree can be verified. Cleanup guidance reuses the current checkout, reconciles detached changes and evidence into it, and retires safe inactive worktrees through Git. The cleanup script checks for consumers before traversing generated output and stops only operating-system-verified processes after explicit PID confirmation, while protecting editors, services and ledger owners. The v0.19.5 bilingual release page and redirects are restored. Existing project paths are not migrated automatically.

Version 0.17.0 adds a project-scoped Agents tab for Codex, Claude Code and IBM Bob, plus a release preparation prompt in Versions & Releases.

Version 0.16.0 groups the Help guides by topic, improves the layouts of the Contextory editor tabs and combines version history with tagged release notes and local release files.

Version 0.15.0 carries existing Codex folder trust across verified workspace moves, reconnects a selected saved chat at the new path, and adds a Releases tab for local packages and checksums.

Version 0.14.0 gives the six workspace tools dedicated, responsive editor tabs and retains an existing project’s storage when its folder moves within the same editor profile. Native hook setup and repair remove stale managed entries.

Version 0.13.0 adds actionable check-recipe validation and a user-invoked safe repair command, request/milestone Git synchronization with readiness-gated merges, audited criterion waivers and truthful cancellation reporting. Approval continuation retains exact-session safeguards and the Approvals UI fallback. Earlier release pages remain preserved below.

[Install the latest stable package](install.md)

[Read the 0.20.0 release notes](release-v0-20-0.md)

[Read the 0.19.5 release notes](release-v0-19-5.md)

[Read the 0.19.4 release notes](release-v0-19-4.md)

[Read the 0.19.3 release notes](release-v0-19-3.md)

[Read the 0.18.0 release notes](release-v0-18-0.md)

[Read the 0.17.0 release notes](release-v0-17-0.md)

[Read the 0.16.0 release notes](release-v0-16-0.md)

[Read the 0.15.0 release notes](release-v0-15-0.md)

[Read the 0.14.0 release notes](release-v0-14-0.md)

[Read the 0.13.0 release notes](release-v0-13-0.md)

[Read the repository changelog](https://github.com/igormicadei/Contextory/blob/main/CHANGELOG.md)

## Read historical material as history

The original changelog, release notes, implementation plans, validation records and portable-skill snapshots are retained byte-for-byte in the migration archive. Existing HTML URLs keep opening a current compatibility page; the archive retains the original English material for detailed historical review. Historical instructions can differ from current behavior.

[Browse published releases and assets](https://github.com/igormicadei/Contextory/releases)

## Sources

- src/releases/manager.ts
- .documentation/legacy/docs/NATIVE-AGENT-PLAN.md
- .documentation/legacy/docs/CODEBASE-INTELLIGENCE-PLAN.md
- .documentation/legacy/docs/VALIDATION.md

