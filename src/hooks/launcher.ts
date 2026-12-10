import { setTimeout as pause } from "node:timers/promises";
import { rpc } from "../service/rpc";
import { normalizeHook } from "./observation";
import type { Provider } from "../contracts/model";
import { clients } from "../providers/clients";
import {
  maxRequestPrompt,
  queueDirective,
  queuePickup,
} from "../contracts/intake";
import { completionNote, retrievalReminder } from "../agents/instructions";
import { contentLanguageInstruction, normalizeLanguage } from "../i18n";
import { reviewInstruction } from "../core/conversations";
import { waitForReview, type ReviewBrief } from "./review-wait";
import {
  approvalOutput,
  approvalResumeOutput,
  approvalSafeTool,
} from "./approval";
const provider = process.argv[3] as Provider;
let event = "unknown";
let tool: string | undefined;
function block(reason: string) {
  process.stdout.write(approvalOutput(provider, event, reason));
  process.stderr.write(reason + "\n");
  process.exitCode = 2;
}
let input = "";
for await (const part of process.stdin) {
  input += part;
  if (input.length > 1024 * 1024) {
    process.stderr.write(
      "Contextory hook payload exceeds 1 MiB; approval status could not be checked.\n",
    );
    process.exit(2);
  }
}
async function run() {
  try {
    const raw = JSON.parse(input) as Record<string, unknown>;
    const observation = normalizeHook(raw, provider);
    event = observation.event;
    tool = observation.tool;
    const directive =
      event === "UserPromptSubmit" ? queueDirective(raw.prompt) : undefined;
    if (
      directive?.kind === "add-queue" &&
      (provider === "codex" || provider === "claude")
    ) {
      let reason =
        "Contextory could not save the request. Reconnect the project and retry or use Requests.";
      if (!directive.body || directive.body.length > maxRequestPrompt)
        reason = `Provide 1 to ${maxRequestPrompt} characters after $add-queue.`;
      else {
        const result = await rpc<ReviewBrief>(
          process.argv[2],
          "hook",
          { ...observation, intakeCommand: raw.prompt },
          3000,
        ).catch(() => undefined);
        if (result?.intakeAccepted)
          reason = `Queued in Contextory (${result.intakeAccepted}).`;
      }
      process.stdout.write(
        JSON.stringify({ decision: "block", reason }) + "\n",
      );
      return;
    }
    const observe = () =>
      rpc<ReviewBrief>(process.argv[2], "hook", observation, 3000);
    let brief = await observe();
    if ((event === "Stop" || event === "PreToolUse") && !brief.approvalGate)
      throw new Error(
        "Approval gate contract unavailable; reload the service/runtime together.",
      );
    if (
      event === "PreToolUse" &&
      provider === "claude" &&
      tool === "AskUserQuestion" &&
      brief.approvalPrompt
    ) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "allow",
            updatedInput: {
              // Claude Code appends its built-in Other free-text field when choices exist.
              questions: [
                {
                  question: brief.approvalPrompt.question,
                  header: brief.approvalPrompt.header,
                  options: brief.approvalPrompt.options,
                  multiSelect: false,
                },
              ],
            },
          },
        }) + "\n",
      );
      return;
    }
    if (
      event === "PreToolUse" &&
      provider === "claude" &&
      brief.nativePermit &&
      raw.tool_input &&
      typeof raw.tool_input === "object" &&
      !Array.isArray(raw.tool_input)
    ) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "allow",
            updatedInput: {
              ...(raw.tool_input as Record<string, unknown>),
              __contextoryNativePermit: brief.nativePermit,
            },
          },
        }) + "\n",
      );
      return;
    }
    if (brief.nativeApprovalInstruction && event === "PostToolUse") {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PostToolUse",
            additionalContext: brief.nativeApprovalInstruction,
          },
        }) + "\n",
      );
      return;
    }
    if (brief.approvalGate?.blocked) {
      const configured = Number(
        process.env.CONTEXTORY_REVIEW_WAIT_MS ?? 240000,
      );
      const attempts = Number.isFinite(configured)
        ? Math.max(0, Math.min(240, Math.floor(configured / 1000)))
        : 240;
      if (!brief.approvalGate.nativeOwner)
        brief = await waitForReview(brief, observe, undefined, attempts);
    }
    for (
      let remaining = 10;
      brief.draftingRequest && remaining > 0;
      remaining--
    ) {
      await pause(1000);
      brief = await observe();
      if (!brief.approvalGate)
        throw new Error(
          "Approval gate unavailable while waiting for request drafting.",
        );
    }
    const messages = brief.reviewMessages ?? [];
    const replies = reviewInstruction(messages, brief.uiLanguage);
    let reviewDelivered = false;
    if (
      brief.approvalGate?.blocked ||
      (messages.length &&
        ((event === "Stop" && messages.some((m) => m.action !== "approve")) ||
          (event === "PreToolUse" &&
            messages.some((m) => m.action !== "approve") &&
            !approvalSafeTool(tool))))
    ) {
      block(
        replies +
          "\n" +
          brief.approvalGate!.reason +
          "\n" +
          contentLanguageInstruction(normalizeLanguage(brief.uiLanguage)),
      );
      reviewDelivered = messages.length > 0;
    } else if (event === "Stop" && messages.length) {
      const output = approvalResumeOutput(
        provider,
        `${replies}\n${contentLanguageInstruction(normalizeLanguage(brief.uiLanguage))}`,
      );
      if (output !== undefined) {
        process.stdout.write(output);
        reviewDelivered = true;
      } else {
        process.stderr.write(
          "Contextory saved this decision for the exact originating session, but this client cannot resume from a Stop hook. Reopen or resume that session; the response remains queued for its next trusted hook.\n",
        );
      }
    } else if (event === "Stop" && brief.queuedRequest) {
      const { id } = brief.queuedRequest;
      const output = approvalResumeOutput(
        provider,
        `The current work is finished. ${queuePickup(id)} ${contentLanguageInstruction(normalizeLanguage(brief.uiLanguage))}`,
      );
      if (output) process.stdout.write(output);
    } else if (
      (messages.length > 0 ||
        [
          "SessionStart",
          "UserPromptSubmit",
          "PostCompact",
          "PreToolUse",
        ].includes(event)) &&
      (messages.length > 0 || !observation.tool?.includes("contextory_"))
    ) {
      const routing =
        directive?.kind === "priority"
          ? "The user's priority prefix directs this message to the current conversation. Handle the message here under the normal permission and review rules."
          : "Treat related messages as steering. Only queue clearly separate user requests through contextory_request_queue_add with the current spec lease.";
      const context = `${replies}\nContextory companion: ${contentLanguageInstruction(normalizeLanguage(brief.uiLanguage))} ${retrievalReminder} ${completionNote} ${event === "UserPromptSubmit" ? routing : ""}\nCurrent tracked specs: ${JSON.stringify(
        (brief.specs ?? []).map((s: unknown) => {
          const spec = s as { id: string; title: string; state: string };
          return { id: spec.id, title: spec.title, state: spec.state };
        }),
      ).slice(
        0,
        4000,
      )}\nUse contextory_context_get for current contracts and configured checks.${observation.nativeSession !== "unknown" ? ` When attaching this session, use nativeSessionId=${JSON.stringify(observation.nativeSession)} so native model/usage observations can be correlated with leased specs.` : ""} This reminder grants no permissions.`;
      if (clients[provider].contextFormat === "plain")
        process.stdout.write(context + "\n");
      else {
        process.stdout.write(
          JSON.stringify({
            hookSpecificOutput: {
              hookEventName: event,
              additionalContext: context,
            },
          }) + "\n",
        );
      }
      reviewDelivered = messages.length > 0;
    }
    if (messages.length && reviewDelivered) {
      await rpc(
        process.argv[2],
        "hook",
        { ...observation, reviewAck: messages.map((m) => m.id) },
        3000,
      ).catch(() => {});
    }
  } catch {
    if (
      event === "Stop" ||
      (event === "PreToolUse" && !approvalSafeTool(tool)) ||
      event === "unknown"
    )
      block(
        "Contextory approval status unavailable. Wait and restore the project service before implementation or completion; read-only recovery tools remain available. No approval was granted.",
      );
    else
      process.stderr.write(
        "Contextory observation unavailable. Restore the project service to check approval status before implementation.\n",
      );
  }
}

void run();
