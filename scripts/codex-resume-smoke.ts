// Optional native-client qualification with a disposable profile and offline provider.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { configureProvider } from "../src/providers/registration";
import { startService } from "../src/service/server";
import { toolDefinitions } from "../src/contracts/tools";
import { resolveEditorProjectStorage } from "../src/storage/project-location";
import {
  carryCodexTrust,
  movedCodexThreads,
  resumeMovedCodexThread,
  withCodex,
} from "../src/providers/codex-relocation";

async function main() {
  const executable = process.argv[2];
  if (!executable)
    throw new Error(
      "Usage: node --import tsx scripts/codex-resume-smoke.ts <codex executable>",
    );
  await mkdir(resolve(".contextory-local"), { recursive: true });
  const directory = await realpath(
    await mkdtemp(resolve(".contextory-local/codex-resume-")),
  );
  const root = join(directory, "workspace"),
    projects = join(directory, "projects"),
    home = join(directory, "codex-home");
  await Promise.all([root, home].map((path) => mkdir(path)));
  const storage = await resolveEditorProjectStorage(root, projects);
  await writeFile(join(root, "main.ts"), "export const nativeSmoke = true;\n");
  await writeFile(
    join(home, "config.toml"),
    `model_provider = "offline_smoke"\nmodel = "offline-smoke"\n[model_providers.offline_smoke]\nname = "Offline fixture"\nbase_url = "http://127.0.0.1:9/v1"\nwire_api = "responses"\nrequest_max_retries = 0\nstream_max_retries = 0\n[projects.${JSON.stringify(root)}]\ntrust_level = "trusted"\n`,
  );
  const provider = {
    root,
    provider: "codex" as const,
    node: process.execPath,
    proxy: resolve("dist/mcp-proxy.mjs"),
    hook: resolve("dist/contextory-hook.mjs"),
    descriptor: join(storage, "codex.json"),
    hookDescriptor: join(storage, "codex-hook.json"),
    editorProjects: projects,
  };
  const registration = await configureProvider(provider);
  const options = {
    root,
    storage,
    workerPath: resolve("dist/analysis-worker.mjs"),
    embeddingDirectory: join(directory, "embeddings"),
    editorProject: true,
  };
  let service = await startService(options);
  const clients: ReturnType<typeof connect>[] = [];
  const env = { ...process.env, CODEX_HOME: home };
  // An isolated home and offline provider must never borrow the user's auth.
  for (const key of Object.keys(env))
    if (/^(?:OPENAI|AZURE_OPENAI|CODEX_API|CHATGPT)/.test(key)) delete env[key];
  function connect(cwd = directory) {
    const child = spawn(executable, ["app-server"], {
      cwd,
      env,
      windowsHide: true,
      stdio: "pipe",
    });
    let id = 0,
      stderr = "";
    const pending = new Map<
      number,
      { resolve(value: any): void; reject(error: Error): void }
    >();
    child.stderr.on("data", (data) => {
      stderr = (stderr + data).slice(-12000);
    });
    createInterface({ input: child.stdout }).on("line", (line) => {
      const packet = JSON.parse(line);
      if (packet.id !== undefined && pending.has(packet.id)) {
        const call = pending.get(packet.id)!;
        pending.delete(packet.id);
        if (packet.error) call.reject(new Error(JSON.stringify(packet.error)));
        else call.resolve(packet.result);
      } else if (packet.id !== undefined && packet.method) {
        child.stdin.write(
          JSON.stringify({
            id: packet.id,
            error: {
              code: -32601,
              message: "Interactive requests are outside this smoke test",
            },
          }) + "\n",
        );
      }
    });
    child.on("exit", (code) => {
      for (const item of pending.values())
        item.reject(new Error(`Codex exited ${code}: ${stderr}`));
      pending.clear();
    });
    child.on("error", (error) => {
      for (const item of pending.values()) item.reject(error);
      pending.clear();
    });
    return {
      async call(method: string, params: unknown = {}) {
        const requestId = ++id;
        return await new Promise<any>((resolve, reject) => {
          const timer = setTimeout(() => {
            pending.delete(requestId);
            reject(new Error(`${method} timed out: ${stderr}`));
          }, 30000);
          pending.set(requestId, {
            resolve: (value) => {
              clearTimeout(timer);
              resolve(value);
            },
            reject: (error) => {
              clearTimeout(timer);
              reject(error);
            },
          });
          child.stdin.write(
            JSON.stringify({ id: requestId, method, params }) + "\n",
          );
        });
      },
      async initialize() {
        const result = await this.call("initialize", {
          clientInfo: { name: "contextory_native_smoke", version: "1" },
          capabilities: { experimentalApi: true },
        });
        child.stdin.write(JSON.stringify({ method: "initialized" }) + "\n");
        return result;
      },
      async close() {
        if (child.exitCode !== null) return;
        child.stdin.end();
        await Promise.race([
          new Promise((resolve) => child.once("exit", resolve)),
          delay(3000),
        ]);
        if (child.exitCode === null) child.kill();
      },
    };
  }
  const report = {
    recordedAt: new Date().toISOString(),
    passed: false,
    checks: [] as string[],
    native: {} as unknown,
    error: undefined as string | undefined,
  };
  try {
    const first = connect();
    clients.push(first);
    report.native = await first.initialize();
    const thread = await first.call("thread/start", {
      cwd: root,
      ephemeral: false,
      approvalPolicy: "never",
      sandbox: "read-only",
    });
    const threadId = thread.thread.id;
    const inventory = await first.call("mcpServerStatus/list", { threadId });
    const server = inventory.data.find(
      (s: any) => s.name === registration.name,
    );
    assert.ok(server, JSON.stringify(inventory));
    assert.equal(Object.keys(server.tools).length, toolDefinitions().length);
    const call = (
      client: ReturnType<typeof connect>,
      tool: string,
      args: object = {},
    ) =>
      client.call("mcpServer/tool/call", {
        threadId,
        server: registration.name,
        tool,
        arguments: args,
      });
    const before = await call(first, "contextory_context_get");
    assert.ok(!before.isError, JSON.stringify(before));
    report.checks.push(
      "native thread discovers every workspace-scoped Contextory tool and calls MCP without a model turn",
    );
    await first.call("thread/inject_items", {
      threadId,
      items: [
        {
          type: "message",
          role: "user",
          content: [
            {
              type: "input_text",
              text: "Disposable reconnect smoke history; do not start a model turn.",
            },
          ],
        },
      ],
    });
    const projectId = service.app.ledger.projectId;
    await service.close();
    const resumedCall = call(first, "contextory_context_get");
    await delay(400);
    service = await startService(options);
    assert.ok(!(await resumedCall).isError);
    assert.equal(service.app.ledger.projectId, projectId);
    report.checks.push(
      "existing native thread's first MCP call recovers across delayed service restart",
    );
    await first.close();
    const reopened = connect();
    clients.push(reopened);
    await reopened.initialize();
    const resumed = await reopened.call("thread/resume", {
      threadId,
      cwd: root,
    });
    assert.equal(resumed.thread.id, threadId);
    const after = await reopened.call("mcpServerStatus/list", { threadId });
    assert.equal(
      Object.keys(
        after.data.find((s: any) => s.name === registration.name).tools,
      ).length,
      toolDefinitions().length,
    );
    assert.ok(!(await call(reopened, "contextory_context_get")).isError);
    report.checks.push(
      "a fresh native app-server process resumes persisted history and recovers the full tool inventory and MCP calls",
    );
    assert.ok(resumed.thread.path);
    // The native history picker only lists threads with a submitted user event.
    await reopened.call("turn/start", {
      threadId,
      input: [
        {
          type: "text",
          text: "Disposable offline user message",
          text_elements: [],
        },
      ],
    });
    for (let attempt = 0; ; attempt++) {
      if (
        (await readFile(resumed.thread.path, "utf8")).includes(
          "Disposable offline user message",
        )
      )
        break;
      assert.ok(attempt < 40, "The disposable native turn did not settle");
      await delay(150);
    }
    await reopened.call("turn/interrupt", { threadId }).catch(() => undefined);
    await reopened.close();
    await service.close();
    const moved = join(directory, "renamed workspace");
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(root, moved);
        break;
      } catch (error) {
        if (
          attempt >= 20 ||
          !["EBUSY", "EPERM", "EACCES"].includes(
            (error as NodeJS.ErrnoException).code ?? "",
          )
        )
          throw error;
        await delay(150);
      }
    }
    assert.equal(await resolveEditorProjectStorage(moved, projects), storage);
    service = await startService({ ...options, root: moved });
    assert.equal(service.app.ledger.projectId, projectId);
    const movedRegistration = await configureProvider({
      ...provider,
      root: moved,
    });
    assert.equal(movedRegistration.name, registration.name);
    const configBefore = await readFile(join(home, "config.toml"), "utf8");
    assert.ok(!configBefore.includes("renamed workspace"));
    await withCodex(
      executable,
      moved,
      async (rpc) => {
        assert.equal(
          await carryCodexTrust(rpc, join(directory, "unrelated"), moved),
          false,
        );
        assert.equal(await carryCodexTrust(rpc, root, moved), true);
        assert.equal(await carryCodexTrust(rpc, root, moved), false);
        const thread = (await movedCodexThreads(rpc, [root])).find(
          (item) => item.id === threadId,
        );
        assert.ok(thread);
        assert.equal(
          await resumeMovedCodexThread(rpc, thread, moved),
          threadId,
        );
      },
      env,
    );
    const movedClient = connect(moved);
    clients.push(movedClient);
    await movedClient.initialize();
    const latest = await movedClient.call("thread/resume", {
      threadId,
      excludeTurns: true,
    });
    assert.equal(latest.thread.id, threadId);
    assert.equal(latest.cwd, moved);
    assert.equal(latest.thread.path, resumed.thread.path);
    assert.match(
      await readFile(latest.thread.path, "utf8"),
      /Disposable reconnect smoke history/,
    );
    const movedTools = await movedClient.call("mcpServerStatus/list", {
      threadId,
    });
    assert.ok(
      movedTools.data.some(
        (entry: any) =>
          entry.name === registration.name &&
          entry.tools.contextory_workspace_get,
      ),
    );
    assert.ok(!(await call(movedClient, "contextory_workspace_get")).isError);
    report.checks.push(
      "verified rename carries Codex folder trust and persists the same chat, history and MCP tools across native restart",
    );
    report.passed = true;
  } catch (error) {
    report.error = error instanceof Error ? error.stack : String(error);
    process.exitCode = 1;
  } finally {
    for (const client of clients.reverse()) await client.close();
    await service.close();
    await writeFile(
      join(directory, "report.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report, null, 2));
  }
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
