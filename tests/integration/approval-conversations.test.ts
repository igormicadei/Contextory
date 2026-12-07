import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { startService } from "../../src/service/server";
import { rpc } from "../../src/service/rpc";
import type { Entity } from "../../src/contracts/model";
import { application, claimed, fixture, human, operationId } from "../helpers";
import { reviewMessages } from "../../src/core/conversations";
import { conversationRecovery } from "../../src/providers/conversations";
import { waitForReview } from "../../src/hooks/review-wait";
import { approvalGate, approvalResumeOutput } from "../../src/hooks/approval";
import { normalizeHook } from "../../src/hooks/observation";

const content = {
  category: "feature",
  title: "Greeting",
  description: "Return the configured greeting.",
  sources: [{ path: "main.ts" }],
  tests: [],
  testGap: "Fixture has no separate behavior test.",
};
const explanation = {
  change: "Change the greeting from 42 to 43.",
  approvalReason: "The returned result is an established contract.",
  behavior: "Callers receive 43 instead of 42.",
};

test("native approval normalization keeps only Claude proposal and structured answer fields", () => {
  const proposal = normalizeHook(
    {
      hook_event_name: "PostToolUse",
      session_id: "native-session",
      agent_id: "proposal-owner",
      cwd: "/project",
      tool_name: "mcp__contextory__contextory_catalog_change",
      tool_use_id: "proposal-call",
      tool_input: { secret: "INPUT_SECRET" },
      tool_response: {
        kind: "knowledge_change",
        id: "proposal-id",
        revision: 4,
        parentId: "spec-id",
        state: "pending",
        data: {
          targetId: "target-id",
          targetRevision: 2,
          description: "RESPONSE_SECRET",
        },
      },
    },
    "claude",
  );
  assert.equal(proposal.agentIdentityVerified, true);
  assert.deepEqual(proposal.nativeProposal, {
    id: "proposal-id",
    revision: 4,
    specId: "spec-id",
    targetId: "target-id",
    targetRevision: 2,
    state: "pending",
  });
  assert.doesNotMatch(JSON.stringify(proposal), /INPUT_SECRET|RESPONSE_SECRET/);

  const answer = normalizeHook(
    {
      hook_event_name: "PostToolUse",
      session_id: "native-session",
      agent_id: "proposal-owner",
      cwd: "/project",
      tool_name: "AskUserQuestion",
      tool_use_id: "question-call",
      tool_input: { secret: "QUESTION_SECRET" },
      tool_response: {
        answers: { "Exact approval question": "Keep 42 as the default." },
      },
    },
    "claude",
  );
  assert.deepEqual(answer.nativeAnswer, {
    question: "Exact approval question",
    answer: "Keep 42 as the default.",
  });
  assert.doesNotMatch(JSON.stringify(answer), /QUESTION_SECRET/);
  assert.equal(
    normalizeHook(
      {
        hook_event_name: "PostToolUse",
        session_id: "native-session",
        cwd: "/project",
        tool_name: "AskUserQuestion",
        tool_use_id: "question-call",
        tool_response: {
          answers: { "Exact approval question": "Forged Codex answer" },
        },
      },
      "codex",
    ).nativeAnswer,
    undefined,
  );
});

test("automatic snapshot bookkeeping does not invalidate an otherwise unchanged proposal target", async (t) => {
  const f = await application(t),
    w = await claimed(f.call);
  const lease = { specId: w.spec.id, leaseId: w.leaseId };
  const entry = (await f.call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "create",
    content,
    reason: "Baseline",
  })) as Entity;
  const proposal = (await f.call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "revise",
    id: entry.id,
    expectedRevision: 1,
    content,
    explanation,
    reason: "Review",
  })) as Entity;
  await writeFile(join(f.root, "main.ts"), "export const value = 43;\n");
  const page = (await f.call("contextory_catalog_get", {})) as {
    proposals: (Entity & { reviewBlocker?: string })[];
  };
  assert.equal(f.ledger.get(entry.id).revision, 2);
  assert.equal(page.proposals[0].reviewBlocker, undefined);
  await f.call(
    "contextory_catalog_review",
    {
      operationId: operationId(),
      id: proposal.id,
      expectedRevision: 2,
      action: "approve",
      reason: "",
    },
    human,
  );
  assert.equal(f.ledger.get(entry.id).state, "approved");
});

