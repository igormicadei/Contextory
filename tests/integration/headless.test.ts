import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { access, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fixture, claimed, operationId } from "../helpers";
import type { Entity } from "../../src/contracts/model";
import { toolDefinitions } from "../../src/contracts/tools";
import { startService } from "../../src/service/server";
import { ReleaseGit } from "../../src/releases/git";
import {
  agentInstructions,
  retrievalGuidance,
  workflowGuidance,
} from "../../src/agents/instructions";

const exec = promisify(execFile),
  cli = resolve("dist/contextory.mjs");

test("headless disk inspection agrees with the standalone CLI", async (t) => {
  const f = await fixture(t);
  const client = new Client({ name: "disk-usage", version: "1" });
  f.cleanups.push(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [cli, "mcp", "--root", f.root, "--storage", f.storage],
      stderr: "pipe",
    }),
  );
  const tool = (await client.listTools()).tools.find(
    (tool) => tool.name === "contextory_disk_usage_get",
  );
  assert.equal(tool?.annotations?.readOnlyHint, true);
  const result = await client.callTool({
    name: "contextory_disk_usage_get",
    arguments: { paths: ["main.ts"] },
  });
  assert.ok(!result.isError, JSON.stringify(result));
  const disk = JSON.parse((result.content as { text: string }[])[0].text);
  assert.deepEqual(disk.locations, [
    {
      path: "main.ts",
      bytes: 39,
      files: 1,
      skipped: 0,
      missing: false,
      partial: false,
    },
  ]);
  const run = await exec(
    process.execPath,
    [cli, "disk-usage", "main.ts", "--root", f.root],
    {
      windowsHide: true,
      timeout: 15_000,
    },
  );
  assert.deepEqual(JSON.parse(run.stdout).locations, disk.locations);
});

test("standalone headless MCP advertises and executes hook-only recovery without an editor", async (t) => {
  const f = await fixture(t);
  const client = new Client({ name: "hook-recovery", version: "1" });
  f.cleanups.push(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [cli, "mcp", "--root", f.root, "--storage", f.storage],
      stderr: "pipe",
    }),
  );
  const tool = (await client.listTools()).tools.find(
    (tool) => tool.name === "contextory_hooks_rebuild",
  );
  assert.ok(tool);
  assert.equal(tool.annotations?.readOnlyHint, false);
  const result = await client.callTool({
    name: "contextory_hooks_rebuild",
    arguments: { operationId: operationId(), provider: "claude" },
  });
  assert.ok(!result.isError, JSON.stringify(result));
  const body = JSON.parse((result.content as { text: string }[])[0].text);
  assert.equal(body.provider, "claude");
  assert.deepEqual(body.changedFiles, [".claude/settings.local.json"]);
  await access(join(f.storage, "runtime/contextory-hook.mjs"));
  await assert.rejects(access(join(f.root, ".mcp.json")), { code: "ENOENT" });
});

