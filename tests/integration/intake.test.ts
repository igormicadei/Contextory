import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { operationId, application, fixture } from "../helpers";
import type { RequestDraft } from "../../src/contracts/intake";
import type { Entity } from "../../src/contracts/model";
import { startService } from "../../src/service/server";
import { rpc } from "../../src/service/rpc";
import { VisibleQueue } from "../../src/editor/visible-queue";

const draft: RequestDraft = {
  title: "Add a request filter",
  description: "Filter active requests using the supplied keyword.",
  criteria: ["Only matching requests appear when the filter is active."],
};

test("request intake keeps work queued through isolated drafting, failures, and FIFO claims", async (t) => {
  const { app, ledger, call } = await application(t);
  const input = {
    prompt: "Please add a keyword filter.",
    operationId: operationId(),
  };
  const first = app.intake.start(input);
  assert.equal(app.intake.start(input).id, first.id);
  const second = app.intake.start({
    prompt: "Another request.",
    operationId: operationId(),
  });
  assert.deepEqual(
    app.intake.entries().map(({ id }) => id),
    [first.id, second.id],
  );
  assert.equal(ledger.all("request").length, 0);
  app.intake.finish({
    id: first.id,
    operationId: operationId(),
    attempt: input.operationId,
    result: { ok: false, error: "Draft service unavailable." },
  });
  assert.equal(app.intake.entries()[0].state, "failed");
  const retry = operationId();
  app.intake.retry({ id: first.id, operationId: retry });
  app.intake.finish({
    id: first.id,
    operationId: operationId(),
    attempt: input.operationId,
    result: { ok: true, draft },
  });
  assert.equal(app.intake.entries()[0].state, "drafting");
  for (const [id, attempt] of [
    [first.id, retry],
    [second.id, String(second.data.attempt)],
  ]) {
    app.intake.finish({
      id,
      attempt,
      operationId: operationId(),
      result: { ok: true, draft },
    });
  }
  const busy = ledger.create(
    "spec",
    "Current job",
    { lease: { expiresAt: Date.now() + 10_000 } },
    undefined,
    "implementing",
  );
  await assert.rejects(
    call("contextory_request_queue_take", { id: first.id }),
    { code: "INTAKE_BUSY" },
  );
  assert.equal(ledger.all("request").length, 0);
  ledger.update(busy, busy.revision, { state: "completed", data: {} });
  await assert.rejects(
    call("contextory_request_queue_take", { id: second.id }),
    { code: "INTAKE_STATE" },
  );
  const taken = (await call("contextory_request_queue_take", {
    id: first.id,
  })) as { id: string; data: { description: string; provenance: string } };
  assert.match(taken.data.description, /Please add a keyword filter/);
  assert.match(taken.data.description, /Only matching requests appear/);
  assert.equal(
    (
      (await call("contextory_request_queue_take", { id: first.id })) as {
        id: string;
      }
    ).id,
    taken.id,
  );
  assert.equal(ledger.all("request").length, 1);
  assert.equal(app.intake.entries()[0].id, second.id);
  await assert.rejects(
    call("contextory_request_queue_take", { id: second.id }),
    { code: "INTAKE_BUSY" },
  );
  const current = ledger.get(taken.id);
  ledger.update(current, current.revision, { state: "completed" });
  assert.notEqual(
    ((await call("contextory_request_queue_take", { id: second.id })) as Entity)
      .id,
    taken.id,
  );
});