test("readable review snapshots refresh automatically without approval, comments or lost history", async (t) => {
  const f = await application(t),
    w = await claimed(f.call);
  const entry = (await f.call("contextory_catalog_change", {
    operationId: operationId(),
    specId: w.spec.id,
    leaseId: w.leaseId,
    action: "create",
    content,
    reason: "Record source behavior",
  })) as Entity;
  await writeFile(join(f.root, "main.ts"), "export const value = 43;\n");
  const page = (await f.call("contextory_catalog_get", {
    pendingOnly: true,
  })) as { records: (Entity & { freshness: { state: string } })[] };
  const refreshed = page.records[0];
  assert.equal(refreshed.revision, 2);
  assert.equal(refreshed.state, "observed");
  assert.equal(refreshed.freshness.state, "current");
  assert.deepEqual(refreshed.data.content, entry.data.content);
  assert.deepEqual(
    f.ledger.get(entry.id, 1).data.fingerprints,
    entry.data.fingerprints,
  );
  assert.equal(refreshed.data.review, undefined);
  await f.call("contextory_catalog_get", {});
  assert.equal(f.ledger.get(entry.id).revision, 2);
  const approved = (await f.call(
    "contextory_catalog_review",
    {
      operationId: operationId(),
      id: entry.id,
      expectedRevision: 2,
      action: "approve",
    },
    human,
  )) as Entity;
  assert.equal(approved.state, "approved");
});

test("automatic refresh preserves race, missing-source and native-review protections", async (t) => {
  const f = await application(t),
    w = await claimed(f.call);
  const entry = (await f.call("contextory_catalog_change", {
    operationId: operationId(),
    specId: w.spec.id,
    leaseId: w.leaseId,
    action: "create",
    content,
    reason: "Baseline",
  })) as Entity;
  await writeFile(join(f.root, "main.ts"), "export const value = 99;\n");
  await assert.rejects(
    f.call(
      "contextory_catalog_review",
      {
        operationId: operationId(),
        id: entry.id,
        expectedRevision: 1,
        action: "approve",
      },
      human,
    ),
    { code: "STALE_CATALOG" },
  );
  assert.equal(f.ledger.get(entry.id).revision, 2);
  await unlink(join(f.root, "main.ts"));
  await assert.rejects(
    f.call(
      "contextory_catalog_review",
      {
        operationId: operationId(),
        id: entry.id,
        expectedRevision: 2,
        action: "approve",
      },
      human,
    ),
    { code: "STALE_CATALOG" },
  );
  await assert.rejects(
    f.call("contextory_catalog_review", {
      operationId: operationId(),
      id: entry.id,
      expectedRevision: 2,
      action: "approve",
    }),
    { code: "FORBIDDEN" },
  );
});