test("headless MCP and CLI share project releases without a request or lease and retain plans across restart", async (t) => {
  const f = await fixture(t),
    git = new ReleaseGit(f.root);
  await mkdir(join(f.root, "docs", "releases"), { recursive: true });
  await git.run(["init", "-b", "main"]);
  await git.run(["config", "user.name", "Fixture"]);
  await git.run(["config", "user.email", "fixture@example.invalid"]);
  await git.run(["-c", "commit.gpgsign=false", "add", "."]);
  await git.run([
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-m",
    "feat: initial",
  ]);
  const service = await startService({ ...f, headless: true });
  f.cleanups.push(() => service.close());
  const client = new Client({ name: "release-automation", version: "1" });
  f.cleanups.push(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        cli,
        "mcp",
        "--root",
        f.root,
        "--descriptor",
        join(f.storage, "generic.json"),
      ],
      stderr: "pipe",
    }),
  );
  const call = async (name: string, args: object) => {
    const result = await client.callTool({
      name,
      arguments: args as Record<string, unknown>,
    });
    assert.ok(!result.isError, JSON.stringify(result));
    return JSON.parse((result.content as { text: string }[])[0].text);
  };
  const catalog = (await client.listTools()).tools;
  assert.equal(
    catalog.find((t) => t.name === "contextory_version_get")?.annotations
      ?.readOnlyHint,
    true,
  );
  assert.equal(
    catalog.find((t) => t.name === "contextory_release_change")?.annotations
      ?.openWorldHint,
    true,
  );
  const reconcile = catalog.find(
    (t) => t.name === "contextory_release_reconcile",
  );
  assert.equal(reconcile?.annotations?.readOnlyHint, false);
  const rejectedReconcile = await client.callTool({
    name: "contextory_release_reconcile",
    arguments: {
      operationId: operationId(),
      id: "REL-missing",
      expectedRevision: 1,
      expectedTagObject: "a".repeat(40),
      expectedCommit: "b".repeat(40),
      reason: "Verify headless service routing.",
    },
  });
  assert.equal(rejectedReconcile.isError, true);
  assert.equal(
    JSON.parse((rejectedReconcile.content as { text: string }[])[0].text).code,
    "NOT_FOUND",
  );
  const status = await call("contextory_version_get", {});
  assert.equal(status.currentVersion, "0.0.0");
  const plan = await call("contextory_release_prepare", {
    operationId: operationId(),
    releaseNotes:
      "This release improves headless version tracking and preserves the release plan across service restarts.",
  });
  assert.equal(plan.state, "prepared");
  assert.equal(plan.data.version, "0.1.0");
  await client.close();
  await service.close();
  const run = async (...args: string[]) =>
    JSON.parse(
      (
        await exec(
          process.execPath,
          [cli, ...args, "--root", f.root, "--storage", f.storage],
          { windowsHide: true, timeout: 30000 },
        )
      ).stdout,
    );
  assert.equal((await run("versions")).releases.items[0].id, plan.id);
  const cancelled = await run("release-cancel", plan.id, String(plan.revision));
  assert.equal(cancelled.state, "cancelled");
  await assert.rejects(
    exec(
      process.execPath,
      [
        cli,
        "release-reconcile",
        "REL-missing",
        "1",
        "a".repeat(40),
        "b".repeat(40),
        "verify headless CLI routing",
        "--root",
        f.root,
        "--storage",
        f.storage,
      ],
      { windowsHide: true, timeout: 30000 },
    ),
    /Record REL-missing was not found/,
  );
  assert.equal(await git.dirty(), "");
});
test("headless MCP discovers and uses catalog migration and documentation without granting human approval", async (t) => {
  const f = await fixture(t);
  const client = new Client({ name: "documentation-client", version: "1" });
  f.cleanups.push(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [cli, "mcp", "--root", f.root, "--storage", f.storage],
      stderr: "pipe",
    }),
  );
  const call = async (name: string, args: object) => {
    const result = await client.callTool({
      name,
      arguments: args as Record<string, unknown>,
    });
    assert.ok(!result.isError, JSON.stringify(result));
    return JSON.parse((result.content as { text: string }[])[0].text);
  };
  assert.ok(
    (await client.listTools()).tools.some(
      (t) =>
        t.name === "contextory_project_export" && t.annotations?.readOnlyHint,
    ),
  );
  const work = await claimed(call);
  const migration = await call("contextory_catalog_migrate", {
    operationId: operationId(),
    specId: work.spec.id,
    leaseId: work.leaseId,
    limit: 10,
  });
  assert.equal(migration.migration.state, "scanned");
  const entry = (await call("contextory_catalog_get", { inventory: true }))
    .records[0] as Entity;
  const rejected = await client.callTool({
    name: "contextory_catalog_review",
    arguments: {
      operationId: operationId(),
      id: entry.id,
      expectedRevision: 1,
      action: "approve",
      reason: "Agent attempts self-approval",
      human: true,
    },
  });
  assert.equal(rejected.isError, true);
  assert.equal(
    JSON.parse((rejected.content as { text: string }[])[0].text).code,
    "FORBIDDEN",
  );
  const exported = await call("contextory_project_export", {
    section: "records",
    entityId: entry.id,
  });
  assert.equal(exported.items[0].state, "observed");
});
test("headless CLI persists source knowledge and exposes impact, paths and architecture", async (t) => {
  const f = await fixture(t);
  const run = async (...args: string[]) =>
    JSON.parse(
      (
        await exec(
          process.execPath,
          [cli, ...args, "--root", f.root, "--storage", f.storage],
          { timeout: 30000, windowsHide: true },
        )
      ).stdout,
    );
  const first = await run("index");
  assert.equal(first.state, "ready");
  const context = await run("context", "hello", "--budget", "512");
  assert.equal(context.symbols[0].name, "hello");
  assert.ok(Buffer.byteLength(JSON.stringify(context)) <= 1536);
  const impact = await run("impact", "source:main.ts#hello");
  assert.ok(impact.subject.title.includes("hello"));
  const path = await run("path", "main.ts", "source:main.ts#hello");
  assert.equal(path.found, true);
  const architecture = await run("architecture");
  assert.equal(architecture.entryPoints[0].path, "main.ts");
  assert.equal(architecture.status.snapshotId, first.snapshotId);
  const referenceRoot = join(f.directory, "legacy-cli");
  await mkdir(referenceRoot);
  await writeFile(
    join(referenceRoot, "main.ts"),
    "export function legacyEntry(){}",
  );
  const ref = await run("reference-add", referenceRoot, "--name", "CLI legacy");
  assert.equal((await run("references")).references[0].id, ref.id);
  assert.equal(
    (await run("context", "legacyEntry", "--codebase", ref.id)).codebase.root,
    referenceRoot,
  );
  assert.equal(
    (await run("architecture", "--codebase", ref.id)).entryPoints[0].path,
    "main.ts",
  );
  await run("reference-remove", ref.id);
  assert.equal((await run("references")).references.length, 0);
  await assert.rejects(access(join(f.storage, "service.lock")));
});