test("request intake offers native handoff only after the exact tracked request completes", async (t) => {
  const f = await fixture(t);
  const service = await startService({ ...f, headless: true });
  f.cleanups.push(() => service.close());
  const { app } = service;
  const { ledger } = app;
  const entry = app.intake.start({
    prompt: "Queue another request.",
    operationId: operationId(),
  });
  assert.equal(app.intake.beginDraft("editor-test")?.id, entry.id);
  const request = ledger.create(
    "request",
    "Previous request",
    {},
    undefined,
    "active",
  );
  const milestone = ledger.create(
    "milestone",
    "Work",
    {},
    request.id,
    "completed",
  );
  ledger.create(
    "spec",
    "Previous job",
    { conversation: { provider: "codex", nativeSessionId: "exact-session" } },
    milestone.id,
    "completed",
  );
  const hook = (nativeSession: string, prompt?: string, provider = "codex") =>
    new Promise<string>((resolveResult, reject) => {
      const child = spawn(
        process.execPath,
        [
          resolve("dist/contextory-hook.mjs"),
          join(f.storage, `${provider}-hook.json`),
          provider,
        ],
        { windowsHide: true },
      );
      let output = "";
      let error = "";
      child.stdout.on("data", (chunk) => {
        output += chunk;
      });
      child.stderr.on("data", (chunk) => {
        error += chunk;
      });
      child.once("error", reject);
      child.once("close", (code) => {
        if (code === 0) resolveResult(output);
        else reject(new Error(error || `Hook exited with status ${code}.`));
      });
      child.stdin.end(
        JSON.stringify({
          hook_event_name: prompt === undefined ? "Stop" : "UserPromptSubmit",
          prompt,
          cwd: f.root,
          session_id: nativeSession,
        }),
      );
    });
  const priority = JSON.parse(
    await hook("exact-session", "$priority Handle a separate problem now."),
  );
  assert.equal(priority.decision, undefined);
  assert.match(
    priority.hookSpecificOutput.additionalContext,
    /current conversation/,
  );
  const queued = JSON.parse(
    await hook("exact-session", "$add-queue Add another filter."),
  );
  assert.equal(queued.decision, "block");
  assert.match(queued.reason, /Queued in Contextory/);
  const claude = JSON.parse(
    await hook("claude-session", "/add-queue Document the chart.", "claude"),
  );
  assert.equal(claude.decision, "block");
  assert.match(claude.reason, /Queued in Contextory/);
  const claudePriority = JSON.parse(
    await hook("claude-session", "$priority Review the chart.", "claude"),
  );
  assert.equal(claudePriority.decision, undefined);
  assert.match(
    claudePriority.hookSpecificOutput.additionalContext,
    /current conversation/,
  );
  await hook("exact-session", "Continue with the current filter.");
  assert.deepEqual(
    app.intake.entries().map((item) => item.data.original),
    ["Queue another request.", "Add another filter.", "Document the chart."],
  );
  assert.doesNotMatch(
    await hook("exact-session"),
    /contextory_request_queue_take/,
  );
  ledger.update(request, request.revision, { state: "completed" });
  assert.doesNotMatch(
    await hook("another-session"),
    /contextory_request_queue_take/,
  );
  const drafted = pause(650).then(() =>
    app.intake.finish(
      {
        id: entry.id,
        attempt: String(entry.data.attempt),
        operationId: operationId(),
        result: { ok: true, draft },
      },
      "editor-test",
    ),
  );
  const offer = JSON.parse(await hook("exact-session"));
  await drafted;
  assert.equal(offer.decision, "block");
  assert.match(offer.reason, /contextory_request_queue_take/);
  assert.ok(offer.reason.includes(entry.id));
  assert.doesNotMatch(
    await hook("exact-session"),
    /contextory_request_queue_take/,
  );
});