test("feedback gates implementation, permits audited proposal updates and routes only to its exact conversation", async (t) => {
  const f = await application(t),
    w = await claimed(f.call);
  const lease = { specId: w.spec.id, leaseId: w.leaseId };
  const entry = (await f.call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "create",
    content,
    reason: "Baseline",
  })) as Entity;
  const proposal = (await f.call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "revise",
    id: entry.id,
    expectedRevision: 1,
    content: { ...content, description: "Return 43." },
    explanation,
    impact: "outcome",
    reason: "Changes output",
  })) as Entity;
  assert.equal(
    (proposal.data.origin as { nativeSessionId: string }).nativeSessionId,
    "native-session",
  );
  await assert.rejects(
    f.call(
      "contextory_catalog_review",
      {
        operationId: operationId(),
        id: proposal.id,
        expectedRevision: 1,
        action: "feedback",
      },
      human,
    ),
    { code: "INVALID_ARGUMENT" },
  );
  const response = {
    operationId: operationId(),
    id: proposal.id,
    expectedRevision: 1,
    action: "feedback",
    reason: "Keep 42 as the default; make 43 opt-in.",
  };
  const feedback = (await f.call(
    "contextory_catalog_review",
    response,
    human,
  )) as Entity;
  assert.deepEqual(
    await f.call("contextory_catalog_review", response, human),
    feedback,
  );
  assert.equal(feedback.state, "changes_requested");
  assert.deepEqual(f.ledger.get(proposal.id, 1).data.explanation, explanation);
  assert.equal(f.app.catalog.pending().length, 1);
  assert.equal(
    approvalGate(f.app.catalog.pending(), "PreToolUse", "Edit").blocked,
    true,
  );
  assert.equal(reviewMessages(f.ledger, "codex", "other-session").length, 0);
  assert.equal(reviewMessages(f.ledger, "claude", "native-session").length, 0);
  const raw = {
    id: operationId(),
    nativeSession: "native-session",
    cwd: f.root,
    event: "PreToolUse",
    tool: "Read",
  };
  const hook = await f.app.hook("codex", raw);
  assert.equal(hook.reviewMessages[0].instruction, response.reason);
  await f.app.hook("codex", {
    ...raw,
    nativeSession: "other-session",
    reviewAck: [response.operationId],
  });
  assert.equal(reviewMessages(f.ledger, "codex", "native-session").length, 1);
  await f.app.hook("codex", { ...raw, reviewAck: [response.operationId] });
  assert.equal(reviewMessages(f.ledger, "codex", "native-session").length, 0);
  const revised = (await f.call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "revise",
    id: proposal.id,
    expectedRevision: 2,
    content,
    explanation: {
      ...explanation,
      behavior: "42 remains the default; 43 is opt-in.",
    },
    reason: "Address user feedback",
    autoApprove: true,
    impact: "implementation",
    compatibility: "preserved",
  })) as Entity;
  assert.equal(revised.state, "pending");
  assert.equal(f.ledger.get(entry.id).revision, 1);
  const result = (await f.call(
    "contextory_catalog_review",
    {
      operationId: operationId(),
      id: proposal.id,
      expectedRevision: 3,
      action: "reject",
    },
    human,
  )) as { proposal: Entity };
  assert.equal(result.proposal.state, "rejected");
  assert.equal(f.app.catalog.pending().length, 0);
  assert.equal(
    reviewMessages(f.ledger, "codex", "native-session")[0].action,
    "reject",
  );
});

test("waiting hooks wake for responses and expiration never permits a blocked operation", async () => {
  const blocked = {
    approvalGate: { blocked: true, pending: 1, items: [], reason: "Wait" },
  };
  let polls = 0;
  const resumed = await waitForReview(
    blocked,
    async () => {
      polls++;
      return {
        approvalGate: { ...blocked.approvalGate, blocked: false, pending: 0 },
      };
    },
    async () => {},
    3,
  );
  assert.equal(polls, 1);
  assert.equal(resumed.approvalGate?.blocked, false);
  const expired = await waitForReview(
    blocked,
    async () => blocked,
    async () => {},
    2,
  );
  assert.equal(expired.approvalGate?.blocked, true);
});