test("standalone stdio MCP runs without editor clients and releases its service on EOF", async (t) => {
  const f = await fixture(t);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [cli, "mcp", "--root", f.root, "--storage", f.storage],
    stderr: "pipe",
  });
  const client = new Client({ name: "generic-no-hooks", version: "1.0.0" });
  f.cleanups.push(() => client.close());
  await client.connect(transport);
  assert.equal(client.getInstructions(), agentInstructions);
  assert.deepEqual((await client.listTools()).tools, toolDefinitions());
  const briefResult = await client.callTool({
    name: "contextory_context_get",
    arguments: {},
  });
  assert.ok(!briefResult.isError, JSON.stringify(briefResult));
  let brief = JSON.parse((briefResult.content as { text: string }[])[0].text);
  if (brief.artifactId) {
    const artifactId = brief.artifactId as string;
    let offset = 0;
    let content = "";
    while (true) {
      const pageResult = await client.callTool({
        name: "contextory_entity_get",
        arguments: { id: artifactId, offset, limit: 50 },
      });
      assert.ok(!pageResult.isError, JSON.stringify(pageResult));
      const page = JSON.parse(
        (pageResult.content as { text: string }[])[0].text,
      );
      content += page.content;
      if (page.nextOffset === null) break;
      offset = page.nextOffset as number;
    }
    brief = JSON.parse(content);
  }
  assert.deepEqual(brief.retrieval, retrievalGuidance);
  assert.deepEqual(brief.workflow, workflowGuidance);
  const result = await client.callTool({
    name: "contextory_code_context_get",
    arguments: { query: "hello", budgetTokens: 512 },
  });
  assert.ok(!result.isError, JSON.stringify(result));
  const context = JSON.parse((result.content as { text: string }[])[0].text);
  assert.equal(context.symbols[0].name, "hello");
  const referenceRoot = join(f.directory, "reference");
  await mkdir(referenceRoot);
  await writeFile(
    join(referenceRoot, "main.ts"),
    "export function legacyEntry(){return 1}",
  );
  const added = await client.callTool({
    name: "contextory_codebase_change",
    arguments: {
      action: "add",
      root: referenceRoot,
      name: "Legacy",
      operationId: "headless-reference-add",
    },
  });
  assert.ok(!added.isError, JSON.stringify(added));
  const reference = JSON.parse((added.content as { text: string }[])[0].text);
  const scoped = await client.callTool({
    name: "contextory_code_context_get",
    arguments: { query: "legacyEntry", codebaseId: reference.id },
  });
  assert.ok(!scoped.isError, JSON.stringify(scoped));
  const referenceContext = JSON.parse(
    (scoped.content as { text: string }[])[0].text,
  );
  assert.equal(referenceContext.codebase.root, referenceRoot);
  assert.equal(referenceContext.symbols[0].name, "legacyEntry");
  await client.close();
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (
      await access(join(f.storage, "service.lock")).then(
        () => false,
        () => true,
      )
    )
      return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail("Headless service lock survived stdio EOF");
});

test("CLI attaches to a running service through its generic descriptor without stopping it", async (t) => {
  const f = await fixture(t),
    service = await startService({ ...f, headless: true });
  f.cleanups.push(() => service.close());
  const output = await exec(
    process.execPath,
    [
      cli,
      "context",
      "hello",
      "--root",
      f.root,
      "--descriptor",
      join(f.storage, "generic.json"),
    ],
    { timeout: 30000, windowsHide: true },
  );
  assert.equal(JSON.parse(output.stdout).symbols[0].name, "hello");
  assert.equal(service.app.dashboard().codebase?.state, "ready");
  await access(join(f.storage, "service.lock"));
});
