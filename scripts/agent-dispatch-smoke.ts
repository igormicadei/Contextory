// Qualify the installed clients with isolated profiles and local model responses.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { agentConnections } from "../src/providers/interaction/runtime";
import {
  isAgentProvider,
  type McpServer,
} from "../src/providers/interaction/types";
import { editorRegistrationName } from "../src/providers/registration";
import { startService } from "../src/service/server";
import { resolveEditorProjectStorage } from "../src/storage/project-location";

async function main() {
  const [provider, executable, script] = process.argv.slice(2);
  if (!isAgentProvider(provider) || !executable)
    throw new Error(
      "Usage: node --import tsx scripts/agent-dispatch-smoke.ts <codex|claude|bob> <executable> [Bob npm entry point]",
    );
  await mkdir(resolve(".contextory-local"), { recursive: true });
  const directory = await realpath(
    await mkdtemp(resolve(".contextory-local/agent-dispatch-")),
  );
  const cwd = join(directory, "project");
  const profile = join(directory, "profile");
  await Promise.all([cwd, profile].map((path) => mkdir(path)));
  const storage = await resolveEditorProjectStorage(
    cwd,
    join(directory, "projects"),
  );
  const name = editorRegistrationName(storage);
  const requests: string[] = [];
  const auth = "local-fixture-only";
  const model = createServer(async (req, res) => {
    if (req.url !== "/v1/responses" && !req.url?.startsWith("/v1/messages")) {
      res.writeHead(404).end();
      return;
    }
    let request = "";
    for await (const chunk of req) request += String(chunk);
    requests.push(request);
    const sse = (type: string, event: object) =>
      res.write(
        `event: ${type}\ndata: ${JSON.stringify({ type, ...event })}\n\n`,
      );
    res.writeHead(200, { "content-type": "text/event-stream" });
    const message = `Contextory native smoke reply ${requests.length}`;
    if (provider === "codex") {
      const item = {
        id: "msg_smoke",
        type: "message",
        status: "completed",
        role: "assistant",
        content: [{ type: "output_text", text: message, annotations: [] }],
      };
      sse("response.output_item.added", {
        output_index: 0,
        item: { ...item, status: "in_progress", content: [] },
      });
      sse("response.output_text.delta", {
        item_id: item.id,
        output_index: 0,
        content_index: 0,
        delta: message,
      });
      sse("response.output_item.done", { output_index: 0, item });
      sse("response.completed", {
        response: {
          id: `resp_${requests.length}`,
          status: "completed",
          output: [item],
          usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
        },
      });
    } else {
      sse("message_start", {
        message: {
          id: `msg_${requests.length}`,
          type: "message",
          role: "assistant",
          model: "claude-sonnet-4-6",
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 0 },
        },
      });
      sse("content_block_start", {
        index: 0,
        content_block: { type: "text", text: "" },
      });
      sse("content_block_delta", {
        index: 0,
        delta: { type: "text_delta", text: message },
      });
      sse("content_block_stop", { index: 0 });
      sse("message_delta", {
        delta: { stop_reason: "end_turn", stop_sequence: null },
        usage: { output_tokens: 1 },
      });
      sse("message_stop", {});
    }
    res.end();
  });
  const service = await startService({
    root: cwd,
    storage,
    workerPath: resolve("dist/analysis-worker.mjs"),
    embeddingDirectory: join(directory, "embeddings"),
    editorProject: true,
  });
  await new Promise<void>((ready) => model.listen(0, "127.0.0.1", ready));
  const address = model.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}`;
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) =>
        !/^(CODEX|CHATGPT|OPENAI|AZURE_OPENAI|CLAUDE|ANTHROPIC|BOB)_/i.test(
          key,
        ),
    ),
  );
  Object.assign(env, {
    HOME: profile,
    USERPROFILE: profile,
    CODEX_HOME: profile,
    CLAUDE_CONFIG_DIR: profile,
    BOB_HOME: profile,
    ANTHROPIC_BASE_URL: url,
    ANTHROPIC_API_KEY: auth,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  });
  await writeFile(
    join(profile, "config.toml"),
    `model_provider = "offline_smoke"\nmodel = "offline-smoke"\napproval_policy = "never"\nsandbox_mode = "read-only"\n[model_providers.offline_smoke]\nname = "Offline fixture"\nbase_url = "${url}/v1"\nwire_api = "responses"\nrequest_max_retries = 0\nstream_max_retries = 0\n[projects.${JSON.stringify(cwd)}]\ntrust_level = "trusted"\n`,
  );
  const mcp: McpServer = {
    name,
    command: process.execPath,
    args: [resolve("dist/mcp-proxy.mjs"), join(storage, `${provider}.json`)],
  };
  let response = "";
  const connection = agentConnections[provider](
    {
      executable: resolve(executable),
      args: script ? [resolve(script)] : [],
      cwd,
      env,
    },
    {
      text: (value) => {
        response += value;
      },
      permission: async () => false,
      disconnected: () => {},
    },
    mcp,
  );
  const deadline = setTimeout(() => void connection.close(), 60_000);
  try {
    try {
      await connection.open();
    } catch (error) {
      if (
        provider !== "bob" ||
        !(error instanceof Error) ||
        !/authentication required/i.test(error.message)
      )
        throw error;
      console.log(
        "Bob Shell ACP initialized. The isolated profile reached the session/new authentication requirement.",
      );
      return;
    }
    for (const [index, prompt] of [
      "Contextory native dispatch probe",
      "Contextory native follow-up probe",
    ].entries()) {
      response = "";
      await connection.prompt(prompt);
      assert.match(
        response,
        new RegExp(`Contextory native smoke reply ${index + 1}`),
      );
      assert.ok(
        requests.at(-1)?.includes(prompt),
        "Native request contains the submitted prompt",
      );
      if (index === 0)
        assert.ok(
          requests[0].includes("contextory_workspace_get"),
          "Native request contains the project MCP tool catalog",
        );
    }
    console.log(
      `${provider}: native prompt, response, follow-up and Contextory MCP discovery verified with a local model fixture.`,
    );
  } finally {
    clearTimeout(deadline);
    await connection.close();
    model.closeAllConnections();
    model.close();
    await service.close();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