test("a waiting Codex Stop hook resumes the exact session after Contextory UI approval", async (t) => {
  const f = await fixture(t);
  const service = await startService(f);
  f.cleanups.push(() => service.close());
  const call = (name: string, args: object) =>
    service.app.call(name, args, {
      id: "codex",
      provider: "codex",
      human: false,
    });
  const w = await claimed(call);
  const lease = { specId: w.spec.id, leaseId: w.leaseId };
  const entry = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "create",
    content,
    reason: "Baseline",
  })) as Entity;
  const proposal = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "revise",
    id: entry.id,
    expectedRevision: 1,
    content: { ...content, description: "Return 43 by default." },
    explanation,
    impact: "outcome",
    reason: "Change the default greeting.",
  })) as Entity;
  const child = spawn(
    process.execPath,
    [
      resolve("dist/contextory-hook.mjs"),
      join(f.storage, "codex-hook.json"),
      "codex",
    ],
    {
      windowsHide: true,
      env: { ...process.env, CONTEXTORY_REVIEW_WAIT_MS: "5000" },
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  t.after(() => {
    if (child.exitCode === null) child.kill();
  });
  let out = "";
  let err = "";
  child.stdout.on("data", (chunk) => (out += chunk));
  child.stderr.on("data", (chunk) => (err += chunk));
  const completion = new Promise<number | null>((resolveResult, reject) => {
    child.once("error", reject);
    child.once("close", resolveResult);
  });
  child.stdin.end(
    JSON.stringify({
      hook_event_name: "Stop",
      session_id: "native-session",
      cwd: f.root,
    }),
  );
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 200));
  assert.equal(child.exitCode, null);
  assert.equal(out, "");
  await service.app.call(
    "contextory_catalog_review",
    {
      operationId: operationId(),
      id: proposal.id,
      expectedRevision: 1,
      action: "approve",
    },
    human,
  );
  assert.equal(
    reviewMessages(service.app.ledger, "codex", "other-session").length,
    0,
  );
  const code = await completion;
  assert.equal(code, 0, err);
  const output = JSON.parse(out) as { decision: string; reason: string };
  assert.equal(output.decision, "block");
  assert.match(output.reason, /Contextory human response/);
  assert.match(output.reason, /approved/);
  assert.match(output.reason, /Continue now in this session/);
  assert.equal(
    reviewMessages(service.app.ledger, "codex", "native-session").length,
    0,
  );
  assert.equal(approvalResumeOutput("bob", "continue"), undefined);
});

test("an unsupported Bob Stop hook leaves the exact-session UI response queued", async (t) => {
  const f = await fixture(t);
  const service = await startService(f);
  f.cleanups.push(() => service.close());
  const bob = { id: "bob", provider: "bob", human: false } as const;
  const call = (name: string, args: object) =>
    service.app.call(name, args, bob);
  const w = await claimed(call);
  const lease = { specId: w.spec.id, leaseId: w.leaseId };
  const entry = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "create",
    content,
    reason: "Baseline",
  })) as Entity;
  const proposal = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "revise",
    id: entry.id,
    expectedRevision: 1,
    content: { ...content, description: "Return 43 by default." },
    explanation,
    impact: "outcome",
    reason: "Change the default greeting.",
  })) as Entity;
  const child = spawn(
    process.execPath,
    [resolve("dist/contextory-hook.mjs"), join(f.storage, "bob-hook.json"), "bob"],
    {
      windowsHide: true,
      env: { ...process.env, CONTEXTORY_REVIEW_WAIT_MS: "5000" },
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  t.after(() => {
    if (child.exitCode === null) child.kill();
  });
  let out = "";
  let err = "";
  child.stdout.on("data", (chunk) => (out += chunk));
  child.stderr.on("data", (chunk) => (err += chunk));
  const completion = new Promise<number | null>((resolveResult, reject) => {
    child.once("error", reject);
    child.once("close", resolveResult);
  });
  child.stdin.end(
    JSON.stringify({
      hook_event_name: "Stop",
      session_id: "native-session",
      cwd: f.root,
    }),
  );
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 200));
  await service.app.call(
    "contextory_catalog_review",
    {
      operationId: operationId(),
      id: proposal.id,
      expectedRevision: 1,
      action: "approve",
    },
    human,
  );
  assert.equal(await completion, 0, err);
  assert.equal(out, "");
  assert.match(err, /cannot resume from a Stop hook/);
  assert.equal(
    reviewMessages(service.app.ledger, "bob", "native-session").length,
    1,
  );
});

