import { randomUUID } from "node:crypto";
import {
  JsonLines,
  exchange,
  record,
  string,
  type Launch,
  type Packet,
} from "./protocol";
import type { AgentConnection, AgentEvents, McpServer } from "./types";

export function claudeConnection(
  launch: Launch,
  events: AgentEvents,
  mcp?: McpServer,
): AgentConnection {
  const args = [
    ...(launch.args ?? []),
    "--print",
    "--verbose",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--include-partial-messages",
    "--permission-prompt-tool",
    "stdio",
    "--permission-prompts",
    "host",
  ];
  if (mcp)
    args.push(
      "--mcp-config",
      JSON.stringify({
        mcpServers: { [mcp.name]: { command: mcp.command, args: mcp.args } },
      }),
    );
  const wire = new JsonLines({ ...launch, args }, "Claude Code");
  let sessionId = "";
  let active: { hasDeltas: boolean; finish(error?: Error): void } | undefined;
  const permissions = new Map<string, AbortController>();
  wire.onDisconnect((error) => {
    active?.finish(error);
    events.disconnected(error);
  });

  function control(subtype: string) {
    const request_id = randomUUID();
    return exchange(
      wire,
      { type: "control_request", request_id, request: { subtype } },
      (message) =>
        message.type === "control_response" &&
        record(message.response).request_id === request_id,
      (message) => {
        const response = record(message.response);
        if (response.subtype !== "success")
          throw new Error(
            string(response.error).slice(0, 1_200) ||
              `Claude Code rejected ${subtype}.`,
          );
      },
      `Claude Code ${subtype}`,
    );
  }

  async function permission(message: Packet) {
    const request_id = string(message.request_id);
    const request = record(message.request);
    if (!request_id) return;
    if (request.subtype !== "can_use_tool") {
      wire.send({
        type: "control_response",
        response: {
          subtype: "error",
          request_id,
          error: "Unsupported permission request.",
        },
      });
      return;
    }
    if (permissions.has(request_id)) return;
    const permission = new AbortController();
    permissions.set(request_id, permission);
    const turn = active;
    const allowed =
      !!turn &&
      !!sessionId &&
      (!request.session_id || request.session_id === sessionId) &&
      (await events.permission(
        string(request.tool_name) || "Claude Code",
        request.input,
        permission.signal,
      ));
    if (!permissions.delete(request_id)) return;
    const response =
      allowed && active === turn
        ? { behavior: "allow", updatedInput: request.input }
        : { behavior: "deny", message: "Permission declined in Contextory." };
    wire.send({
      type: "control_response",
      response: { subtype: "success", request_id, response },
    });
  }

  wire.onMessage((message) => {
    if (message.type === "control_request") {
      void permission(message).catch(() => {});
      return;
    }
    if (message.type === "control_cancel_request") {
      const id = string(message.request_id);
      permissions.get(id)?.abort();
      permissions.delete(id);
      return;
    }
    if (!active) return;
    if (message.type === "system" && message.subtype === "init" && !sessionId)
      sessionId = string(message.session_id);
    if (!sessionId && message.type === "result" && message.is_error === true) {
      active.finish(
        new Error(
          string(message.result).slice(0, 1_200) ||
            "Claude Code did not start a session.",
        ),
      );
      return;
    }
    if (!sessionId || message.session_id !== sessionId) return;
    if (message.type === "stream_event") {
      const event = record(message.event);
      const delta = record(event.delta);
      if (event.type === "message_start") active.hasDeltas = false;
      if (event.type === "content_block_delta" && delta.type === "text_delta") {
        events.text(string(delta.text));
        active.hasDeltas = true;
      }
    }
    if (message.type === "assistant") {
      const content = record(message.message).content;
      if (!active.hasDeltas && Array.isArray(content))
        events.text(
          content
            .map(record)
            .filter((block) => block.type === "text")
            .map((block) => string(block.text))
            .join("\n"),
        );
      active.hasDeltas = false;
    }
    if (message.type === "result") {
      const failure =
        message.is_error === true || message.subtype !== "success";
      const errors = Array.isArray(message.errors)
        ? message.errors.map(string).join("\n")
        : "";
      active.finish(
        failure
          ? new Error(
              (errors || string(message.result)).slice(0, 1_200) ||
                "Claude Code turn failed.",
            )
          : undefined,
      );
    }
  });

  return {
    open: () => control("initialize"),
    prompt: (text) =>
      new Promise<void>((resolve, reject) => {
        active = {
          hasDeltas: false,
          finish(error) {
            active = undefined;
            if (error) reject(error);
            else resolve();
          },
        };
        try {
          wire.send({
            type: "user",
            session_id: sessionId,
            parent_tool_use_id: null,
            message: { role: "user", content: [{ type: "text", text }] },
          });
        } catch (error) {
          active.finish(error as Error);
        }
      }),
    cancel: () => control("interrupt"),
    close: () => wire.close(),
  };
}
