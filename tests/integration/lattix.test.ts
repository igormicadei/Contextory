import assert from "node:assert/strict";
import { test } from "node:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { LattixLink } from "../../src/service/lattix";
import { fixture } from "../helpers";

test("the optional Lattix MCP connection returns only the exact linked folder and its dependency observations", async (t) => {
  const { root, directory } = await fixture(t);
  const link = new LattixLink(root);
  assert.deepEqual(await link.get(), { status: "unavailable" });
  const script = join(directory, "lattix-mcp.mjs");
  const descriptor = join(directory, "lattix-fixture.json");
  const own = "62eac259-9b29-46b2-8ef4-09f943288bab";
  const foreign = "55c38168-e8bc-4138-8c03-47fdc6970c32";
  const dep = {
    id: "local",
    consumerId: own,
    root,
    providerId: foreign,
    source: { manager: "npm", name: "example" },
    status: "current",
    installed: "2.1.0",
  };
  await writeFile(
    descriptor,
    JSON.stringify({
      projects: [
        {
          id: foreign,
          metadata: { slug: "foreign-catalog" },
          targets: [{ kind: "folder", uri: pathToFileURL(directory).href }],
        },
        {
          id: own,
          metadata: { slug: "local-catalog" },
          targets: [{ kind: "folder", uri: pathToFileURL(root).href }],
        },
      ],
      dependencies: [dep, { ...dep, id: "unrelated", consumerId: foreign }],
      own,
    }),
  );
  await writeFile(
    script,
    `
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
const fixture = JSON.parse(readFileSync(process.argv[2], "utf8"));
for await (const line of createInterface({ input: process.stdin })) {
  const message = JSON.parse(line);
  if (message.id === undefined) continue;
  let result;
  if (message.method === "initialize")
    result = { protocolVersion: message.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "lattix-fixture", version: "1" } };
  if (message.method === "tools/list")
    result = { tools: ["lattix_projects_list", "lattix_dependencies_list"].map(name => ({ name, inputSchema: { type: "object" } })) };
  if (message.method === "tools/call") {
    const { name, arguments: args } = message.params;
    const data = name === "lattix_projects_list" ? { projects: fixture.projects, total: fixture.projects.length }
      : name === "lattix_dependencies_list" && args.projectId === fixture.own ? fixture.dependencies : null;
    result = { content: [{ type: "text", text: JSON.stringify(data) }] };
  }
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }) + "\\n");
}
`,
  );
  link.configure("editor", { node: process.execPath, script, descriptor });
  assert.deepEqual(await link.get(), {
    status: "connected",
    project: { id: own, root, metadata: { slug: "local-catalog" } },
    dependencies: [dep],
    partial: false,
  });
  await writeFile(
    descriptor,
    JSON.stringify({ projects: [], dependencies: [], own }),
  );
  assert.deepEqual(await link.get(), { status: "project-not-found" });
  link.configure("editor", undefined);
  assert.deepEqual(await link.get(), { status: "unavailable" });
});
