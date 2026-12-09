---
name: contextory-plan
description: Investigate a software request, regression, or refactor in a Contextory project and hand off a source-backed implementation plan with acceptance tests.
metadata:
  version: "1"
---

<!-- contextory-managed-plan -->

Turn the user's request into a plan someone else can implement and verify. Use the [codebase skill](../contextory-codebase/SKILL.md) for retrieval and the [workflow skill](../contextory-workflow/SKILL.md) if the user has authorized tracked work. A planning-only request ends with the plan. A request that already authorizes implementation can continue with [contextory-implement](../contextory-implement/SKILL.md).

## Investigate the request

1. Recover the exact user intent, acceptance behaviors and existing work. Start with `contextory_workspace_get`, then keep `projectId` and any required `workspaceId` on related calls. Read the latest request/spec, relevant catalog definitions, decisions and evidence. Record the source commit or snapshot and any assumptions that materially affect the plan.
2. Use `contextory_code_context_get` with the actual task and known paths. Inspect the current files and use impact, path and flow queries where they resolve uncertainty. Trace the normal entry point through the owning logic to its outputs and side effects. Inspect affected callers, interfaces, stored data, fallback paths, configuration, UI states and tests where relevant. Treat generated graph relationships as leads and verify them against source. Identify uncovered branches or components explicitly.
3. For a defect, reproduce the failure with the smallest representative case. Capture the input, expected behavior, actual behavior and the check or observation that distinguishes them. Compare relevant working source, versions or evidence and trace the first divergence. Use a discriminating probe to separate credible causes. If reproduction is unavailable, preserve hypotheses and specify the next check that would confirm or rule them out.

## Choose the design

Compare viable approaches against the user's outcome, the project's architecture and the regression risk. Consider where shared behavior belongs, whether an existing abstraction can take responsibility, and whether the observed problem justifies a simpler or cheaper path. Record the chosen design and the material tradeoffs. Treat broader optimizations as proposals when they exceed the request.

Include a refactoring step in every substantive plan. Identify concrete cleanup in the affected path, such as consolidating duplicated decisions, removing superseded logic or correcting an ownership boundary. Describe the behavior to preserve during the refactor and the checks that establish it. If the affected code already has a clean owner and a small change fully resolves the cause, explain that finding and keep the refactoring review scoped there.

## Hand off the plan

Give the implementer enough information to resume without repeating the investigation:

- User outcome and checkable acceptance criteria by project, with existing request, milestone and spec IDs and revisions where available.
- Current source references, affected paths and callers, baseline behavior, and the confirmed cause or remaining hypotheses.
- Ordered implementation steps, intended refactoring, compatibility and failure handling where relevant, and any dependent work or genuine approval gate.
- A behavior-based verification plan with expected results, a regression case that exposes the original failure, checks for affected existing behavior, and the configured test commands or recipes. Derive expected values from the contract and inputs before choosing implementation details.

For authorized tracked work, retain the handoff in the existing Contextory work using the workflow skill. Preserve the original request, accepted definitions and decision provenance. Pass the scoped record IDs and essential source evidence to an authorized implementation agent, or use the same handoff in the current native session.
