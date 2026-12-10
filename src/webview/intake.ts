import type { RequestDraft } from "../contracts/intake";
import type { Entity } from "../contracts/model";
import { tx, ui } from "../i18n";
import { button, escape } from "./html";

export function requestQueueView(entries: Entity[], error: string) {
  const rows = entries.map((entry) => {
    const draft = entry.data.draft as RequestDraft | undefined;
    const status =
      entry.state === "ready"
        ? tx("Ready")
        : entry.state === "failed"
          ? tx("Drafting needs a retry")
          : entry.data.worker
            ? tx("Drafting request…")
            : tx("Waiting for a model");
    const id = `data-id="${escape(entry.id)}"`;
    return ui`<details class="request-brief">
      <summary>${escape(entry.title)} · ${escape(status)}</summary>
      ${draft ? `<p>${escape(draft.description)}</p><ul>${draft.criteria.map((criterion) => `<li>${escape(criterion)}</li>`).join("")}</ul>` : ""}
      <p>${escape(entry.data.original)}</p>
      ${entry.data.error ? `<p class="notice">${escape(entry.data.error)}</p>` : ""}
      <div class="detail-actions">${entry.state === "failed" ? button("retryIntake", tx("Retry draft"), id) : ""}
      ${entry.state === "ready" ? button("copyIntake", tx("Copy pickup prompt"), id) : ""}
      ${button("discardIntake", tx("Remove from queue"), id)}</div>
    </details>`;
  });
  return ui`<section class="record" aria-labelledby="request-intake-heading">
    <h2 id="request-intake-heading">Request queue</h2>
    ${error ? `<p class="notice" role="alert">${escape(error)}</p>` : ""}
    ${rows.join("") || ui('<p class="muted">Your queue is clear.</p>')}
  </section>`;
}
