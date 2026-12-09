---
name: contextory-implement
description: Implement an authorized Contextory plan, refactor the affected code, and verify intended behavior with independent regression tests and tracked evidence.
metadata:
  version: "1"
---

<!-- contextory-managed-implement -->

Implement the user's authorized outcome as an integrated change. Use the [planning skill](../contextory-plan/SKILL.md) when a substantive change lacks a current handoff. Use the [workflow skill](../contextory-workflow/SKILL.md) for tracking, approvals, evidence and completion and the [codebase skill](../contextory-codebase/SKILL.md) to validate current source.

## Take ownership of the handoff

Resolve the intended project and read the current request, spec, approved contracts, latest decisions and test recipes. Verify the handoff's cited files, revisions and baseline against the saved source. Reuse the same tracked work, attach your session and claim the spec lease before implementation. If an assumption, cause or required behavior has changed, update the plan and contract through the workflow before acting on it.

## Refactor and implement

Make the user-facing behavior work through its normal entry points. Carry out the planned refactoring in the affected path. Keep one owner for a shared decision or invariant, reuse established representations, and remove the superseded path after its callers are covered. Preserve existing callers, state, errors and supported data unless the agreed contract changes them. Prefer coherent steps that can be reviewed and verified independently. Handle retries, partial failure and concurrency wherever they are part of the affected behavior.

Record meaningful findings, decisions, affected catalog definitions and verification evidence through Contextory. Keep records scoped to the project and current spec. Follow its approval and Git workflow for changes that require it. Update the tracked paths when the implementation legitimately reaches another component and re-query current source after saving shared code.

## Verify using independent expectations

- Derive test expectations from the specification, public contract, fixtures or an independently calculated result. Exercise observable outputs and effects through the normal boundary. Keep assertions strong enough to detect the failure and adjacent regressions.
- For a regression, run the case against the original behavior and confirm it fails for the reported reason when the baseline can be reproduced. Run the same case after the fix. Preserve passing checks for existing behavior. When the user changes a contract, update the affected expectations against that contract and explain the change. Changing a fixture, mock, tolerance or assertion requires the same behavior-based justification. Skipping, weakening or replacing an assertion to hide a product failure leaves verification incomplete.
- Update tests whose documented behavior changes and add a focused check when existing coverage would miss the regression. Exercise the relevant success, failure, boundary and compatibility cases. Investigate failing checks with the same standards used to investigate the original defect.
- Run the relevant configured `contextory_check_run` recipes against the final source and inspect terminal job results. Keep independent runs, agent-reported results and waivers distinct. Review the final diff for duplicate logic, dead paths, unnecessary indirection and unrelated edits.

Submit the outcome with acceptance evidence and catalog accounting, then explicitly complete the spec and verify its returned state. Preserve the reason for any pending or waived criterion. Finish required Git readiness and merges through the workflow. The user's authorization governs publication and other actions outside implementation.