test("visible queue startup requires an idle project and a confirmed visible chat", async (t) => {
  const { app, root } = await application(t);
  const queue = new VisibleQueue();
  const item = app.intake.start({
    prompt: "An independent job.",
    operationId: operationId(),
  });
  assert.equal(app.idleIntakeOffer(), undefined);
  app.intake.finish({
    id: item.id,
    attempt: String(item.data.attempt),
    operationId: operationId(),
    result: { ok: true, draft },
  });
  const offer = async (id?: string) => app.idleIntakeOffer(id) ?? null;
  let prompt = "";
  let visible = false;
  await queue.start(root, offer);
  const declined = queue.register({
    canStart: () => true,
    open: async () => undefined,
  });
  await queue.start(root, offer);
  assert.equal((await offer())?.id, item.id);
  declined.dispose();
  const registration = queue.register({
    canStart: (directory) => directory === root,
    open: async () => {
      visible = true;
      return {
        submit: async (value) => {
          assert.equal(visible, true);
          prompt = value;
        },
      };
    },
  });
  const event = (event: string) =>
    app.hook("codex", {
      id: operationId(),
      event,
      nativeSession: "idle-test",
      cwd: root,
    });
  await event("UserPromptSubmit");
  await queue.start(root, offer);
  assert.equal(visible, false);
  await event("Stop");
  await queue.start(root, offer);
  assert.ok(prompt.includes(item.id));
  assert.equal(app.idleIntakeOffer(), undefined);
  registration.dispose();
});

test("an agent queues unrelated work with its own lease and preserves priority", async (t) => {
  const { app, ledger, call } = await application(t);
  const leaseId = operationId();
  const spec = ledger.create(
    "spec",
    "Current work",
    {
      lease: { actor: "codex", id: leaseId, expiresAt: Date.now() + 30_000 },
    },
    undefined,
    "implementing",
  );
  const args = {
    specId: spec.id,
    leaseId,
    prompt: "Please also add translation.",
    operationId: operationId(),
  };
  await assert.rejects(
    call("contextory_request_queue_add", { ...args, leaseId: "wrong" }),
    { code: "STALE_LEASE" },
  );
  await assert.rejects(
    call("contextory_request_queue_add", {
      ...args,
      prompt: "$priority Work on translation now.",
    }),
    { code: "INTAKE_PRIORITY" },
  );
  const entry = (await call("contextory_request_queue_add", args)) as Entity;
  assert.equal(entry.data.original, args.prompt);
  assert.equal(ledger.get(spec.id).state, "implementing");
  assert.equal(app.intake.entries().length, 1);
});

test("request intake is editor-owned and survives restart for an MCP agent", async (t) => {
  const f = await fixture(t);
  let service = await startService({ ...f, headless: true });
  f.cleanups.push(() => service.close());
  const submit = {
    operationId: operationId(),
    prompt: "Document this separately.",
  };
  const editor = join(f.storage, "ui.json");
  const agent = join(f.storage, "generic.json");
  await assert.rejects(rpc(agent, "intake.start", submit), {
    code: "FORBIDDEN",
  });
  await assert.rejects(
    rpc(agent, "lattix.configure", { clientId: "foreign" }),
    { code: "FORBIDDEN" },
  );
  const entry = await rpc<Entity>(editor, "intake.start", submit);
  const clientId = operationId();
  await rpc(editor, "client.attach", { id: clientId });
  assert.equal(
    (await rpc<Entity>(editor, "intake.begin", { clientId })).id,
    entry.id,
  );
  assert.equal(await rpc(editor, "intake.begin", { clientId }), null);
  await rpc(editor, "intake.finish", {
    clientId,
    id: entry.id,
    operationId: operationId(),
    attempt: submit.operationId,
    result: { ok: true, draft },
  });
  await service.close();
  service = await startService({ ...f, headless: true });
  const queue = await rpc<{ entries: { id: string; state: string }[] }>(
    agent,
    "tools/call",
    {
      name: "contextory_request_queue_get",
      arguments: {},
    },
  );
  assert.deepEqual(
    queue.entries.map(({ id, state }) => [id, state]),
    [[entry.id, "ready"]],
  );
  const request = await rpc<Entity>(agent, "tools/call", {
    name: "contextory_request_queue_take",
    arguments: { id: entry.id },
  });
  assert.equal(request.kind, "request");
  assert.match(String(request.data.description), /Document this separately/);
  assert.deepEqual(
    await rpc(agent, "tools/call", {
      name: "contextory_lattix_get",
      arguments: {},
    }),
    { status: "unavailable" },
  );
});
