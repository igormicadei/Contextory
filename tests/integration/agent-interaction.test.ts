import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { AgentRuns } from "../../src/providers/interaction/runs";
import { codexConnection } from "../../src/providers/interaction/codex";
import {
  agentConnections,
  findAgentLaunch,
} from "../../src/providers/interaction/runtime";
import type {
  AgentProject,
  AgentProvider,
  AgentRun,
} from "../../src/providers/interaction/types";

const providerProgram = String.raw`
const readline = require('node:readline');
const [provider, ...args] = process.argv.slice(1);
const send = (packet) => console.log(JSON.stringify(packet));
const rpc = (packet) => send(provider === 'bob' ? { jsonrpc: '2.0', ...packet } : packet);
const notice = (method, params) => rpc({ method, params });
let turn = '';
let next = 0;
let pending;
const claude = (type, packet) => send({ type, session_id: 'owned', ...packet });
const assert = require('node:assert/strict');
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const packet = JSON.parse(line);
  const { type, id, method, params } = packet;
  const reply = (result) => rpc({ id, result });
  if (method === 'initialize') {
    assert.equal(args[0], provider === 'bob' ? 'acp' : 'app-server');
    if (provider === 'bob') assert.equal(packet.jsonrpc, '2.0');
    reply(provider === 'bob' ? { protocolVersion: 1 } : {});
  }
  if (method === 'thread/start') {
    assert.equal(params.cwd, process.cwd());
    if (args.includes('draft')) {
      assert.equal(params.ephemeral, true);
      assert.equal(params.sandbox, 'read-only');
      assert.equal(params.approvalPolicy, 'never');
      assert.deepEqual(params.config.mcp_servers, {});
      assert.equal(params.config['features.hooks'], false);
    } else assert.equal(params.config['mcp_servers.contextory'].args[1], 'owned.json');
    reply({ thread: { id: 'owned', cwd: process.cwd() } });
  }
  if (method === 'turn/start') {
    assert.equal(params.threadId, 'owned');
    turn = 'turn-' + ++next;
    reply({ turn: { id: turn, status: 'inProgress' } });
    notice('turn/started', { threadId: 'owned', turn: { id: turn } });
    notice('item/agentMessage/delta', { threadId: 'other', turnId: turn, delta: 'FOREIGN' });
    notice('item/agentMessage/delta', { threadId: 'owned', turnId: turn, delta: 'Codex reply ' + next });
    if (next === 1) rpc({ id: 2, method: 'item/commandExecution/requestApproval', params: { threadId: 'owned', turnId: turn, command: 'run check' } });
  }
  if (method === 'turn/interrupt') {
    assert.equal(params.threadId, 'owned');
    assert.equal(params.turnId, turn);
    reply({});
    notice('turn/completed', { threadId: 'owned', turn: { id: turn, status: 'interrupted' } });
  }
  if (provider === 'codex' && id === 2 && !method) {
    assert.equal(packet.result.decision, 'decline');
    notice('turn/completed', { threadId: 'owned', turn: { id: turn, status: 'completed' } });
  }
  if (method === 'session/new') {
    assert.equal(params.cwd, process.cwd());
    assert.equal(params.mcpServers[0].args[1], 'owned.json');
    reply({ sessionId: 'owned' });
  }
  if (method === 'session/prompt') {
    pending = id;
    assert.equal(params.sessionId, 'owned');
    const update = (sessionId, text) => notice('session/update', { sessionId, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } });
    update('other', 'FOREIGN');
    update('owned', 'Bob reply ' + ++next);
    if (next === 1) rpc({ id: 'bob-permission', method: 'session/request_permission', params: { sessionId: 'owned', toolCall: { title: 'run check' }, options: [{ kind: 'allow_always', optionId: 'always' }, { kind: 'allow_once', optionId: 'once' }, { kind: 'reject_once', optionId: 'deny' }] } });
  }
  if (id === 'bob-permission' && !method) {
    assert.deepEqual(packet.result, { outcome: { outcome: 'selected', optionId: 'once' } });
    rpc({ id: pending, result: { stopReason: 'end_turn' } });
  }
  if (method === 'session/cancel') {
    assert.equal(params.sessionId, 'owned');
    rpc({ id: pending, result: { stopReason: 'cancelled' } });
  }
  if (type === 'control_request') {
    assert.equal(args[args.indexOf('--permission-prompt-tool') + 1], 'stdio');
    assert.equal(JSON.parse(args[args.indexOf('--mcp-config') + 1]).mcpServers.contextory.args[1], 'owned.json');
    send({ type: 'control_response', response: { subtype: 'success', request_id: packet.request_id } });
    if (packet.request.subtype === 'interrupt') claude('result', { subtype: 'success' });
  }
  if (type === 'user') {
    assert.equal(packet.session_id, next ? 'owned' : '');
    if (!next) claude('system', { subtype: 'init' });
    claude('stream_event', { session_id: 'other', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'FOREIGN' } } });
    claude('stream_event', { event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Claude reply ' + ++next } } });
    claude('assistant', { message: { content: [{ type: 'text', text: 'DUPLICATE' }] } });
    if (next === 1) send({ type: 'control_request', request_id: 'claude-permission', request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'run check' } } });
  }
  if (type === 'control_response' && packet.response.request_id === 'claude-permission') {
    assert.deepEqual(packet.response.response, { behavior: 'allow', updatedInput: { command: 'run check' } });
    claude('result', { subtype: 'success' });
  }
});`;

