import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, writeFile, symlink } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { application } from "../helpers";
import { dependencyGraph } from "../../src/projects/dependency-graph";
import type { CatalogData, Project } from "../../src/projects/lattix/model";

test("mapped libraries discover reverse consumers, transitive paths and cycles from current manifests", async (t) => {
  const f = await application(t),
    projects: Project[] = [];
  for (const [id, pkg] of [
    [
      "taskwright",
      { name: "@tools/taskwright", dependencies: { "ui-kit": "^2" } },
    ],
    ["ui", { name: "ui-kit", devDependencies: { "@tools/taskwright": "^1" } }],
    [
      "app",
      { name: "customer-app", dependencies: { "@tools/taskwright": "^1" } },
    ],
  ] as const) {
    const root = join(f.directory, id);
    await mkdir(root);
    await writeFile(join(root, "package.json"), JSON.stringify(pkg));
    projects.push({
      id,
      metadata: { schemaVersion: 1, slug: id, title: id, description: id },
      targets: [
        {
          id,
          kind: "folder",
          uri: pathToFileURL(root).href,
          key: root,
          label: root,
        },
      ],
    });
  }
  const data: CatalogData = {
    version: 1,
    projects,
    dependencies: [],
    groups: [],
    placements: [],
    discovery: { ignored: [], seen: [] },
  };
  const graph = await dependencyGraph(data);
  assert.deepEqual(
    graph.edges.map((e) => [e.consumerId, e.providerId]),
    [
      ["app", "taskwright"],
      ["taskwright", "ui"],
      ["ui", "taskwright"],
    ],
  );
  assert.equal(graph.edges[0].evidence[0].kind, "declared");
  assert.equal(graph.edges[0].evidence[0].path, "package.json");
  await writeFile(
    join(f.directory, "app", "package.json"),
    JSON.stringify({ name: "customer-app" }),
  );
  assert.equal(
    (await dependencyGraph(data)).edges.some((e) => e.consumerId === "app"),
    false,
  );
});

test("graph preserves recorded evidence, normalizes Python names and refuses ambiguous or redirected manifests", async (t) => {
  const f = await application(t),
    root = join(f.directory, "python");
  await mkdir(root);
  await writeFile(
    join(root, "requirements.txt"),
    "Task_Wright>=1\n-r extra.txt\n",
  );
  const project = (id: string, name?: string): Project => ({
    id,
    metadata: {
      schemaVersion: 1,
      slug: id,
      title: id,
      description: id,
      ...(name ? { install: [{ manager: "pip", name }] } : {}),
    },
    targets: [],
  });
  const consumer = project("consumer");
  consumer.targets = [
    {
      id: "target",
      kind: "folder",
      uri: pathToFileURL(root).href,
      key: root,
      label: root,
    },
  ];
  const data: CatalogData = {
    version: 1,
    projects: [project("provider", "task-wright"), consumer],
    dependencies: [],
    groups: [],
    placements: [],
    discovery: { ignored: [], seen: [] },
  };
  assert.equal((await dependencyGraph(data)).edges[0].providerId, "provider");
  data.projects.push(project("duplicate", "task.wright"));
  const ambiguous = await dependencyGraph(data);
  assert.equal(ambiguous.edges.length, 0);
  assert.ok(ambiguous.gaps.some((g) => /Ambiguous/.test(g.detail)));
  const external = join(f.directory, "external.json");
  await writeFile(
    external,
    JSON.stringify({ name: "private", dependencies: {} }),
  );
  await symlink(external, join(root, "package.json"), "file").catch(
    () => undefined,
  );
  const linked = await dependencyGraph(data);
  assert.equal(linked.nodes.length, 3);
  assert.ok(linked.gaps.some((g) => /extra.txt/.test(g.detail)));
  assert.ok(!JSON.stringify(linked.nodes).includes("private"));
});
