import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { Catalog } from "../../src/projects/lattix/catalog";
import {
  orderedGroupIds,
  orderedProjectIds,
} from "../../src/projects/lattix/collection";
import {
  GROUP_COLOR_NAMES,
  resolveGroupColor,
} from "../../src/projects/lattix/group-colors";
import {
  createProjectFolder,
  discover,
  inside,
  localTarget,
  readMetadata,
  run,
  saveNewMetadata,
  vsixArtifacts,
} from "../../src/projects/lattix/host";
import { inspectIntake } from "../../src/projects/lattix/intake";
import { metadataPath, metadataSchema } from "../../src/projects/lattix/model";
import type { Metadata } from "../../src/projects/lattix/model";

async function temporary(t: { after: (fn: () => Promise<void>) => void }) {
  const root = await mkdtemp(path.join(os.tmpdir(), "lattix-catalog-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

const metadata = (slug: string, title = slug): Metadata => ({
  schemaVersion: 1,
  slug,
  title,
  description: "Project fixture",
});

test("custom card order, pinning, and cross-group moves persist in the existing catalog format", async (t) => {
  const root = await temporary(t);
  const catalog = new Catalog(path.join(root, "catalog"));
  const target = async (name: string) => {
    const folder = path.join(root, name);
    await mkdir(folder);
    return localTarget(folder, "folder");
  };
  const zeta = await catalog.add(
    metadata("zeta", "Zeta"),
    await target("zeta"),
  );
  const alpha = await catalog.add(
    metadata("alpha", "Alpha"),
    await target("alpha"),
  );
  const work = await catalog.group("Work");
  const desk = await catalog.group("Desk");
  const child = await catalog.group("Nested", work.id);
  assert.equal(
    (await catalog.read()).layout,
    undefined,
    "existing catalogs have an implicit alphabetical order",
  );
  await catalog.dropCard({
    kind: "project",
    id: zeta.id,
    anchor: alpha.id,
    before: true,
  });
  await catalog.dropCard({
    kind: "group",
    id: work.id,
    anchor: desk.id,
    before: true,
  });
  const reopened = new Catalog(catalog.directory);
  assert.deepEqual(orderedProjectIds(await reopened.read()), [
    zeta.id,
    alpha.id,
  ]);
  assert.deepEqual(orderedGroupIds(await reopened.read()), [work.id, desk.id]);
  await reopened.sortCards("alphabetical");
  assert.deepEqual(orderedProjectIds(await catalog.read()), [
    alpha.id,
    zeta.id,
  ]);
  assert.deepEqual(orderedGroupIds(await catalog.read()), [desk.id, work.id]);
  await reopened.sortCards("custom");
  assert.deepEqual(orderedProjectIds(await catalog.read()), [
    zeta.id,
    alpha.id,
  ]);

  await catalog.place(alpha.id, child.id);
  await catalog.dropCard({
    kind: "project",
    id: zeta.id,
    parent: child.id,
    anchor: alpha.id,
    before: true,
  });
  await catalog.place(zeta.id, desk.id);
  await Promise.all([
    catalog.pin("project", zeta.id, true),
    reopened.pin("group", child.id, true),
  ]);
  const pinnedProject = `project:${zeta.id}`;
  const pinnedGroup = `group:${child.id}`;
  await catalog.dropCard({
    kind: "pinned",
    id: pinnedGroup,
    anchor: pinnedProject,
    before: true,
  });
  const state = await reopened.read();
  assert.deepEqual(state.layout?.pins, [pinnedGroup, pinnedProject]);
  assert.deepEqual(orderedProjectIds(state, child.id), [zeta.id, alpha.id]);
  assert.equal(
    state.groups.find((group) => group.id === child.id)?.parent,
    work.id,
  );
  await reopened.pin("project", zeta.id, false);
  await reopened.dropCard({
    kind: "project",
    id: zeta.id,
    from: child.id,
    parent: desk.id,
  });
  assert.deepEqual((await catalog.read()).placements, [
    { projectId: alpha.id, groupId: child.id },
    { projectId: zeta.id, groupId: desk.id },
  ]);
  await catalog.removeGroup(child.id);
  assert.deepEqual((await reopened.read()).layout?.pins, []);
});

test("concurrent catalog writes keep both projects and share the identity across placements", async (t) => {
  const root = await temporary(t);
  const one = new Catalog(path.join(root, "catalog"));
  const two = new Catalog(path.join(root, "catalog"));
  const folders = await Promise.all(
    ["alpha", "beta"].map(async (name) => {
      const folder = path.join(root, name);
      await mkdir(folder);
      return localTarget(folder, "folder");
    }),
  );
  const [alpha, beta] = await Promise.all([
    one.add(metadata("alpha"), folders[0]),
    two.add(metadata("beta"), folders[1]),
  ]);
  assert.notEqual(alpha.id, beta.id);
  assert.deepEqual(
    (await one.read()).projects.map((project) => project.metadata.slug).sort(),
    ["alpha", "beta"],
  );
  const parent = await one.group("Work");
  const child = await one.group("Libraries", parent.id, alpha.id);
  await two.place(alpha.id, parent.id);
  await one.edit(alpha.id, metadata("alpha", "Renamed"));
  await two.place(alpha.id, undefined, child.id);
  const result = await one.read();
  assert.deepEqual(result.placements, [
    { projectId: alpha.id, groupId: parent.id },
  ]);
  assert.equal(
    result.projects.find((project) => project.id === alpha.id)?.metadata.title,
    "Renamed",
  );
  await assert.rejects(two.edit(beta.id, metadata("alpha")), /already used/);
});

test("root group colors persist and new or legacy subgroups inherit the root family", async (t) => {
  const root = await temporary(t);
  const one = new Catalog(path.join(root, "catalog"));
  const two = new Catalog(path.join(root, "catalog"));
  const parent = await one.group("Work");
  const child = await two.group("Libraries", parent.id);
  assert.ok(parent.color && GROUP_COLOR_NAMES.includes(parent.color));
  assert.ok(child.color && GROUP_COLOR_NAMES.includes(child.color));
  assert.equal(child.color, parent.color);

  const legacyId = "legacy-group-id";
  assert.equal(
    resolveGroupColor({ id: legacyId }),
    "emerald",
    "legacy group colors must keep the original eight-token fallback",
  );
  await one.change((data) => {
    data.groups.push({ id: legacyId, name: "Legacy" });
    data.groups.push({
      id: "legacy-child",
      name: "Old child token",
      parent: legacyId,
      color: GROUP_COLOR_NAMES.find(
        (color) => color !== resolveGroupColor({ id: legacyId }),
      ),
    });
  });
  const firstRead = await one.read();
  const secondRead = await two.read();
  const firstParent = firstRead.groups.find((group) => group.id === parent.id)!;
  const secondParent = secondRead.groups.find(
    (group) => group.id === parent.id,
  )!;
  const legacy = secondRead.groups.find((group) => group.id === legacyId)!;
  const legacyChild = secondRead.groups.find(
    (group) => group.id === "legacy-child",
  )!;
  assert.equal(firstParent.color, parent.color);
  assert.equal(secondParent.color, parent.color);
  assert.equal(resolveGroupColor(firstParent, firstRead.groups), parent.color);
  assert.equal(resolveGroupColor(legacy), resolveGroupColor({ id: legacyId }));
  assert.equal(
    resolveGroupColor(legacyChild, secondRead.groups),
    resolveGroupColor(legacy, secondRead.groups),
  );
  assert.equal(
    JSON.parse(await readFile(one.path, "utf8")).groups.find(
      (group: { id: string }) => group.id === legacyId,
    ).color,
    undefined,
  );

  const anotherRoot = await one.group("Another group");
  const afterRoot = await two.read();
  assert.equal(
    afterRoot.groups.find((group) => group.id === parent.id)?.color,
    parent.color,
  );
  assert.equal(
    anotherRoot.color,
    afterRoot.groups.find((group) => group.id === anotherRoot.id)?.color,
  );
});

test("a repaired folder preserves the workspace association and original project ID", async (t) => {
  const root = await temporary(t);
  const catalog = new Catalog(path.join(root, "catalog"));
  const folder = path.join(root, "original");
  await mkdir(folder);
  const target = await localTarget(folder, "folder");
  const project = await catalog.add(metadata("repair"), target);
  const workspace = path.join(root, "dev.code-workspace");
  await writeFile(
    workspace,
    JSON.stringify({ folders: [{ path: "original" }] }),
  );
  const saved = await localTarget(workspace, "workspace");
  await catalog.link(project.id, saved);
  await catalog.change((data) =>
    data.dependencies.push({
      id: "relationship",
      providerId: "provider",
      root: folder,
      consumerId: project.id,
      resource: "git:" + path.join(folder, "library"),
      destination: "library",
      source: { manager: "git", url: "https://github.com/example/library" },
      status: "current",
      installed: "known-commit",
      operations: [],
      changes: [],
    }),
  );
  const moved = path.join(root, "moved");
  await mkdir(moved);
  await catalog.link(project.id, await localTarget(moved, "folder"), target.id);
  const reloadedData = await catalog.read();
  const [reloaded] = reloadedData.projects;
  assert.equal(reloaded.id, project.id);
  assert.deepEqual(
    reloaded.targets.map((item) => [item.id, item.label]),
    [
      [target.id, moved],
      [saved.id, workspace],
    ],
  );
  assert.equal(reloadedData.dependencies[0].root, moved);
  assert.equal(reloadedData.dependencies[0].installed, "known-commit");
});

test("discovery uses depth and excludes dependencies, while metadata stays inside the selected project", async (t) => {
  const root = await temporary(t);
  await mkdir(path.join(root, "work", "child"), { recursive: true });
  await mkdir(path.join(root, "node_modules", "library"), { recursive: true });
  await writeFile(path.join(root, "work", "child", "package.json"), "{}");
  await writeFile(
    path.join(root, "node_modules", "library", "package.json"),
    "{}",
  );
  await writeFile(path.join(root, "root.code-workspace"), "{}");
  assert.deepEqual(
    (await discover(root, 1)).map((item) => item.marker),
    ["VS Code workspace"],
  );
  assert.deepEqual(
    (await discover(root, 2)).map((item) => item.marker).sort(),
    ["VS Code workspace", "npm manifest"],
  );
  assert.equal(
    metadataSchema.safeParse({
      ...metadata("x"),
      documentation: [
        { label: "Invalid", format: "markdown", path: "../README.md" },
      ],
    }).success,
    false,
  );
  const outside = path.join(
    path.dirname(root),
    path.basename(root) + "-outside",
  );
  await writeFile(outside, "outside");
  t.after(() => rm(outside, { force: true }));
  await assert.rejects(inside(root, "../" + path.basename(outside)), /outside/);
});

test("New Project writes a portable manifest and initializes Git at exactly that root", async (t) => {
  const root = await temporary(t);
  const project = await createProjectFolder(root, metadata("workshop"));
  const manifest = await readMetadata(project.label);
  assert.equal(manifest?.slug, "workshop");
  assert.match(manifest?.projectId ?? "", /^[0-9a-f-]{36}$/);
  assert.equal(
    path.resolve(
      await run("git", ["rev-parse", "--show-toplevel"], project.label),
    ),
    project.label,
  );
  await assert.rejects(
    createProjectFolder(root, metadata("workshop")),
    /EEXIST/,
  );
  await assert.rejects(
    saveNewMetadata(project.label, metadata("replacement")),
    /EEXIST/,
  );
  assert.equal((await readMetadata(project.label))?.slug, "workshop");
});

test("folder metadata follows the manifest across catalogs and rejects stale or malformed writes", async (t) => {
  const root = await temporary(t);
  const folder = path.join(root, "portable");
  await mkdir(folder);
  const target = await localTarget(folder, "folder");
  const catalog = new Catalog(path.join(root, "catalog"));
  const added = await catalog.add(
    metadata("portable"),
    target,
    undefined,
    undefined,
    null,
  );
  const manifest = path.join(folder, metadataPath);
  const original = (await readMetadata(folder))!;
  assert.equal(original.title, "portable");
  assert.ok(original.projectId);
  const externallyEdited = {
    ...original,
    title: "Edited on disk",
    custom: { retained: true },
  };
  await writeFile(manifest, JSON.stringify(externallyEdited));
  assert.equal(
    (await catalog.read()).projects[0].metadata.title,
    "Edited on disk",
  );
  await assert.rejects(
    catalog.edit(added.id, metadata("portable", "Stale"), {
      baseline: added,
      manifest: original,
    }),
    /changed/,
  );
  const newer = new Catalog(path.join(root, "another-catalog"));
  const preview = await inspectIntake(target, []);
  const restored = await newer.add(
    preview.metadata,
    target,
    undefined,
    undefined,
    preview.manifest ?? null,
  );
  assert.deepEqual(restored.metadata, externallyEdited);
  assert.equal(
    await readFile(manifest, "utf8"),
    JSON.stringify(externallyEdited),
  );
  await writeFile(manifest, "{ malformed");
  assert.ok((await inspectIntake(target, [])).issue);
  await assert.rejects(
    catalog.edit(added.id, metadata("portable", "Replacement")),
  );
  assert.equal(await readFile(manifest, "utf8"), "{ malformed");
});

test("intake uses a matching Git remote, offers a different remote and ignores parent repositories", async (t) => {
  const root = await temporary(t);
  const folder = path.join(root, "Atlas Tools");
  const child = path.join(folder, "nested");
  await mkdir(child, { recursive: true });
  await run("git", ["init", "--quiet"], folder);
  const different = "https://example.test/team/other.git";
  const matching = "git@example.test:team/atlas-tools.git";
  await run("git", ["remote", "add", "origin", different], folder);
  const target = await localTarget(folder, "folder");
  const offered = await inspectIntake(target, []);
  assert.equal(offered.repositorySuggestion, different);
  assert.equal(offered.metadata.repository, undefined);
  await run("git", ["remote", "add", "upstream", matching], folder);
  await run(
    "git",
    [
      "remote",
      "add",
      "private",
      "https://user:secret@example.test/team/AtlasTools.git",
    ],
    folder,
  );
  assert.equal(
    (await inspectIntake(target, [])).metadata.repository?.url,
    matching,
  );
  assert.equal(
    (await inspectIntake(await localTarget(child, "folder"), []))
      .repositorySuggestion,
    undefined,
  );
  await saveNewMetadata(folder, {
    ...metadata("atlas-tools"),
    repository: { url: different },
  });
  assert.equal(
    (await inspectIntake(target, [])).metadata.repository?.url,
    different,
  );
});

test("VSIX selection uses embedded semantic versions, rejects invalid artifacts and locates declared files", async (t) => {
  const root = await temporary(t);
  await mkdir(path.join(root, "dist"));
  await mkdir(path.join(root, "custom"));
  const makeVsix = (version: string) =>
    zipSync({
      "extension/package.json": strToU8(
        JSON.stringify({
          name: "fixture",
          publisher: "example",
          version,
          engines: { vscode: "^1.104.0" },
        }),
      ),
      "extension.vsixmanifest": strToU8("<fixture/>"),
    });
  await writeFile(
    path.join(root, "dist", "latest-by-name-99.vsix"),
    makeVsix("1.2.0"),
  );
  await writeFile(
    path.join(root, "custom", "early-by-name.vsix"),
    makeVsix("1.12.0"),
  );
  await writeFile(path.join(root, "invalid.vsix"), "invalid archive");
  const artifacts = await vsixArtifacts(root, {
    ...metadata("vsix"),
    extension: { vsix: ["custom/early-by-name.vsix"] },
  });
  assert.deepEqual(
    artifacts.map((item) => [item.id, item.version]),
    [
      ["example.fixture", "1.12.0"],
      ["example.fixture", "1.2.0"],
    ],
  );
  assert.equal((await readFile(artifacts[1].path)).length > 0, true);
});