test("Claude Other feedback stays pending through focused revision and a fresh approval question", async (t) => {
  const f = await application(t);
  const claude = { id: "claude", provider: "claude", human: false } as const;
  const call = (name: string, args: object) => f.call(name, args, claude);
  const w = await claimed(call);
  const lease = { specId: w.spec.id, leaseId: w.leaseId };
  const entry = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "create",
    content,
    reason: "Baseline",
  })) as Entity;
  const proposal = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "revise",
    id: entry.id,
    expectedRevision: 1,
    content: { ...content, description: "Return 43 by default." },
    explanation,
    impact: "outcome",
    reason: "Change the default greeting.",
  })) as Entity;
  const hook = (
    event: string,
    tool: string,
    toolUseId: string,
    extra: Record<string, unknown> = {},
  ) =>
    normalizeHook(
      {
        hook_event_name: event,
        session_id: "native-session",
        cwd: f.root,
        agent_id: "proposal-owner",
        tool_name: tool,
        tool_use_id: toolUseId,
        ...extra,
      },
      "claude",
    );

  await f.app.hook(
    "claude",
    hook("PostToolUse", "contextory_catalog_change", "proposal-call", {
      tool_response: proposal,
    }),
  );
  const prompt = await f.app.hook(
    "claude",
    hook("PreToolUse", "AskUserQuestion", "cancelled-question", {
      tool_input: { questions: [{ question: "Untrusted model text?" }] },
    }),
  );
  assert.equal(prompt.approvalGate?.nativeQuestionRequired, true);
  assert.match(prompt.approvalPrompt?.question ?? "", /Other/);
  assert.match(prompt.approvalPrompt?.question ?? "", new RegExp(proposal.id));
  assert.deepEqual(
    prompt.approvalPrompt?.options.map((option) => option.label),
    ["Approve", "Reject"],
  );
  await f.app.hook(
    "claude",
    hook("PostToolUseFailure", "AskUserQuestion", "cancelled-question"),
  );
  assert.equal(f.ledger.get(proposal.id).state, "pending");

  const missingPrompt = await f.app.hook(
    "claude",
    hook("PreToolUse", "AskUserQuestion", "missing-answer-question"),
  );
  assert.equal(missingPrompt.approvalGate?.nativeQuestionRequired, true);
  await f.app.hook(
    "claude",
    hook("PostToolUse", "AskUserQuestion", "missing-answer-question", {
      tool_response: { answers: {} },
    }),
  );
  assert.equal(f.ledger.get(proposal.id).state, "pending");

  const feedbackPrompt = await f.app.hook(
    "claude",
    hook("PreToolUse", "AskUserQuestion", "feedback-question"),
  );
  const feedbackText = "Keep 42 as the default and make 43 opt-in.";
  const mismatched = await f.app.hook(
    "claude",
    hook("PostToolUse", "AskUserQuestion", "feedback-question", {
      tool_response: { answers: { "different question": feedbackText } },
    }),
  );
  assert.equal(mismatched.nativeApprovalInstruction, undefined);
  assert.equal(f.ledger.get(proposal.id).state, "pending");

  const answered = await f.app.hook(
    "claude",
    hook("PostToolUse", "AskUserQuestion", "feedback-question", {
      tool_response: {
        answers: { [feedbackPrompt.approvalPrompt!.question]: feedbackText },
      },
    }),
  );
  const changesRequested = f.ledger.get(proposal.id);
  assert.equal(changesRequested.state, "changes_requested");
  assert.match(answered.nativeApprovalInstruction ?? "", /Focus your work/);
  assert.match(
    answered.nativeApprovalInstruction ?? "",
    /fresh approval question/,
  );
  assert.equal(
    reviewMessages(f.ledger, "claude", "native-session", "proposal-owner")
      .length,
    1,
  );
  assert.equal(
    reviewMessages(f.ledger, "claude", "native-session", "sibling-agent")
      .length,
    0,
  );

  const feedbackGateHook = await f.app.hook(
    "claude",
    hook("PreToolUse", "Edit", "owner-edit"),
  );
  const feedbackGate = feedbackGateHook.approvalGate!;
  assert.equal(feedbackGate.blocked, true);
  assert.equal(feedbackGate.feedbackPending, true);
  assert.match(feedbackGate.reason, /Focus on addressing those instructions/);
  const siblingHook = await f.app.hook(
    "claude",
    hook("PreToolUse", "Edit", "sibling-edit", { agent_id: "sibling-agent" }),
  );
  const siblingGate = siblingHook.approvalGate;
  assert.equal(siblingGate?.blocked, false);
  assert.equal(siblingGate?.siblingAgent, true);
  assert.equal(siblingHook.reviewMessages.length, 0);

  const siblingRequest = {
    operationId: operationId(),
    action: "create",
    title: "Sibling task",
    description: "An unrelated agent request.",
  };
  const invalidPermit = await f.app.hook(
    "claude",
    hook("PreToolUse", "contextory_request_change", "sibling-request-1", {
      agent_id: "sibling-agent",
      tool_input: siblingRequest,
    }),
  );
  assert.ok(invalidPermit.nativePermit);
  await assert.rejects(
    f.app.call(
      "contextory_request_change",
      {
        ...siblingRequest,
        title: "Changed after the hook",
        __contextoryNativePermit: invalidPermit.nativePermit,
      },
      claude,
    ),
    { code: "APPROVAL_REQUIRED" },
  );
  const siblingRequestPermit = await f.app.hook(
    "claude",
    hook("PreToolUse", "contextory_request_change", "sibling-request-2", {
      agent_id: "sibling-agent",
      tool_input: siblingRequest,
    }),
  );
  const siblingCreated = (await f.app.call(
    "contextory_request_change",
    {
      ...siblingRequest,
      __contextoryNativePermit: siblingRequestPermit.nativePermit,
    },
    claude,
  )) as Entity;
  assert.equal(siblingCreated.title, siblingRequest.title);
  await assert.rejects(
    f.app.call(
      "contextory_request_change",
      {
        ...siblingRequest,
        operationId: operationId(),
        __contextoryNativePermit: siblingRequestPermit.nativePermit,
      },
      claude,
    ),
    { code: "APPROVAL_REQUIRED" },
  );

  await f.app.catalog.changeApprovalPolicy(true, 0, operationId(), human);
  const feedbackMessage = reviewMessages(
    f.ledger,
    "claude",
    "native-session",
    "proposal-owner",
  )[0];
  const ownerReminder = await f.app.hook(
    "claude",
    hook("PreToolUse", "contextory_catalog_change", "revision-call", {
      tool_input: { id: proposal.id },
    }),
  );
  assert.equal(ownerReminder.reviewMessages[0].action, "feedback");
  assert.equal(ownerReminder.approvalGate?.blocked, false);
  await f.app.hook("claude", {
    ...hook("PreToolUse", "contextory_catalog_change", "revision-call-ack"),
    reviewAck: [feedbackMessage.id],
  });

  const revised = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "revise",
    id: proposal.id,
    expectedRevision: changesRequested.revision,
    content: { ...content, description: "Return 42 by default; 43 is opt-in." },
    explanation: {
      ...explanation,
      change: "Keep 42 by default; make 43 opt-in.",
      behavior: "42 remains the default; 43 is opt-in.",
    },
    impact: "implementation",
    compatibility: "preserved",
    autoApprove: true,
    reason: "Address the requested default and opt-in behavior.",
  })) as Entity;
  assert.equal(revised.state, "pending");
  assert.equal(revised.data.policyDecision, undefined);
  await f.app.hook(
    "claude",
    hook("PostToolUse", "contextory_catalog_change", "revision-result", {
      tool_response: revised,
    }),
  );
  const freshPrompt = await f.app.hook(
    "claude",
    hook("PreToolUse", "AskUserQuestion", "fresh-question"),
  );
  assert.equal(
    freshPrompt.approvalPrompt?.question.includes(
      `revision ${revised.revision}`,
    ),
    true,
  );
  assert.match(
    freshPrompt.approvalPrompt?.question ?? "",
    /42 by default; make 43 opt-in/,
  );
  await f.app.hook(
    "claude",
    hook("PostToolUse", "AskUserQuestion", "fresh-question", {
      tool_response: {
        answers: { [freshPrompt.approvalPrompt!.question]: "Approve" },
      },
    }),
  );
  assert.equal(f.ledger.get(proposal.id).state, "approved");
  assert.equal(f.ledger.get(entry.id).state, "approved");
  assert.equal(
    (f.ledger.get(proposal.id).data.review as { mode: string }).mode,
    "human",
  );
  assert.equal(f.app.catalog.pending().length, 0);

  await f.app.hook(
    "claude",
    hook("PostToolUse", "AskUserQuestion", "fresh-question", {
      tool_response: {
        answers: { [freshPrompt.approvalPrompt!.question]: "Approve" },
      },
    }),
  );
  assert.equal(f.ledger.get(proposal.id).state, "approved");
});

