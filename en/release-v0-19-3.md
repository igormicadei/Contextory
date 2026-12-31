# Release v0.19.3

## Release summary

Contextory adds audited test-only skips, clarifies release history, and preserves branch history when recovering completed milestone merges. It also updates release and cleanup guidance for current downloads and Lattix documentation.

## Skip eligible tests with an audit trail

A human can enable skipping for a specific check recipe classified as a test. Each skip requires a reason and affected criteria, and records the actor, time, recipe fingerprint and source snapshot. A skipped criterion remains explicitly waived. Current evidence can accompany the waiver for context, but does not count as a pass. Documentation, security, integrity, migration, release and storage checks remain mandatory.

## Read release history with clear timestamps

Version details retain exact Git commit membership and audit metadata. The Versions & Releases view separates the annotated tag time from the time the exact remote tag is verified. Release notes describe user-visible outcomes in natural language; commit and branch identifiers stay in structured metadata.

## Recover completed milestone merges without moving refs

Sync now checks for an exact existing milestone merge before attempting generic fast-forward recovery. When prior ledger metadata is missing, it restores that metadata while keeping both the milestone and request branch refs unchanged.

## Keep release and cleanup work recoverable

Release instructions now keep current-version download links and Lattix documentation aligned with each release. The planner preserves an existing version page when its supplied summary matches and stops before overwriting mismatched notes. Cleanup guidance distinguishes read-only disk reports, normal write permissions and Contextory review gates; after publication is verified and no review is pending, the documented cleanup command needs no extra Contextory approval. It directs agents to an isolated checkout when an editor or shared ledger must remain open. The Lattix reference covers optional project context and the UI design guidance; this release changes neither Lattix behavior nor configuration.

## Install and verify

1. Download contextory-workspace-0.19.3.vsix and its .sha256 file from the GitHub release, then verify the SHA-256 checksum.
2. In VS Code, choose Extensions: Install from VSIX, select the package and reload the editor.

[Download the 0.19.3 release](https://github.com/igormicadei/Contextory/releases/tag/v0.19.3)

## Sources

- src/verification/checks.ts
- src/core/workflow.ts
- src/git/request-workflow.ts
- tests/integration/request-git.test.ts
- src/webview/catalog.ts
- src/releases/manager.ts
- src/webview/versions.ts
- src/contracts/tools.ts
- src/agents/instructions.ts
- skills/contextory-workflow/SKILL.md
- skills/contextory-storage/SKILL.md
- docs/lattix.md
- docs/USER-GUIDE.md

