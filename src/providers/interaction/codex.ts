import { sameProjectPath } from "../../storage/project-location";
import {
  JsonLines,
  Rpc,
  record,
  string,
  type Launch,
  type Packet,
} from "./protocol";
import type { AgentConnection, AgentEvents, McpServer } from "./types";

export const codexWire = (launch: Launch) =>
  new Rpc(
    new JsonLines(
      { ...launch, args: [...(launch.args ?? []), "app-server"] },
      "Codex",
    ),
  );

export async function initializeCodex(rpc: Rpc) {
  await rpc.call("initialize", {
    clientInfo: { name: "contextory", version: "1" },
    capabilities: { experimentalApi: true },
  });
  rpc.notify("initialized");
}

export function codexConnection(
  launch: Launch,
  events: AgentEvents,
  mcp?: McpServer,
  readOnlyDraft = false,
): AgentConnection {
  const rpc = codexWire(launch);
  let threadId = "";
  let active:
    | { id: string; files: Map<string, string[]>; finish(error?: Error): void }
    | undefined;
  rpc.wire.onDisconnect((error) => {
    active?.finish(error);
    events.disconnected(error);
  });

  async function approve(message: Packet, method: string, params: Packet) {
    const command = method === "item/commandExecution/requestApproval";
    const changes = method === "item/fileChange/requestApproval";
    if (!command && !changes) {
      rpc.unsupported(message.id);
      return;
    }
    const current = active;
    const allowed =
      !!current?.id &&
      params.threadId === threadId &&
      params.turnId === current.id &&
      (await events.permission(method, {
        ...(command
          ? { command: params.command, cwd: params.cwd }
          : {
              paths: current.files.get(string(params.itemId)),
              grantRoot: params.grantRoot,
            }),
        reason: params.reason,
        itemId: params.itemId,
      }));
    rpc.reply(message.id, {
      decision: allowed && active === current ? "accept" : "decline",
    });
  }

  rpc.wire.onMessage((message) => {
    const method = string(message.method);
    if (!method) return;
    const params = record(message.params);
    if ("id" in message) {
      void approve(message, method, params).catch(() => {});
      return;
    }
    if (!active || params.threadId !== threadId) return;
    const turn = record(params.turn);
    const turnId = string(turn.id) || string(params.turnId);
    if (method === "turn/started" && !active.id) active.id = turnId;
    if (!turnId || turnId !== active.id) return;
    const item = record(params.item);
    if (
      method === "item/started" &&
      item.type === "fileChange" &&
      Array.isArray(item.changes) &&
      active.files.size < 40
    )
      active.files.set(
        string(item.id),
        item.changes.slice(0, 20).map((change) => string(record(change).path)),
      );
    if (method === "item/agentMessage/delta") events.text(string(params.delta));
    if (method === "turn/completed") {
      const error = string(record(turn.error).message);
      active.finish(
        turn.status === "failed"
          ? new Error(error || "Codex turn failed.")
          : undefined,
      );
    }
  });

  return {
    async open() {
      await initializeCodex(rpc);
      const { thread } = await rpc.call<{ thread: Packet }>("thread/start", {
        cwd: launch.cwd,
        ephemeral: true,
        ...(readOnlyDraft && {
          sandbox: "read-only",
          approvalPolicy: "never",
          config: {
            mcp_servers: {},
            web_search: "disabled",
            "features.hooks": false,
            "features.shell_tool": false,
            "features.apps": false,
            "features.plugins": false,
          },
          developerInstructions:
            "Return the requested draft JSON using only the supplied text. Do not call tools or modify any files.",
        }),
        ...(mcp && {
          config: {
            [`mcp_servers.${mcp.name}`]: {
              command: mcp.command,
              args: mcp.args,
            },
          },
        }),
      });
      threadId = string(thread.id);
      if (!threadId || !sameProjectPath(string(thread.cwd), launch.cwd))
        throw new Error(
          "Codex returned a conversation for a different project.",
        );
    },
    async prompt(text) {
      let turn!: NonNullable<typeof active>;
      await new Promise<void>((resolve, reject) => {
        turn = active = {
          id: "",
          files: new Map(),
          finish(error) {
            if (active === turn) active = undefined;
            if (error) reject(error);
            else resolve();
          },
        };
        void rpc
          .call<{ turn: Packet }>("turn/start", {
            threadId,
            input: [{ type: "text", text, text_elements: [] }],
          })
          .then(({ turn: response }) => {
            const id = string(response.id);
            if (!id || (turn.id && turn.id !== id))
              throw new Error("Codex returned a different turn.");
            turn.id = id;
          })
          .catch((error: Error) => turn.finish(error));
      });
    },
    async cancel() {
      if (!active?.id) throw new Error("The Codex turn is still starting.");
      await rpc.call("turn/interrupt", { threadId, turnId: active.id });
    },
    close: () => rpc.wire.close(),
  };
}
