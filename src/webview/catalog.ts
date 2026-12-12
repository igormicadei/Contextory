import { ui, tx } from "../i18n";
import type {
  ApprovalPolicy,
  CheckRecipe,
  CheckSkipPolicy,
  Entity,
  SourceRef,
} from "../contracts/model";
import { badge, button, escape, sourceButton } from "./html";

export type CatalogRecord = Entity & {
  freshness?: { state: string; changed: string[] };
  reviewBlocker?: string;
  delivery?: { state: string };
};
export interface CatalogFeedback {
  state: "pending" | "error" | "success";
  text: string;
  revision: number;
}
export interface CatalogPage {
  entries: number;
  approved: number;
  policyApproved?: number;
  observed: number;
  retired: number;
  pendingChanges: number;
  records: CatalogRecord[];
  proposals: CatalogRecord[];
  nextOffset: number | null;
  proposalsNextOffset: number | null;
  proposalsTotal?: number;
  total: number;
  inventory: {
    total: number;
    described: number;
    files: { path: string; described: boolean }[];
    nextOffset: number | null;
  };
}
function approvalPolicyToggle(policy: ApprovalPolicy) {
  return ui`<button type="button" data-action="approvalPolicy" role="switch" aria-checked="${policy.enabled}" aria-label="${tx("Let the agent decide on proposals")}" data-enabled="${!policy.enabled}" data-revision="${policy.revision}" class="automation-toggle"><span>${tx(policy.enabled ? "Turn off" : "Let the agent decide")}</span><span class="toggle-track" aria-hidden="true"></span></button>`;
}
function checkSkipPolicy(
  recipes: CheckRecipe[],
  policy: CheckSkipPolicy,
) {
  const tests = recipes.filter((recipe) => recipe.category === "test");
  const allowed = new Set(policy.allowedRecipeIds);
  return ui`<section class="approval-policy check-skip-policy" aria-label="Optional test check skips">
    <div class="section-heading"><h2>${tx("Optional test check skips")}</h2></div>
    <p>${tx("Off by default. Allow only the exact test recipes you have reviewed. Documentation, security, integrity, migration, release and storage checks cannot be skipped. A skipped check is logged as a waiver, never as a pass.")}</p>
    ${tests.length ? ui`<ul class="check-skip-list">${tests.map((recipe) => {
      const enabled = allowed.has(recipe.id);
      const command = [recipe.executable, ...recipe.args].join(" ");
      return ui`<li><div><strong>${escape(recipe.name)}</strong><small><code>${escape(recipe.id)}</code> · <code>${escape(command)}</code></small></div>${button("checkSkipRecipe", enabled ? tx("Disable skip") : tx("Allow agent to skip"), `data-id="${escape(recipe.id)}" data-enabled="${!enabled}" data-revision="${policy.revision}"`, "small")}</li>`;
    }).join("")}</ul>` : ui`<p class="muted">${tx("No test recipes are currently configured. Set category to test on a check recipe before it can appear here.")}</p>`}
    ${policy.staleRecipeIds.length ? ui`<p class="notice">${tx("Inactive permissions for changed or removed recipes:")} ${escape(policy.staleRecipeIds.join(", "))}. ${tx("They no longer allow a skip and can be cleared here.")}</p>${button("clearStaleCheckSkips", tx("Clear inactive permissions"), `data-revision="${policy.revision}"`, "small")}` : ""}
  </section>`;
}
function definition(value: unknown) {
  const content = value as {
    category: string;
    title: string;
    description: string;
    sources: SourceRef[];
    tests: SourceRef[];
    testGap?: string;
    ui?: Record<string, string>;
  };
  return ui`<h3>${escape(content.title)}</h3><p>${escape(tx(content.category))} &middot; ${escape(content.description)}</p>${
    content.ui
      ? ui`<dl>${Object.entries(content.ui)
          .map(
            ([key, value]) =>
              ui`<dt>${escape(tx(key))}</dt><dd>${escape(value)}</dd>`,
          )
          .join("")}</dl>`
      : ""
  }<p>Sources: ${content.sources.map(sourceButton).join(" ")}</p><p>Tests: ${content.tests.map(sourceButton).join(" ") || escape(content.testGap || tx("No test references recorded for this file."))}</p>`;
}
function feedback(value?: CatalogFeedback) {
  return value
    ? ui`<p class="catalog-feedback ${value.state}" role="${value.state === "error" ? "alert" : "status"}">${escape(value.text)}</p>`
    : "";
}
function review(
  record: CatalogRecord,
  drafts: Record<string, string>,
  status?: CatalogFeedback,
) {
  const waiting =
    status?.state === "pending" ||
    (status?.state === "success" && status.revision === record.revision);
  const needsSnapshot =
    record.data.action !== "retire" &&
    ["stale", "unknown"].includes(record.freshness?.state ?? "");
  const action = (value: string, disabled: boolean) =>
    `data-id="${record.id}" data-revision="${record.revision}" data-review="${value}" ${disabled ? "disabled" : ""}`;
  return ui`<section class="catalog-review" aria-label="Review ${escape(record.title)}">
    ${needsSnapshot ? ui`<div class="catalog-source-warning"><strong>Sources unavailable</strong><p>Source snapshots refresh automatically. Ask the agent to restore missing files or correct their references before approval.</p>${record.freshness?.changed.map((path) => sourceButton({ path })).join(" ") ?? ""}</div>` : ""}
    ${record.reviewBlocker ? ui`<p class="catalog-feedback error" role="alert">${escape(record.reviewBlocker)}</p>` : ""}
    ${feedback(status)}
    ${record.delivery ? ui`<p class="muted" role="status">${escape(record.delivery.state === "offered" ? tx("Response sent to the conversation hook; agent execution is not confirmed.") : record.delivery.state === "queued" ? tx("Response queued for the linked conversation.") : tx("Resume the agent and ask it to read this item's feedback."))}</p>` : ""}
    <div class="detail-actions">${button("catalogReview", tx("Approve"), action("approve", Boolean(waiting || needsSnapshot || record.reviewBlocker || record.state === "changes_requested")), "primary")}${button("catalogReview", tx("Reject"), action("reject", Boolean(waiting)))}</div>
    <label>Instructions for the agent<textarea name="catalogReason-${record.id}" maxlength="12000" placeholder="Describe what should be updated before you decide" ${waiting ? "disabled" : ""}>${escape(drafts[`catalogReason-${record.id}`] ?? "")}</textarea></label>
    ${button("catalogReview", tx("Request changes"), action("feedback", Boolean(waiting)))}
    ${record.data.feedback ? ui`<p class="catalog-feedback" role="status">Update requested: ${escape((record.data.feedback as { reason: string }).reason)}</p>` : ""}
    ${conversationView(record)}
    </section>`;
}
function conversationView(record: CatalogRecord) {
  const origin = record.data.origin as
    | { provider: string; nativeSessionId?: string }
    | undefined;
  return origin?.nativeSessionId
    ? ui`<p class="muted">Conversation: ${escape(origin.provider)} · ${escape(origin.nativeSessionId)}</p>${button("openConversation", tx("Reopen conversation"), `data-id="${record.id}"`, "text-button")}<p class="muted">Responses return to this conversation through its next trusted hook. A stopped chat may need to be resumed.</p>`
    : ui`<p class="muted">No originating conversation is linked. Ask the agent to attach its exact native session before continuing.</p>`;
}
function recordView(
  r: CatalogRecord,
  drafts: Record<string, string>,
  status?: CatalogFeedback,
  allowReview = false,
) {
  const maintenance = r.data.maintenanceReview as
    | { actor: string; reason: string }
    | undefined;
  const policyApproval = r.data.policyApproval as
    | { actor: string; reason: string; policyRevision: number }
    | undefined;
  return ui`<article class="record" data-catalog-id="${r.id}">${badge(r.state)} ${badge(r.freshness?.state ?? "unknown")}<p>${escape(r.id)} &middot; revision ${r.revision}</p>${definition(r.data.content)}${maintenance ? ui`<p class="catalog-provenance">Implementation change auto-approved by ${escape(maintenance.actor)}: ${escape(maintenance.reason)}. Human reviews remain in the definition history. Change: ${escape(r.data.lastChangeId)}.</p>` : ""}${policyApproval ? ui`<p class="catalog-provenance">Agent/policy approved by ${escape(policyApproval.actor)} under policy revision ${policyApproval.policyRevision}: ${escape(policyApproval.reason)}. This is not a human approval. Change: ${escape(r.data.lastChangeId)}.</p>` : ""}${allowReview && r.state === "observed" ? review(r, drafts, status) : feedback(status)}${button("history", tx("Definition history"), `data-id="${r.id}"`, "text-button")}${button("impact", tx("Relationships"), `data-id="${r.id}"`, "text-button")}</article>`;
}
export type ApprovalsPage = Omit<CatalogPage, "inventory">;

