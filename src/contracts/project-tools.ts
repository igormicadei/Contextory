import { z } from "zod";
const id = z.string().min(1).max(160),
  operationId = z.string().min(8).max(160);
const uuid = z.string().uuid();
export const projectTools = {
  lattix_dependency_graph_get: {
    description:
      "Read a directed graph of all mapped portfolio projects and observed consumers/providers, including retained installs and current npm, Python and Git manifest declarations. Arrows are consumer to provider. Returns evidence and coverage gaps; ambiguous names are never guessed. projectId is the portfolio focus UUID; contextoryProjectId selects the owning service.",
    schema: z.object({ projectId: uuid.optional() }),
  },
  contextory_worktree_get: {
    description:
      "Discover verified linked Git checkouts for this project and inspect every checkout's source head, branch, tracked/untracked/ignored files, request/milestone/spec associations, exact session links, jobs and retirement blockers. Missing, active or unpreserved checkouts remain protected. Omission of worktreeId keeps this server's original checkout.",
    schema: z.object({}),
  },
  contextory_worktree_change: {
    description:
      "Associate project-owned requests, milestones, specs or the exact attached Contextory session with a verified worktree; preserve detached commits through retain. Supply current record revision. A spec checkout changes only between attempts; claim a lease with worktreeId for execution. Session IDs must come from session_attach; never guess another chat. end-session records the end of checkout use after all its leases finish; it never stops the native conversation or a process. Only the human UI changes protection. No deletion occurs here.",
    schema: z.object({
      action: z.enum([
        "associate",
        "session",
        "end-session",
        "protect",
        "retain",
      ]),
      worktreeId: id,
      recordId: id.optional(),
      sessionId: id.optional(),
      expectedRevision: z.number().int().positive().optional(),
      protected: z.boolean().optional(),
      reason: z.string().max(4000).optional(),
      operationId,
    }),
  },
  contextory_cleanup_plan: {
    description:
      "Read-only classification and exact cleanup preview for a verified checkout. Uses project-owned contextory.storage.json output declarations, Git tracked-file and nested-checkout checks, retained evidence/pins and OS consumer inspection. Unknown or partial content is not selectable. Returns a hierarchy of candidate IDs and logical bytes; keep its plan ID/revision. Also reconciles every linked checkout for safe Git retirement. This does not delete or stop processes.",
    schema: z.object({
      worktreeId: id.optional(),
      paths: z.array(z.string().min(1).max(1000)).max(100).optional(),
    }),
  },
  contextory_cleanup_change: {
    description:
      "Apply only an explicitly user-authorized current cleanup plan with selected candidate IDs, exact revision, operationId and a natural-language authorization scope. UI and agent routines share this executor. Revalidates identity, contents, refs, retention and consumers before removal; overlapping selections count once. Worktrees are removed only through Git after reconciliation and branch retention. Protected/unknown targets, stale plans and denied access fail safely. Never stops processes, elevates or changes ACLs. get reads progress; retries reuse exact input/operation ID.",
    schema: z.object({
      action: z.enum(["get", "apply"]),
      planId: id,
      expectedRevision: z.number().int().positive().optional(),
      selected: z.array(id).max(1000).optional(),
      operationId: operationId.optional(),
      authorization: z.string().trim().min(1).max(4000).optional(),
    }),
  },
  contextory_release_integrations_get: {
    description:
      "Preview completed-worktree integration before an authorized release. Reports exact heads, completed tracked work, sessions/files and blockers. Active, dirty, unknown, unrelated or deployed checkouts remain separate. Preparing a release itself never merges refs.",
    schema: z.object({}),
  },
  contextory_release_integrations_change: {
    description:
      "Integrate selected eligible finished worktrees for an explicitly authorized release using the exact preview fingerprint and expected primary HEAD. Retains detached source branches and uses normal milestone/request readiness and verified merges. Moved refs, conflicts, missing checks or live work stop integration. Does not tag, publish, remove a worktree or discard files; reprepare the ordinary release plan only after final integration checks.",
    schema: z.object({
      fingerprint: z.string().length(64),
      expectedHead: z.string().regex(/^[a-f0-9]{40,64}$/),
      worktreeIds: z.array(id).min(1).max(100),
      authorization: z.string().trim().min(1).max(4000),
      operationId,
    }),
  },
  lattix_projects_list: {
    description:
      "Compatibility portfolio read: list bundled Lattix projects, groups, placements and target IDs. project IDs are portfolio IDs; contextoryProjectId, when needed, selects the owning Contextory service separately.",
    schema: z.object({
      query: z.string().max(4000).optional(),
      offset: z.number().int().nonnegative().optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
  },
  lattix_project_get: {
    description:
      "Compatibility read of a portfolio project, metadata, documentation context and artifacts. projectId is the original Lattix UUID, not a Contextory ledger ID.",
    schema: z.object({ projectId: uuid }),
  },
  lattix_metadata_preview: {
    description:
      "Validate portfolio metadata and return its current/proposed values without writing. Metadata editing retains the project editor's confirmation flow.",
    schema: z.object({
      projectId: uuid,
      metadata: z.unknown(),
      evidence: z.array(z.string().max(500)).max(40).optional(),
    }),
  },
  lattix_dependencies_list: {
    description:
      "Read bundled Lattix provider/consumer dependency observations, optionally scoped to a portfolio project UUID.",
    schema: z.object({ projectId: uuid.optional() }),
  },
  lattix_change_context_get: {
    description:
      "Read the retained version observations, changes and operation history for one Lattix dependency relationship.",
    schema: z.object({ relationshipId: uuid }),
  },
  lattix_operation_plan: {
    description:
      "Preview a typed portfolio mutation with original Lattix inputs. Applying remains a distinct user-confirmed editor operation. Native/headless callers without a connected capable editor receive an explicit capability error.",
    schema: z.object({
      kind: z.enum([
        "edit",
        "place",
        "add",
        "create",
        "saveMetadata",
        "dependency",
      ]),
      projectId: uuid.optional(),
      providerId: uuid.optional(),
      targetId: uuid.optional(),
      groupId: uuid.optional(),
      metadata: z.unknown().optional(),
      location: z.string().max(4096).optional(),
      sourceIndex: z.number().int().nonnegative().optional(),
      version: z.string().max(100).optional(),
      interpreter: z.string().max(4096).optional(),
      destination: z.string().max(4096).optional(),
    }),
  },
  lattix_operation_apply: {
    description:
      "Request the connected project editor's confirmation for an exact current Lattix plan. Poll operation_get. No native or Contextory approval is fabricated.",
    schema: z.object({ planId: uuid }),
  },
  lattix_operation_get: {
    description:
      "Read a bundled Lattix operation's planned, review, running, done, declined or failed state. Editor-only operations require their originating editor window.",
    schema: z.object({ planId: uuid }),
  },
} as const;
