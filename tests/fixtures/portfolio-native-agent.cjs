const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const input = require("node:readline").createInterface({
  input: process.stdin,
});
const [provider, mode, fixture, ...args] = process.argv.slice(2);
const answer =
  '{"metadata":{"schemaVersion":1,"slug":"fixture","title":"Fixture","description":"Test"},"summary":"Draft summary","evidence":[]}';
const send = (packet) => process.stdout.write(JSON.stringify(packet) + "\n");
const rpc = (id, result) => send({ jsonrpc: "2.0", id, result });
const event = (method, params) => send({ jsonrpc: "2.0", method, params });
let pending;
const configured = [];

input.on("line", (line) => {
  const packet = JSON.parse(line);
  const params = packet.params ?? {};
  if (provider === "codex") {
    if (packet.method === "initialize") rpc(packet.id, {});
    if (packet.method === "thread/start") {
      assert.equal(params.sandbox, "read-only");
      assert.equal(params.approvalPolicy, "never");
      assert.equal(
        params.model,
        mode === "preferences" ? "fixture-model" : undefined,
      );
      rpc(packet.id, {
        thread: {
          id: "thread",
          cwd: mode === "wrong-root" ? path.dirname(fixture) : process.cwd(),
        },
      });
    }
    if (packet.method === "turn/start") {
      assert.equal(params.effort, mode === "preferences" ? "xhigh" : undefined);
      if (mode === "disconnect") process.exit(7);
      rpc(packet.id, { turn: { id: "turn" } });
      fs.writeFileSync(path.join(fixture, "codex-ready"), "ready");
      if (mode === "cancel") return;
      // Deliberately send the reply and notifications together with no turn/started notification.
      event("item/completed", {
        threadId: "elsewhere",
        turnId: "turn",
        item: { type: "agentMessage", id: "foreign", text: "foreign" },
      });
      event("item/completed", {
        threadId: "thread",
        turnId: "turn",
        item: { type: "agentMessage", id: "final", text: answer },
      });
      event("turn/completed", {
        threadId: "thread",
        turn: { id: "turn", status: "completed" },
      });
    }
    if (packet.method === "turn/interrupt") {
      assert.deepEqual(params, { threadId: "thread", turnId: "turn" });
      fs.writeFileSync(path.join(fixture, "codex-canceled"), "canceled");
      rpc(packet.id, {});
    }
  }
  if (provider === "claude") {
    if (
      packet.type === "control_request" &&
      packet.request.subtype === "initialize"
    ) {
      assert.equal(args[args.indexOf("--tools") + 1], "");
      assert.ok(args.includes("--strict-mcp-config"));
      assert.ok(args.includes("--no-session-persistence"));
      if (mode === "preferences") {
        assert.equal(args[args.indexOf("--model") + 1], "fixture-model");
        assert.equal(args[args.indexOf("--effort") + 1], "xhigh");
      }
      send({
        type: "control_response",
        response: { request_id: packet.request_id, subtype: "success" },
      });
    }
    if (packet.type === "user") {
      send({ type: "system", subtype: "init", session_id: "session" });
      send({
        type: "result",
        subtype: "success",
        session_id: "unrelated",
        result: "foreign",
      });
      send({
        type: "control_request",
        request_id: "permission",
        request: { subtype: "can_use_tool" },
      });
    }
    if (
      packet.type === "control_response" &&
      packet.response.request_id === "permission"
    ) {
      assert.equal(packet.response.response.behavior, "deny");
      if (mode === "error")
        send({
          type: "result",
          session_id: "session",
          subtype: "error",
          is_error: true,
          result: "Failure token=fakesecret",
        });
      else
        send({
          type: "result",
          session_id: "session",
          subtype: "success",
          result: answer,
        });
    }
  }
  if (provider === "bob") {
    if (packet.method === "initialize") rpc(packet.id, { protocolVersion: 1 });
    if (packet.method === "session/new") {
      assert.equal(params.cwd, process.cwd());
      assert.notEqual(params.cwd.toLowerCase(), fixture.toLowerCase());
      assert.deepEqual(params.mcpServers, []);
      if (mode === "auth")
        send({
          jsonrpc: "2.0",
          id: packet.id,
          error: { code: -32000, message: "Authentication required" },
        });
      else
        rpc(packet.id, {
          sessionId: "session",
          modes: { availableModes: [{ id: "ask" }] },
          configOptions:
            mode === "preferences"
              ? [
                  {
                    id: "model-id",
                    category: "model",
                    type: "select",
                    options: [{ value: "fixture-model" }],
                  },
                  {
                    id: "effort-id",
                    category: "thought_level",
                    type: "select",
                    options: [{ value: "xhigh" }],
                  },
                ]
              : undefined,
        });
    }
    if (packet.method === "session/set_mode") {
      assert.equal(params.modeId, "ask");
      rpc(packet.id, {});
    }
    if (packet.method === "session/set_config_option") {
      assert.equal(mode, "preferences");
      assert.deepEqual(params, {
        sessionId: "session",
        configId: params.configId,
        value: { "model-id": "fixture-model", "effort-id": "xhigh" }[
          params.configId
        ],
      });
      configured.push(params.configId);
      rpc(packet.id, {});
    }
    if (packet.method === "session/prompt") {
      if (mode === "preferences")
        assert.deepEqual(configured, ["model-id", "effort-id"]);
      pending = packet.id;
      event("session/update", {
        sessionId: "other",
        update: {
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "foreign" },
        },
      });
      send({
        jsonrpc: "2.0",
        id: 600,
        method: "session/request_permission",
        params: {
          sessionId: "session",
          options: [
            { kind: "allow_once", optionId: "allow" },
            { kind: "reject_once", optionId: "reject" },
          ],
        },
      });
    }
    if (packet.id === 600) {
      assert.deepEqual(packet.result.outcome, {
        outcome: "selected",
        optionId: "reject",
      });
      for (const text of [answer.slice(0, 40), answer.slice(40)]) {
        event("session/update", {
          sessionId: "session",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text },
          },
        });
      }
      rpc(pending, { stopReason: "end_turn" });
    }
  }
});
