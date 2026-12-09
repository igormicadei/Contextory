import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { join, resolve } from "node:path";
import { operationId, application, fixture } from "../helpers";
import type { RequestDraft } from "../../src/contracts/intake";
import type { Entity } from "../../src/contracts/model";
import { startService } from "../../src/service/server";
import { rpc } from "../../src/service/rpc";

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
  app.intake.finish({
    id: entry.id,
    attempt: String(entry.data.attempt),
    operationId: operationId(),
    result: { ok: true, draft },
  });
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
  const hook = (nativeSession: string) =>
    new Promise<string>((resolveResult, reject) => {
      const child = spawn(
        process.execPath,
        [
          resolve("dist/contextory-hook.mjs"),
          join(f.storage, "codex-hook.json"),
          "codex",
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
          hook_event_name: "Stop",
          cwd: f.root,
          session_id: nativeSession,
        }),
      );
    });
  assert.doesNotMatch(
    await hook("exact-session"),
    /contextory_request_queue_take/,
  );
  ledger.update(request, request.revision, { state: "completed" });
  assert.doesNotMatch(
    await hook("another-session"),
    /contextory_request_queue_take/,
  );
  const offer = JSON.parse(await hook("exact-session"));
  assert.equal(offer.decision, "block");
  assert.match(offer.reason, /contextory_request_queue_take/);
  assert.ok(offer.reason.includes(entry.id));
  assert.doesNotMatch(
    await hook("exact-session"),
    /contextory_request_queue_take/,
  );
});

test("request intake hands off to the managed run that was active at submission", async (t) => {
  const { app } = await application(t);
  const runId = operationId();
  const entry = app.intake.start({
    prompt: "Prepare a separate job.",
    operationId: operationId(),
    runId,
  });
  assert.equal(app.managedIntakeOffer(runId), undefined);
  app.intake.finish({
    id: entry.id,
    attempt: String(entry.data.attempt),
    operationId: operationId(),
    result: { ok: true, draft },
  });
  assert.equal(app.managedIntakeOffer(operationId()), undefined);
  assert.deepEqual(app.managedIntakeOffer(runId), {
    id: entry.id,
    title: draft.title,
  });
  assert.equal(app.managedIntakeOffer(runId), undefined);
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
  await rpc(editor, "intake.finish", {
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