test("conversation recovery is exact, project-bound and never interpolates shell instructions", () => {
  const origin = {
    projectId: "p",
    provider: "codex" as const,
    sessionId: "s",
    specId: "spec",
    nativeSessionId: "019a-1234",
  };
  assert.deepEqual(conversationRecovery(origin, "p"), {
    kind: "terminal",
    command: "codex resume 019a-1234",
    sessionId: "019a-1234",
  });
  assert.equal(conversationRecovery(origin, "other").kind, "unavailable");
  assert.equal(
    conversationRecovery({ ...origin, nativeSessionId: "x; echo unsafe" }, "p")
      .kind,
    "unavailable",
  );
  assert.equal(
    conversationRecovery({ ...origin, provider: "claude" }, "p").kind,
    "command",
  );
  assert.equal(
    conversationRecovery({ ...origin, provider: "bob" }, "p").kind,
    "manual",
  );
});

for (const action of ["approve", "reject", "feedback"] as const)
  test(`a live waiting native hook receives ${action} on the originating conversation`, async (t) => {
    const f = await fixture(t),
      service = await startService(f);
    f.cleanups.push(() => service.close());
    const call = (name: string, args: object) =>
      service.app.call(name, args, {
        id: "codex",
        provider: "codex",
        human: false,
      });
    const w = await claimed(call),
      lease = { specId: w.spec.id, leaseId: w.leaseId };
    const entry = (await call("contextory_catalog_change", {
      operationId: operationId(),
      ...lease,
      action: "create",
      content,
      reason: "Baseline",
    })) as Entity;
    const proposal = (await call("contextory_catalog_change", {
      operationId: operationId(),
      ...lease,
      action: "revise",
      id: entry.id,
      expectedRevision: 1,
      content,
      explanation,
      reason: "Review",
    })) as Entity;
    await assert.rejects(
      rpc(join(f.storage, "codex.json"), "conversation.get", {
        id: proposal.id,
      }),
      { code: "FORBIDDEN" },
    );
    const recovery = await rpc<{
      origin: { nativeSessionId: string };
      projectId: string;
    }>(join(f.storage, "ui.json"), "conversation.get", { id: proposal.id });
    assert.equal(recovery.origin.nativeSessionId, "native-session");
    assert.equal(recovery.projectId, service.app.ledger.projectId);
    const child = spawn(
      process.execPath,
      [
        resolve("dist/contextory-hook.mjs"),
        join(f.storage, "codex-hook.json"),
        "codex",
      ],
      {
        windowsHide: true,
        env: { ...process.env, CONTEXTORY_REVIEW_WAIT_MS: "5000" },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    t.after(() => {
      if (child.exitCode === null) child.kill();
    });
    let out = "",
      err = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });
    child.stderr.on("data", (chunk) => {
      err += chunk;
    });
    const completion = new Promise<number | null>((resolveResult, reject) => {
      child.once("error", reject);
      child.once("close", resolveResult);
    });
    child.stdin.end(
      JSON.stringify({
        hook_event_name: "PreToolUse",
        session_id: "native-session",
        cwd: f.root,
        tool_name: "Edit",
      }),
    );
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 200));
    assert.equal(child.exitCode, null);
    assert.equal(out, "");
    await service.app.call(
      "contextory_catalog_review",
      {
        operationId: operationId(),
        id: proposal.id,
        expectedRevision: 1,
        action,
        reason: action === "feedback" ? "Keep the existing behavior." : "",
      },
      human,
    );
    const code = await completion;
    assert.equal(code, action === "approve" ? 0 : 2, err);
    assert.match(out, new RegExp(`Contextory human response.*${action}`));
    assert.equal(
      reviewMessages(service.app.ledger, "codex", "native-session").length,
      0,
    );
    assert.equal(
      service.app.catalog.pending().length,
      action === "feedback" ? 1 : 0,
    );
  });

