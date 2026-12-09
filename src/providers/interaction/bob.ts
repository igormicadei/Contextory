import {
  JsonLines,
  Rpc,
  record,
  string,
  type Launch,
  type Packet,
} from "./protocol";
import type { AgentConnection, AgentEvents, McpServer } from "./types";
import { tx } from "../../i18n";

export function bobConnection(
  launch: Launch,
  events: AgentEvents,
  mcp?: McpServer,
): AgentConnection {
  const rpc = new Rpc(
    new JsonLines(
      { ...launch, args: [...(launch.args ?? []), "acp"] },
      "Bob Shell",
    ),
    true,
  );
  let sessionId = "";
  let active = false;
  rpc.wire.onDisconnect(events.disconnected);

  async function respond(message: Packet, params: Packet) {
    if (message.method !== "session/request_permission") {
      rpc.unsupported(message.id);
      return;
    }
    let outcome: Packet = { outcome: "cancelled" };
    if (
      active &&
      params.sessionId === sessionId &&
      Array.isArray(params.options)
    ) {
      const options = params.options.map(record);
      const allow = options.find(
        (option) => option.kind === "allow_once" && string(option.optionId),
      );
      const reject = options.find(
        (option) => option.kind === "reject_once" && string(option.optionId),
      );
      const tool = record(params.toolCall);
      const approved =
        allow &&
        (await events.permission(
          string(tool.title) || "Bob Shell",
          tool.rawInput ?? tool.locations,
        ));
      const choice = approved ? allow : reject;
      if (active && choice)
        outcome = { outcome: "selected", optionId: choice.optionId };
    }
    rpc.reply(message.id, { outcome });
  }

  rpc.wire.onMessage((message) => {
    if (!message.method) return;
    const params = record(message.params);
    if ("id" in message) {
      void respond(message, params).catch(() => {});
      return;
    }
    if (
      !active ||
      message.method !== "session/update" ||
      params.sessionId !== sessionId
    )
      return;
    const update = record(params.update);
    const content = record(update.content);
    if (
      update.sessionUpdate === "agent_message_chunk" &&
      content.type === "text"
    )
      events.text(string(content.text));
  });

  return {
    async open() {
      const result = await rpc.call<Packet>("initialize", {
        protocolVersion: 1,
        clientCapabilities: {},
        clientInfo: { name: "contextory", version: "1" },
      });
      if (result.protocolVersion !== 1)
        throw new Error("Bob Shell requires a different ACP version.");
      const session = await rpc
        .call<Packet>(
          "session/new",
          {
            cwd: launch.cwd,
            mcpServers: mcp ? [{ ...mcp, env: [] }] : [],
          },
          30_000,
        )
        .catch((error: Error) => {
          if (/authentication required/i.test(error.message))
            throw new Error(
              tx(
                "Bob Shell authentication required. Sign in to Bob Shell in a terminal and try again.",
              ),
            );
          throw error;
        });
      sessionId = string(session.sessionId);
      if (!sessionId) throw new Error("Bob Shell did not create a session.");
    },
    async prompt(text) {
      active = true;
      try {
        const result = await rpc.call<Packet>(
          "session/prompt",
          {
            sessionId,
            prompt: [{ type: "text", text }],
          },
          3_600_000,
        );
        if (result.stopReason === "refusal")
          throw new Error("Bob Shell refused the prompt.");
      } finally {
        active = false;
      }
    },
    async cancel() {
      rpc.notify("session/cancel", { sessionId });
    },
    close: () => rpc.wire.close(),
  };
}
