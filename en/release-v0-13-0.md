# Release v0.13.0

## Diagnose and repair check settings

Check recipe diagnostics identify each invalid entry and field while keeping the service connection and last valid recipe list. The sidebar and Command Palette offer user-invoked safe repair. It generates metadata only when unambiguous, preserves executable and supplied arguments, does not delete entries or run checks, and leaves uncertain command values for manual review.

A valid recipe has a unique id, non-empty name and executable, an args array of strings, and an optional timeoutMs integer from 1000 to 1800000 milliseconds. Use Auto-fix safe issues or Review settings for remaining ambiguous values.

## Track Git branches and verified merges

Requests and milestones receive recoverable branches. If a milestone's stored Git metadata is missing after an earlier merge, recovery accepts only its exact identifiable merge commit and common base, leaving existing refs unchanged. Each spec records an identifiable commit and exact parent; configured remotes receive only the intended ref and its exact SHA is verified. Merges require all children complete, a clean worktree and the agent's current readiness for the exact pushed head. The workflow never force-pushes or overwrites moved refs.

## Record waivers and cancellation truthfully

A criterion waiver records its reason, actor, time and source snapshot. Outcomes map each criterion once to current passing evidence or one active waiver; a waived requirement is never presented as passed. Cancelled work remains distinct from completed work in progress and reports.

## Keep approval continuation scoped to supported sessions

Approval responses stay bound to the recorded project, provider, native session and owning agent. Disconnected, expired or unsupported sessions remain pending or use the Approvals UI recovery path. Integration tests cover exact-session isolation and continue hints; this qualification did not observe a live authenticated approval response from a native client.

## Install and verify

1. Download contextory-workspace-0.13.0.vsix and its matching .sha256 from the v0.13.0 GitHub release.
2. Compare the package SHA-256 with the accompanying checksum.
3. Use Extensions > Install from VSIX, install the package, then reload the editor and native agent integrations when prompted.

[Download the 0.13.0 release](https://github.com/igormicadei/Contextory/releases/tag/v0.13.0)

## Sources

- src/verification/recipe-validation.ts
- src/extension.ts
- src/webview/main.ts
- src/contracts/tools.ts
- src/core/workflow.ts
- src/core/report.ts
- src/git/request-workflow.ts
- src/releases/manager.ts
- tests/core/recipe-validation.test.ts
- tests/integration/recipe-configuration.test.ts
- tests/integration/request-git.test.ts
- tests/integration/approval-conversations.test.ts
- tests/integration/approval-policy.test.ts
- tests/ui/sidebar.spec.ts

