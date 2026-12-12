import type { Entity, Provider } from "../contracts/model";

export interface ApprovalGate {
  blocked: boolean;
  pending: number;
  items: { id: string; specId?: string; title: string }[];
  reason: string;
  nativeQuestionRequired?: boolean;
  nativeOwner?: boolean;
  siblingAgent?: boolean;
  feedbackPending?: boolean;
}

export interface NativeApprovalScope {
  provider: Provider;
  nativeSession: string;
  agentScope: string;
  identityVerified: boolean;
}

function proposalOwner(pending: Entity) {
  return pending.data.nativeApprovalOrigin as
    | { provider?: string; nativeSession?: string; agentScope?: string }
    | undefined;
}

// Exact tool identities only. A shell, browser or wrapper can write even when
// its name or arguments mention a read tool; unknown tools wait for review.
const recovery = new Set([
  "contextory_session_attach",
  "contextory_spec_lease",
  "contextory_finding_record",
  "contextory_evidence_record",
  "contextory_check_run",
  "contextory_check_skip",
  "contextory_hooks_rebuild",
  "contextory_catalog_change",
]);
const reads = new Set([
  "contextory_context_get",
  "contextory_workspace_get",
  "contextory_entity_get",
  "contextory_catalog_get",
  "contextory_search",
  "contextory_history_get",
  "contextory_code_context_get",
  "contextory_code_architecture_get",
  "contextory_code_path_get",
  "contextory_impact_get",
  "contextory_flow_trace",
  "contextory_flow_expand",
  "contextory_codebase_list",
  "contextory_usage_get",
  "contextory_version_get",
  "contextory_project_export",
  "contextory_report_export",
  "contextory_docs_get",
  "contextory_disk_usage_get",
  "contextory_request_queue_get",
  "contextory_request_queue_add",
  "contextory_lattix_get",
]);
export function approvalSafeTool(tool = "") {
  const name = tool.replace(/^mcp__[^\s]+__/, "");
  return (
    reads.has(name) ||
    recovery.has(name) ||
    /^(?:Read|Glob|Grep|LS|Search|View|List|read_file|list_directory|search_files|view_image|wait|sleep|request_user_input|request_user_input_async)$/.test(
      name,
    )
  );
}

export function approvalGate(
  pending: Entity[],
  event: string,
  tool?: string,
  scope?: NativeApprovalScope,
): ApprovalGate {
  const siblingAgent = Boolean(
    pending.length &&
      scope?.provider === "claude" &&
      scope.identityVerified &&
      scope.nativeSession !== "unknown" &&
      pending.every((proposal) => {
        const owner = proposalOwner(proposal);
        return (
          owner?.provider === scope.provider &&
          owner.nativeSession === scope.nativeSession &&
          typeof owner.agentScope === "string" &&
          owner.agentScope !== scope.agentScope
        );
      }),
  );
  const ownedPending = pending.filter((proposal) => {
    const owner = proposalOwner(proposal);
    return (
      scope?.provider === "claude" &&
      scope.identityVerified &&
      owner?.provider === scope.provider &&
      owner.nativeSession === scope.nativeSession &&
      owner.agentScope === scope.agentScope
    );
  });
  const nativeOwner = ownedPending.length > 0;
  const feedbackPending = ownedPending.some(
    (proposal) => proposal.state === "changes_requested",
  );
  const nativeQuestionRequired = Boolean(
    ownedPending.some((proposal) => proposal.state === "pending") &&
      (event === "Stop" || (event === "PreToolUse" && !approvalSafeTool(tool))),
  );
  const blocked =
    pending.length > 0 &&
    !siblingAgent &&
    (event === "Stop" || (event === "PreToolUse" && !approvalSafeTool(tool)));
  return {
    blocked,
    pending: pending.length,
    items: pending
      .slice(0, 20)
      .map((p) => ({ id: p.id, specId: p.parentId, title: p.title })),
    nativeQuestionRequired,
    nativeOwner,
    siblingAgent,
    feedbackPending,
    reason: pending.length
      ? `Approval required for ${pending.length} pending change(s): ${pending
          .slice(0, 10)
          .map((p) => p.id)
          .join(
            ", ",
          )}.${feedbackPending ? " The user provided review instructions for this proposal. Focus on addressing those instructions: inspect the relevant sources and checks, revise the same proposal and its explanation with contextory_catalog_change, and then ask a fresh approval question. Feedback is not approval; keep implementation blocked until the revised proposal is explicitly approved." : nativeQuestionRequired ? " Use AskUserQuestion now; Contextory will replace its input with the exact pending proposal and choices. Its built-in Other field must remain available for free-text review. If the user declines or the native question is unavailable, leave the proposal pending." : " Wait for the human decision in Contextory > Approvals. A changes_requested item contains human instructions: revise that proposal and its natural-language explanation with contextory_catalog_change, then wait again."} Do not implement the proposal, use another tool to perform it, or claim completion. Read context/catalog/history to check status; independent checks and lease renewal remain available. After rejection, preserve or restore the established behavior and validate it before continuing.`
      : "No pending change requires approval.",
  };
}

// PreToolUse uses the hosts' permission-decision envelope. Exit 2 is also
// emitted by the launcher for hosts that consume blocking stderr.
export function approvalOutput(
  provider: Provider,
  event: string,
  reason: string,
) {
  if (provider === "bob") return "";
  return (
    JSON.stringify(
      event === "PreToolUse"
        ? {
            hookSpecificOutput: {
              hookEventName: "PreToolUse",
              permissionDecision: "deny",
              permissionDecisionReason: reason,
            },
          }
        : { decision: "block", reason },
    ) + "\n"
  );
}

// Codex and Claude Code can resume an agent turn when a Stop hook returns a
// blocking decision. Other native clients have no verified resume contract.
export function approvalResumeOutput(provider: Provider, reason: string) {
  if (provider !== "codex" && provider !== "claude") return undefined;
  return JSON.stringify({ decision: "block", reason }) + "\n";
}
