---
name: contextory-projects
description: Manage the unified project portfolio, map library consumers, bind tracked work and exact sessions to verified worktrees, plan authorized cleanup, and integrate finished work before a release.
metadata:
  version: "1"
---

<!-- contextory-managed-projects -->

Use the existing Contextory service and setup. This skill adds the unified project lifecycle while preserving the established retrieval, workflow and storage skill entry points for older installed clients. Follow those skills for leases, approvals, independent evidence and completion. Use `lattix-projects` for compatibility metadata/install operations and `contextory-project-metadata` for authored project metadata and release documentation.

## Shared project maintenance and checkout scope

Contextory includes the Lattix portfolio, metadata and dependency tools in its existing service. Use one setup and the canonical skills. Legacy `lattix_*` tool `projectId` values are portfolio UUIDs; optional `contextoryProjectId` selects the Contextory ledger separately. Use `lattix_dependency_graph_get` for mapped providers, reverse consumers, transitive connections, evidence and explicit coverage gaps.

Use `contextory_worktree_get` to inspect verified linked checkouts. Associate requests/milestones/specs with `contextory_worktree_change`; claim the spec with its `worktreeId` so source retrieval, checks, evidence and commits use that checkout. Carry `worktreeId` on source links. Bind only the exact session returned by `contextory_session_attach`; never infer a native chat from another conversation. End checkout use explicitly after leases finish; this never stops the conversation or process. Active sessions cannot move to another checkout.

For authorized cleanup, use `contextory_cleanup_plan`, review candidate IDs, logical bytes, declarations in `contextory.storage.json`, consumers and every linked checkout. `contextory_cleanup_change action=apply` requires the current plan/revision, exact selected IDs, operation ID and explicit user authorization scope. This executor is shared with Storage's checkbox tree. Unknown, retained, active, tracked and redirected paths stay protected; it never stops processes or changes permissions. Windows requires a configured local Sysinternals Handle executable; Unix requires lsof. Consumer inspection failure blocks removal. Read per-unit results and the fresh residual/worktree audit; partial removal is not completion. The older disk-audit commands remain read-only.

Before an authorized release, preview `contextory_release_integrations_get`, resolve blockers, and integrate eligible finished work with `contextory_release_integrations_change` using its exact fingerprint/head. It retains detached branches and uses normal milestone → request → main readiness/merges. Prepare the ordinary release snapshot only after integration and final validation. Cleanup retires only clean, inactive, fully reconciled checkouts through Git after branch retention; unknown data is preserved. Release implementation never authorizes publishing the current workspace.
