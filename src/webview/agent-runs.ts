import { tx, ui } from "../i18n";
import { maxAgentPrompt, type AgentRun } from "../providers/interaction/types";
import { clients, nativeClientIds } from "../providers/clients";
import { button, escape } from "./html";

const statuses = {
  starting: "Starting agent…",
  running: "Agent is working…",
  stopping: "Stopping agent…",
  ready: "Ready for a follow-up",
  stopped: "Conversation stopped",
  failed: "Conversation ended",
} as const;

export function agentRunsView(
  run: AgentRun | undefined,
  drafts: Record<string, string>,
  error: string,
  submitting: boolean,
) {
  const provider = run?.provider ?? drafts.agentProvider ?? "codex";
  const busy =
    run?.status === "starting" ||
    run?.status === "running" ||
    run?.status === "stopping";
  const canSend = !run || run.status === "ready";
  return ui`<section class="agent-runs" aria-labelledby="agents-heading">
    <header class="section-heading">
      <div><h1 id="agents-heading">Agents</h1><p>Start a conversation in the selected project.</p></div>
      ${run && !busy ? button("agentReset", tx("New conversation")) : ""}
    </header>
    <div class="agent-transcript" data-scroll="agentTranscript" role="region" aria-label="Agent conversation" tabindex="0">
      ${
        run?.messages
          .filter(({ text }) => text)
          .map(
            ({ role, text }) =>
              ui`<article class="agent-message" data-role="${role}"><h2>${escape(role === "user" ? tx("You") : clients[run.provider].label)}</h2><p>${escape(text)}</p></article>`,
          )
          .join("") ||
        ui`<p class="muted">Choose an agent and describe what you want it to do.</p>`
      }
    </div>
    <div class="agent-permissions">
      ${run?.permissions.map(({ id, title, detail }) => ui`<article class="agent-permission"><h2>Permission requested</h2><strong>${escape(title)}</strong>${detail ? `<pre>${escape(detail)}</pre>` : ""}<div class="detail-actions">${button("agentPermission", tx("Allow once"), `data-id="${escape(id)}" data-allow="true"`)}${button("agentPermission", tx("Deny"), `data-id="${escape(id)}"`)}</div></article>`).join("") ?? ""}
    </div>
    <div role="status" class="agent-status">${run ? escape(tx(statuses[run.status])) : ""}</div>
    ${error || run?.error ? `<p class="notice" role="alert">${escape(error || run?.error)}</p>` : ""}
    <form id="agent-form" class="agent-composer">
      <label for="agent-provider">Agent</label>
      <select id="agent-provider" name="agentProvider" ${run || submitting ? "disabled" : ""}>${nativeClientIds.map((id) => `<option value="${id}" ${id === provider ? "selected" : ""}>${escape(clients[id].label)}</option>`).join("")}</select>
      <label for="agent-prompt">Prompt</label>
      <textarea id="agent-prompt" name="agentPrompt" rows="4" required maxlength="${maxAgentPrompt}" ${!canSend || submitting ? "disabled" : ""}>${escape(drafts.agentPrompt ?? "")}</textarea>
      <div class="detail-actions">${busy ? button("agentStop", tx("Stop conversation"), run.status === "stopping" ? "disabled" : "") : ui`<button type="submit" class="primary" ${!canSend || submitting ? "disabled" : ""}>${run ? tx("Send follow-up") : tx("Send prompt")}</button>`}</div>
    </form>
  </section>`;
}