test("Claude launcher rewrites the native question and keeps free-text feedback in the revision workflow", async (t) => {
  const f = await fixture(t);
  const service = await startService(f);
  f.cleanups.push(() => service.close());
  const claude = { id: "claude", provider: "claude", human: false } as const;
  const call = (name: string, args: object) =>
    service.app.call(name, args, claude);
  const w = await claimed(call);
  const lease = { specId: w.spec.id, leaseId: w.leaseId };
  const entry = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "create",
    content,
    reason: "Baseline",
  })) as Entity;
  const proposal = (await call("contextory_catalog_change", {
    operationId: operationId(),
    ...lease,
    action: "revise",
    id: entry.id,
    expectedRevision: 1,
    content: { ...content, description: "Return 43 by default." },
    explanation,
    impact: "outcome",
    reason: "Change the default greeting.",
  })) as Entity;
  const launch = (raw: Record<string, unknown>) =>
    new Promise<{ code: number | null; out: string; err: string }>(
      (resolveResult, reject) => {
        const child = spawn(
          process.execPath,
          [
            resolve("dist/contextory-hook.mjs"),
            join(f.storage, "claude-hook.json"),
            "claude",
          ],
          {
            windowsHide: true,
            env: { ...process.env, CONTEXTORY_REVIEW_WAIT_MS: "0" },
            stdio: ["pipe", "pipe", "pipe"],
          },
        );
        let out = "";
        let err = "";
        child.stdout.on("data", (part) => (out += part));
        child.stderr.on("data", (part) => (err += part));
        child.on("error", reject);
        child.on("close", (code) => resolveResult({ code, out, err }));
        child.stdin.end(JSON.stringify(raw));
      },
    );
  const native = (
    event: string,
    tool: string,
    toolUseId: string,
    extra = {},
  ) => ({
    hook_event_name: event,
    session_id: "native-session",
    agent_id: "proposal-owner",
    cwd: f.root,
    tool_name: tool,
    tool_use_id: toolUseId,
    ...extra,
  });

  await launch(
    native("PostToolUse", "contextory_catalog_change", "proposal-call", {
      tool_response: proposal,
    }),
  );
  const question = await launch(
    native("PreToolUse", "AskUserQuestion", "approval-question", {
      tool_input: {
        questions: [{ question: "Untrusted model question", options: [] }],
      },
    }),
  );
  assert.equal(question.code, 0, question.err);
  const allow = JSON.parse(question.out);
  assert.equal(allow.hookSpecificOutput.permissionDecision, "allow");
  const updatedQuestion = allow.hookSpecificOutput.updatedInput.questions[0];
  assert.match(updatedQuestion.question, new RegExp(proposal.id));
  assert.match(updatedQuestion.question, /Other/);
  assert.deepEqual(
    updatedQuestion.options.map((option: { label: string }) => option.label),
    ["Approve", "Reject"],
  );

  const cancelled = await launch(
    native("PostToolUseFailure", "AskUserQuestion", "approval-question"),
  );
  assert.equal(cancelled.code, 0, cancelled.err);
  assert.equal(service.app.ledger.get(proposal.id).state, "pending");

  const retry = await launch(
    native("PreToolUse", "AskUserQuestion", "approval-retry"),
  );
  const retryQuestion = JSON.parse(retry.out).hookSpecificOutput.updatedInput
    .questions[0].question;
  const feedback = "Keep 42 as the default and make 43 opt-in.";
  const answered = await launch(
    native("PostToolUse", "AskUserQuestion", "approval-retry", {
      tool_response: { answers: { [retryQuestion]: feedback } },
    }),
  );
  assert.equal(answered.code, 0, answered.err);
  const additionalContext = JSON.parse(answered.out).hookSpecificOutput
    .additionalContext;
  assert.match(additionalContext, /Focus your work on addressing this review/);
  assert.match(additionalContext, /fresh approval question/);
  assert.equal(service.app.ledger.get(proposal.id).state, "changes_requested");

  const blockedEdit = await launch(
    native("PreToolUse", "Edit", "implementation-attempt"),
  );
  assert.equal(blockedEdit.code, 2);
  const denial = JSON.parse(blockedEdit.out);
  assert.equal(denial.hookSpecificOutput.permissionDecision, "deny");
  assert.match(
    denial.hookSpecificOutput.permissionDecisionReason,
    /Focus on addressing these user review instructions/,
  );
  assert.match(
    denial.hookSpecificOutput.permissionDecisionReason,
    /fresh approval question/,
  );
  assert.equal(service.app.ledger.get(proposal.id).state, "changes_requested");
});
