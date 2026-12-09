import { maxRequestPrompt, type RequestDraft } from "../contracts/intake";
import type { Entity } from "../contracts/model";
import { tx, ui } from "../i18n";
import { button, escape } from "./html";

export function requestQueueView(
  entries: Entity[],
  prompt: string,
  submitting: boolean,
  error: string,
) {
  const rows = entries.map((entry) => {
    const draft = entry.data.draft as RequestDraft | undefined;
    const status =
      entry.state === "ready"
        ? tx("Ready")
        : entry.state === "failed"
          ? tx("Drafting needs a retry")
          : tx("Drafting request…");
    const id = `data-id="${escape(entry.id)}"`;
    return ui`<details class="request-brief">
      <summary>${escape(entry.title)} · ${escape(status)}</summary>
      ${draft ? `<p>${escape(draft.description)}</p><ul>${draft.criteria.map((criterion) => `<li>${escape(criterion)}</li>`).join("")}</ul>` : ""}
      <p>${escape(entry.data.original)}</p>
      ${entry.data.error ? `<p class="notice">${escape(entry.data.error)}</p>` : ""}
      <div class="detail-actions">${entry.state === "failed" ? button("retryIntake", tx("Retry draft"), id) : ""}
      ${button("discardIntake", tx("Remove from queue"), id)}</div>
    </details>`;
  });
  return ui`<section class="agent-runs" aria-labelledby="request-intake-heading">
    <header class="section-heading"><div><h2 id="request-intake-heading">Request queue</h2>
      <p>Prepare a separate request while your agent works.</p></div></header>
    <form id="intake-form" class="agent-composer">
      <label for="intake-prompt">Request for later</label>
      <textarea id="intake-prompt" name="intakePrompt" rows="3" maxlength="${maxRequestPrompt}" required ${submitting ? "disabled" : ""}>${escape(prompt)}</textarea>
      <div class="detail-actions"><button type="submit" class="primary" ${submitting ? "disabled" : ""}>Queue request</button></div>
    </form>
    ${error ? `<p class="notice" role="alert">${escape(error)}</p>` : ""}
    ${rows.join("")}
  </section>`;
}