function proposalView(
  p: CatalogRecord,
  drafts: Record<string, string>,
  status?: CatalogFeedback,
) {
  const effect =
    p.data.impact === "process"
      ? tx("Affects process rules.")
      : p.data.impact === "outcome"
        ? tx("May change results or behavior.")
        : tx("Review the effect on existing behavior.");
  const content = p.data.content as {
    title: string;
    description: string;
    sources: SourceRef[];
  };
  const explanation = p.data.explanation as
    | { change: string; approvalReason: string; behavior: string }
    | undefined;
  return ui`<article class="record" data-catalog-id="${p.id}"><h2>${escape(content.title)}</h2><p>Implementation is waiting for this decision. ${effect}</p><h3>What is changing</h3><p>${escape(explanation?.change ?? content.description)}</p><h3>Why your approval is needed</h3><p>${escape(explanation?.approvalReason ?? p.data.reason)}</p><h3>Effect on application behavior</h3><p>${escape(explanation?.behavior ?? tx("The agent has not explained the behavioral effect yet. You can request an update before deciding."))}</p><p class="muted">Sources are refreshed automatically.</p>${content.sources.map(sourceButton).join(" ")}${review(p, drafts, status)}${button("history", tx("Definition history"), `data-id="${p.id}"`, "text-button")}</article>`;
}
function pagination(offset: number, next: boolean) {
  return ui`<div class="detail-actions">${offset ? button("catalogPrevious", tx("Previous page")) : ""}${next ? button("catalogNext", tx("Next page")) : ""}</div>`;
}
export function approvalsView(
  page: ApprovalsPage | undefined,
  drafts: Record<string, string>,
  offset: number,
  statuses: Record<string, CatalogFeedback> = {},
  policy: ApprovalPolicy = { enabled: false, revision: 0 },
  recipes: CheckRecipe[] = [],
  skipPolicy: CheckSkipPolicy = {
    revision: 0,
    allowedRecipeIds: [],
    staleRecipeIds: [],
  },
) {
  const baselines = page?.records.filter((r) => r.state === "observed") ?? [];
  const proposals = page?.proposals ?? [];
  return ui`<section class="approvals-view"><div class="section-heading"><h1>Approvals</h1>${button("catalogRefresh", tx("Refresh"), "", "small")}</div><p>Review the changes that need your decision.</p><section class="approval-policy" aria-label="Agent approval policy"><div class="section-heading"><h2>${tx("Agent auto-approval")}</h2>${approvalPolicyToggle(policy)}</div><p>${policy.enabled ? tx("The agent can approve new proposals. Contextory records each decision as agent/policy approved, never as a human approval. User feedback still requires the agent to revise and ask again.") : tx("Off by default. Pending proposals wait for a human decision. Turn this on only when you want the agent to decide; Contextory will keep the proposal and approval history.")}</p></section>${checkSkipPolicy(recipes, skipPolicy)}${
    !page
      ? ui('<p role="status">Loading pending approvals...</p>')
      : ui`<p class="approval-summary">${page.pendingChanges} ${page.pendingChanges === 1 ? tx("change") : tx("changes")} awaiting approval</p>${
          !proposals.length
            ? ui`<div class="empty"><h2>No pending approvals</h2><p>You are up to date. Browse definitions and source coverage in Knowledge.</p>${button("openTool", tx("Open Knowledge"), 'data-tool="catalog"')}</div>`
            : ui`<h2>Pending changes</h2>${proposals.map((p) => proposalView(p, drafts, statuses[p.id])).join("")}`
        }${baselines.length ? ui`<details class="baseline-review" ${drafts.baselineReviewOpen === "true" ? "open" : ""}><summary>Optional baseline review</summary><p>These observations are documented and indexed. Reviewing them establishes approved behavior; they do not block implementation or completion.</p>${baselines.map((r) => recordView(r, drafts, statuses[r.id], true)).join("")}</details>` : ""}${pagination(offset, page.nextOffset !== null || page.proposalsNextOffset !== null)}`
  }</section>`;
}
export function catalogView(
  page: CatalogPage | undefined,
  drafts: Record<string, string>,
  offset: number,
  filtersOpenByDefault: boolean,
) {
  return ui`<section class="catalog-view"><div class="section-heading"><h1>Project knowledge</h1><div class="detail-actions">${button("openApprovals", tx("Open Approvals"), "", "small")}${button("catalogRefresh", tx("Refresh"), "", "small")}</div></div><div class="knowledge-layout"><aside class="knowledge-filters tool-rail"><details class="catalog-search" ${(drafts.catalogSearchOpen ?? String(filtersOpenByDefault)) === "true" ? "open" : ""}><summary>Find definitions & coverage</summary><form id="catalog-form"><label>Find a definition<input name="catalogQuery" value="${escape(drafts.catalogQuery ?? "")}"></label><label>File or directory<input name="catalogPath" value="${escape(drafts.catalogPath ?? "")}"></label><label>Category<select name="catalogCategory">${[
    ["", tx("All categories")],
    ["file", tx("Files")],
    ["rule", tx("Rules")],
    ["feature", tx("Features")],
    ["ui", tx("Interface")],
  ]
    .map(
      ([v, label]) =>
        ui`<option value="${v}" ${drafts.catalogCategory === v ? "selected" : ""}>${label}</option>`,
    )
    .join(
      "",
    )}</select></label><button type="submit">Search knowledge</button></form></details>${page ? ui`<details class="catalog-inventory"><summary>Source coverage & file inventory</summary><p>${page.inventory.described} of ${page.inventory.total} files have a catalog entry in this path scope. Generated descriptions still need semantic review.</p><ul>${page.inventory.files.map((f) => ui`<li>${sourceButton({ path: f.path })} &middot; ${f.described ? "indexed" : "description missing"}</li>`).join("")}</ul></details>` : ""}</aside><section class="knowledge-results">${
    !page
      ? ui('<p role="status">Loading project knowledge...</p>')
      : ui`<p>${page.entries} entries &middot; ${page.approved} human-approved &middot; ${page.policyApproved ?? 0} agent/policy approved &middot; ${page.observed} observed &middot; ${page.retired} retired.</p><p class="muted">Test references describe intended validation. Execution evidence remains in the specification. File counts do not prove complete rule or interface coverage.</p><h2>Definitions</h2><div class="knowledge-definitions">${page.records.map((r) => recordView(r, drafts)).join("") || ui("<p>No definitions match.</p>")}</div>${pagination(offset, page.nextOffset !== null || page.inventory.nextOffset !== null)}`
  }</section></div></section>`;
}