test("a Codex draft opens an isolated thread with no project tools or approvals", async (t) => {
  let response = "";
  const connection = codexConnection(
    {
      executable: process.execPath,
      args: ["-e", providerProgram, "codex", "app-server", "draft"],
      cwd: tmpdir(),
    },
    {
      text: (value) => {
        response += value;
      },
      permission: async () => false,
      disconnected: () => {},
    },
    undefined,
    true,
  );
  t.after(() => connection.close());
  await connection.open();
  await connection.prompt("Document an isolated request.");
  assert.equal(response, "Codex reply 1");
});

async function until(
  read: () => AgentRun | undefined,
  condition: (view: AgentRun) => boolean,
) {
  const deadline = Date.now() + 8_000;
  for (;;) {
    const result = read();
    if (result && condition(result)) return result;
    if (result?.status === "failed" || Date.now() >= deadline)
      assert.fail(JSON.stringify(result));
    await delay(15);
  }
}

for (const [provider, label] of [
  ["codex", "Codex"],
  ["claude", "Claude"],
  ["bob", "Bob"],
] as const) {
  test(`${label} scopes replies, handles a permission, and interrupts an owned follow-up`, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "contextory-agent-"));
    const project = { id: "project", root };
    const other = { id: "other", root };
    let opens = 0;
    const runs = new AgentRuns(
      async (selected, adapter, events) => {
        opens++;
        return agentConnections[adapter](
          {
            executable: process.execPath,
            args: ["-e", providerProgram, "--", provider],
            cwd: selected.root,
          },
          events,
          {
            name: "contextory",
            command: process.execPath,
            args: ["proxy.js", "owned.json"],
          },
        );
      },
      () => {},
    );
    t.after(() => runs.dispose());
    const state = () => runs.snapshot(project);
    const first = runs.send(project, undefined, provider, "First question");
    const waiting = await until(state, (view) => view.permissions.length === 1);
    assert.equal(waiting.messages.at(-1)?.text, `${label} reply 1`);
    const permission = waiting.permissions[0].id;
    runs.decide(other, waiting.id, permission, true);
    runs.decide(project, "stale", permission, true);
    assert.equal(state()?.permissions.length, 1);
    assert.equal(runs.snapshot(other), undefined);
    assert.equal(
      runs.snapshot({ ...project, root: join(root, "moved") }),
      undefined,
    );
    await assert.rejects(
      runs.send(project, waiting.id, provider, "Overlapping turn"),
      /no longer available/,
    );
    runs.decide(project, waiting.id, permission, provider !== "codex");
    await first;
    assert.equal(state()?.status, "ready");
    const followUp = runs.send(
      project,
      waiting.id,
      provider,
      "Second question",
    );
    await until(
      state,
      (view) => view.messages.at(-1)?.text === `${label} reply 2`,
    );
    await runs.stop(other, waiting.id);
    assert.equal(state()?.status, "running");
    await runs.stop(project, waiting.id);
    await followUp;
    assert.equal(state()?.status, "stopped");
    assert.equal(opens, 1);
    await runs.reset(project, waiting.id);
    assert.equal(state(), undefined);
  });
}

test("agent launch skips relative or workspace-owned PATH entries and rejects shell wrappers", async () => {
  const root = await mkdtemp(join(tmpdir(), "contextory-agent-path-"));
  const bin = join(root, "tools");
  await mkdir(bin);
  await writeFile(
    join(bin, process.platform === "win32" ? "codex.exe" : "codex"),
    "pretend binary",
    { mode: 0o700 },
  );
  await assert.rejects(
    findAgentLaunch({
      provider: "codex",
      cwd: root,
      node: process.execPath,
      searchPath: ["tools", bin].join(delimiter),
    }),
    /runtime unavailable/,
  );
  await assert.rejects(
    findAgentLaunch({
      provider: "bob",
      cwd: root,
      node: process.execPath,
      configured: "bob.cmd",
    }),
    /invalid executable/,
  );
});

test("startup errors and cancelled launches clear the owned process", async () => {
  const root = await mkdtemp(join(tmpdir(), "contextory-agent-failure-"));
  const project: AgentProject = { id: "project", root };
  const providers: AgentProvider[] = ["bob", "codex"];
  let closed = false;
  const runs = new AgentRuns(
    async (_scope, provider) => {
      if (provider === "bob") throw new Error("Authentication required");
      await delay(100);
      return {
        open: async () => assert.fail("Cancelled launch opened a conversation"),
        prompt: async () => assert.fail("Cancelled launch sent a prompt"),
        cancel: async () => {},
        close: async () => {
          closed = true;
        },
      };
    },
    () => {},
  );
  await runs.send(project, undefined, providers[0], "Check status");
  const failed = runs.snapshot(project)!;
  assert.equal(failed.status, "failed");
  assert.equal(failed.error, "Authentication required");
  await runs.reset(project, failed.id);
  const started = runs.send(project, undefined, providers[1], "Check status");
  await runs.stop(project, runs.snapshot(project)?.id);
  await started;
  assert.equal(closed, true);
  assert.equal(runs.snapshot(project)?.status, "stopped");
  await runs.dispose();
});
