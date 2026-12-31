import type { Dashboard, Entity } from "../contracts/model";
import { tx, ui } from "../i18n";
import { button, escape } from "./html";
import { requestWorkProgress } from "./progress";

export function dailyWorkView(options: {
  requests: Entity[];
  entities: Entity[];
  checks: Dashboard["checks"];
  composer: string;
  queue: string;
  expanded: boolean;
  completedRequests: number;
}) {
  const rows = options.requests.map((r) =>
    requestWorkProgress(r, options.entities, options.checks),
  );
  const rank = (row: (typeof rows)[number]) =>
    row.active ? 0 : row.blocked.length ? 1 : row.phase === "Finishing" ? 2 : 3;
  rows.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      b.request.updatedAt.localeCompare(a.request.updatedAt),
  );
  const total = rows.reduce((n, r) => n + r.steps.length, 0);
  const done = rows.reduce((n, r) => n + r.done, 0);
  const active = rows.reduce((n, r) => n + r.active, 0);
  const remaining = total - done - active;
  const unplanned = rows.filter((r) => r.steps.length === 0).length;
  const currentRow =
    rows.find((r) => r.current && r.active) ?? rows.find((r) => r.current);
  const current = currentRow?.current;
  const visible = options.expanded ? rows : rows.slice(0, 5);
  const attention = rows.flatMap((row) =>
    row.blocked.map((step) => ({ row, step })),
  );
  return ui`<div class="daily-work">
    <section class="daily-summary" aria-label="Work overview">
      <div class="section-heading"><div><h1>Your work</h1><p class="muted">Across ${rows.length} open requests</p></div><div class="daily-actions">${button("newRequest", tx("+ New request"), "", "primary")}${button("showProjects", tx("Projects"), "", "small")}</div></div>
      ${total ? ui`<p class="daily-completion"><strong>${done} / ${total}</strong> planned steps complete</p><progress class="daily-progress" max="${total}" value="${done}" aria-label="Planned steps complete"></progress><div class="daily-counts"><span><strong>${done}</strong> Done</span><span><strong>${active}</strong> In progress</span><span><strong>${remaining}</strong> Left</span></div>` : ui`<p>No planned steps yet.</p><p class="muted">Queue a request or ask your agent to plan the next steps.</p>`}
      ${unplanned ? ui`<p class="daily-note">${unplanned} requests still need a plan</p>` : ""}
    </section>
    ${options.composer}
    <div class="daily-main">
      <div class="daily-focus">
        ${current && currentRow ? ui`<section class="daily-current" aria-label="Current specification"><div class="section-heading"><h2>Happening now</h2><span class="daily-phase">${escape(current.progress.phase)}</span></div><p class="daily-parent" title="${escape(currentRow.request.title)}">${escape(currentRow.request.title)}</p><h3>${escape(current.spec.title)}</h3><p class="daily-verification">${current.progress.covered} / ${current.progress.criteria.length} criteria verified${current.progress.waived ? ui` · ${current.progress.waived} waived` : ""}</p>${current.progress.running.length ? ui`<p class="daily-note">Checking: ${escape(current.progress.running[0].name)}</p>` : ""}${button("select", tx("Open work details →"), `data-id="${escape(current.spec.id)}"`, "text-button")}</section>` : ui`<section class="daily-current"><h2>${rows.length ? tx("Ready for the next step") : tx("Your queue is clear.")}</h2><p class="muted">${rows.some((r) => r.phase === "Finishing") ? tx("Planned steps are complete; request closure is still pending.") : tx("Queue a request or ask your agent to plan the next steps.")}</p></section>`}
        ${
          attention.length
            ? ui`<section class="daily-attention" aria-label="Work needing attention"><h2>Needs attention</h2>${attention
                .slice(0, 3)
                .map(
                  ({ row, step }) =>
                    ui`<button class="daily-blocker" data-action="select" data-id="${escape(step.progress.blockers[0]?.id ?? step.spec.id)}"><strong>${escape(step.progress.blockers[0]?.title ?? step.spec.title)}</strong><span>${escape(row.request.title)} →</span></button>`,
                )
                .join(
                  "",
                )}${attention.length > 3 ? ui`<p>${attention.length - 3} more blocked steps are shown in the requests below.</p>` : ""}</section>`
            : ""
        }
        ${options.queue}
      </div>
      <section class="daily-requests"><div class="section-heading"><h2 id="work-heading">Requests in progress</h2>${button("navigate", tx("All requests"), 'data-screen="requests"', "text-button")}</div>
        <div class="work-list" data-scroll="work" role="region" aria-labelledby="work-heading" tabindex="0">${visible.map((row) => ui`<button class="work-row daily-request" data-action="select" data-id="${escape(row.request.id)}"><div><strong title="${escape(row.request.title)}">${escape(row.request.title)}</strong><small>${row.steps.length ? ui`${row.done} / ${row.steps.length} steps complete` : tx("No planned steps yet.")}${row.active ? ui` · ${row.active} active` : ""}${row.remaining ? ui` · ${row.remaining} left` : ""}</small>${row.phase === "Finishing" ? ui`<small>Steps complete · request closure pending</small>` : ""}${row.cancelled || row.waived ? ui`<small>${row.cancelled} canceled · ${row.waived} completed with waivers</small>` : ""}</div><span class="daily-phase" data-phase="${row.phase}">${escape(tx(row.phase))}</span></button>`).join("") || ui`<p class="muted">Your queue is clear.</p>`}</div>
        ${rows.length > 5 ? button("expandWork", options.expanded ? tx("Show fewer requests") : ui`Show all ${rows.length} requests`, `aria-expanded="${options.expanded}"`, "text-button") : ""}
        ${options.completedRequests ? ui`<p class="daily-note">${options.completedRequests} completed requests</p>${button("navigate", tx("View history and details"), 'data-screen="requests"', "text-button")}` : ""}
      </section>
    </div>
    <div class="daily-layout-help">${button("restoreSidebar", tx("Keep Projects and Work together"), "", "text-button")}</div>
  </div>`;
}
