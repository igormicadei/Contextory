import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  access,
  copyFile,
  mkdir,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { fixture } from "../helpers";
import { auditProjects, diskUsage } from "../../src/storage/disk-usage.mjs";

const exec = promisify(execFile);

test("storage package listing excludes linked checkout copies and their private data", async (t) => {
  const { root } = await fixture(t);
  await copyFile(resolve(".vscodeignore"), join(root, ".vscodeignore"));
  await writeFile(join(root, "package.json"), JSON.stringify({
    name: "package-storage-fixture", publisher: "contextory-test",
    version: "1.0.0", engines: { vscode: "^1.95.0" },
  }));
  const files = [
    "dist/extension.js",
    "README.md",
    ".worktrees/task/notes.md",
    ".worktrees/task/node_modules/dependency/index.js",
    ".worktrees/task/.contextory-local/private.json",
    "modules/demo/.worktrees/task/private.json",
  ];
  for (const file of files) {
    await mkdir(resolve(root, file, ".."), { recursive: true });
    await writeFile(join(root, file), "fixture");
  }
  const { stdout } = await exec(process.execPath, [
    resolve("node_modules/@vscode/vsce/vsce"), "ls", "--no-dependencies",
  ], { cwd: root, windowsHide: true });
  const listed = stdout.trim().split(/\r?\n/).map((file) => file.replaceAll("\\", "/"));
  assert.ok(listed.includes("dist/extension.js"));
  assert.ok(listed.includes("README.md"));
  assert.deepEqual(listed.filter((file) => file.split("/").includes(".worktrees")), []);
});

test("Git ignores generated storage roots and keeps application binaries out of the index", async () => {
  const git = (...args: string[]) => exec("git", args, { windowsHide: true });
  const paths = [
    "build/probe.bin",
    "dist/extension.js",
    "packages/addon/dist/runtime.js",
    ".validation/run/runtime.dll",
    ".artifact/old-report.zip",
    ".artifacts/runs/probe/results/trace.zip",
    ".artifacts/runs/probe/fixtures/runtime.json",
    ".artifacts/runs/probe/scratch/copied-profile.zip",
    "test-results/run/trace.zip",
    ".contextory-local/host-smoke/run/user/settings.json",
    "artifacts/contextory-workspace-9.9.9.sha256",
    "release/app.exe",
    "release/SETUP.EXE",
    "release/app.vsix",
  ];
  const ignored = await git("check-ignore", "--no-index", "--", ...paths);
  assert.deepEqual(ignored.stdout.trim().split(/\r?\n/), paths);
  await assert.rejects(
    git(
      "check-ignore",
      "--no-index",
      "--",
      ".documentation/project.json",
      ".contextory/skills/contextory-storage/SKILL.md",
      "docs/DEVELOPMENT.md",
      "tests/fixtures/reusable.json",
    ),
    { code: 1, stdout: "" },
  );
  const tracked = await git(
    "ls-files",
    "--",
    "build",
    "dist",
    ".validation",
    ".artifact",
    ".artifacts",
    ".contextory-local",
    "test-results",
    "*.[Ee][Xx][Ee]",
    "*.[Vv][Ss][Ii][Xx]",
  );
  assert.equal(tracked.stdout, "");
});

test("disk audit discovers dot-prefixed folders and measures each default scope once", async (t) => {
  const { root, directory } = await fixture(t);
  for (const [folder, bytes] of [
    [".artifact", 2048],
    [".artifacts/runs/current/results", 512],
    [".documentation", 22],
    [".contextory-local/host-smoke", 861],
    [".contextory-local/vscode-cache", 93],
    [".git", 4096],
  ] as const) {
    await mkdir(join(root, folder), { recursive: true });
    await writeFile(join(root, folder, "sample"), Buffer.alloc(bytes));
  }
  await symlink(
    directory,
    join(root, ".linked"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const { locations } = await diskUsage(root);
  const measured = new Map(locations.map((item) => [item.path, item]));
  assert.equal(measured.get(".artifact")?.bytes, 2048);
  assert.equal(measured.get(".artifacts")?.bytes, 512);
  assert.equal(measured.get(".documentation")?.bytes, 22);
  assert.equal(measured.get(".contextory-local")?.bytes, 954);
  assert.equal(measured.get(".linked")?.skipped, 1);
  assert.equal(measured.has(".git"), false);
  assert.equal(
    locations.some(({ path }) => path.startsWith(".contextory-local/")),
    false,
  );
  const narrowed = await diskUsage(root, [".artifact"]);
  assert.deepEqual(
    narrowed.locations.map(({ path, bytes }) => [path, bytes]),
    [[".artifact", 2048]],
  );
});

test("disk audit counts known files and skips junctions and Git worktrees", async (t) => {
  const { root, directory } = await fixture(t);
  const output = join(root, "dist");
  const external = join(directory, "external");
  await mkdir(join(output, "checkout"), { recursive: true });
  await mkdir(external);
  await writeFile(join(output, "current.js"), "four");
  await writeFile(join(external, "outside.txt"), Buffer.alloc(8192));
  await writeFile(join(output, "checkout/.git"), "gitdir: fixture");
  await writeFile(join(output, "checkout/inside.txt"), Buffer.alloc(4096));
  await symlink(
    external,
    join(output, "junction"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const scan = await diskUsage(root, [
    "dist",
    "dist/junction/inside",
    "dist/checkout/inside.txt",
    "build",
  ]);
  assert.deepEqual(
    scan.locations.map(({ path, bytes, missing, skipped }) => [
      path,
      bytes,
      missing,
      skipped,
    ]),
    [
      ["dist", 4, false, 2],
      ["build", 0, true, 0],
      ["dist/checkout/inside.txt", 0, false, 1],
      ["dist/junction/inside", 0, false, 1],
    ],
  );
  assert.ok(scan.volume.capacityBytes >= scan.volume.availableBytes);
  await assert.rejects(diskUsage(root, ["dist/../.."]), /workspace-relative/);
});

test("storage baseline reports measured growth and build cleanup only removes owned outputs", async (t) => {
  const { root } = await fixture(t);
  const run = (script: string, ...args: string[]) =>
    exec(process.execPath, [resolve("scripts", script), ...args], {
      cwd: root,
      windowsHide: true,
    });
  await run("storage.mjs", "--record");
  await mkdir(join(root, "dist"));
  await writeFile(join(root, "dist/extension.js"), Buffer.alloc(1024));
  await writeFile(join(root, "dist/leave-me.txt"), "user");
  const result = JSON.parse((await run("storage.mjs")).stdout);
  assert.equal(
    result.changes.find((item: { path: string }) => item.path === "dist")
      .deltaBytes,
    1028,
  );
  assert.equal(result.growthAlert, false);
  const resources = join(root, "resources/documentation");
  await mkdir(resources, { recursive: true });
  await copyFile(
    resolve("resources/documentation/PROVENANCE.json"),
    join(resources, "PROVENANCE.json"),
  );
  const caches = join(root, "dist/documentation/runtime/__pycache__");
  await mkdir(caches, { recursive: true });
  await writeFile(join(caches, "core.cpython-314.pyc"), "generated");
  await writeFile(join(caches, "custom.cpython-314.pyc"), "user");
  await writeFile(join(root, "dist/.git"), "gitdir: checkout fixture");
  await assert.rejects(run("build.mjs", "--clean"), /contains a Git checkout/);
  await access(join(root, "dist/extension.js"));
  await unlink(join(root, "dist/.git"));
  await run("build.mjs", "--clean");
  await assert.rejects(access(join(root, "dist/extension.js")), {
    code: "ENOENT",
  });
  await access(join(root, "dist/leave-me.txt"));
  await assert.rejects(access(join(caches, "core.cpython-314.pyc")), {
    code: "ENOENT",
  });
  await access(join(caches, "custom.cpython-314.pyc"));
});

test("collection audit ranks measured project output without scanning linked projects", async (t) => {
  const { root } = await fixture(t);
  for (const [project, bytes] of [
    ["small", 1],
    ["large", 1024],
    [".hidden-project", 128],
    [".git", 4096],
  ] as const) {
    await mkdir(join(root, project, "test-results"), { recursive: true });
    await writeFile(
      join(root, project, "test-results/report.zip"),
      Buffer.alloc(bytes),
    );
  }
  await symlink(
    join(root, "large"),
    join(root, "large-alias"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const audit = await auditProjects(root, true);
  assert.equal(audit.mode, "full");
  assert.deepEqual(
    audit.projects.map(({ root, sampledBytes }) => [root, sampledBytes]),
    [
      [join(root, "large"), 1024],
      [join(root, ".hidden-project"), 128],
      [join(root, "small"), 1],
    ],
  );
  assert.match(audit.agentAction, /authorized cleanup/);
});

test("retention only proposes older package bytes present on a published stable release", async (t) => {
  const { root } = await fixture(t);
  const module = pathToFileURL(resolve("scripts/retain-release.mjs")).href;
  const { planRetention } = await import(module);
  const asset = (version: string, suffix: string, bytes: string) => ({
    name: `contextory-workspace-${version}.${suffix}`,
    digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    state: "uploaded",
  });
  const release = (version: string, ...assets: ReturnType<typeof asset>[]) => ({
    tag_name: `v${version}`,
    draft: false,
    prerelease: false,
    assets,
  });
  const latest = release(
    "2.0.0",
    asset("2.0.0", "vsix", "stable"),
    asset("2.0.0", "sha256", "checksum"),
  );
  const exact = asset("1.0.0", "vsix", "older");
  const tracked = asset("1.0.0", "sha256", "tracked");
  const different = asset("1.1.0", "vsix", "shipped");
  const preview = asset("1.2.0", "vsix", "preview");
  for (const [item, bytes] of [
    [exact, "older"],
    [tracked, "tracked"],
    [different, "development"],
    [preview, "preview"],
  ] as const)
    await writeFile(join(root, item.name), bytes);
  const plan = await planRetention(
    root,
    latest,
    [
      release("1.0.0", exact, tracked),
      release("1.1.0", different),
      { ...release("1.2.0", preview), prerelease: true },
    ],
    new Set([tracked.name]),
  );
  assert.deepEqual(
    plan.retire.map((item: { name: string }) => item.name),
    [exact.name],
  );
  assert.deepEqual(
    plan.preserved.map((item: { name: string }) => item.name).sort(),
    [tracked.name, different.name, preview.name].sort(),
  );
  assert.deepEqual(
    plan.keep,
    latest.assets.map((item) => item.name),
  );

  const verified = {
    tag: latest.tag_name,
    digests: new Map(latest.assets.map(({ name, digest }) => [name, digest])),
  };
  const addedRelease = release(
    "3.0.0",
    asset("3.0.0", "vsix", "next"),
    asset("3.0.0", "sha256", "next checksum"),
  );
  await assert.rejects(
    planRetention(root, addedRelease, [latest], new Set(), verified),
    /changed after verification/,
  );
  await assert.rejects(
    planRetention(
      root,
      {
        ...latest,
        assets: [asset("2.0.0", "vsix", "replacement"), latest.assets[1]],
      },
      [],
      new Set(),
      verified,
    ),
    /changed after verification/,
  );
});

test("release retention retires an exact published preview and preserves a different build", async (t) => {
  const { root } = await fixture(t);
  const module = pathToFileURL(resolve("scripts/retain-release.mjs")).href;
  const { retireVerifiedPreview } = await import(module);
  const names = [
    "contextory-workspace-2.0.0.vsix",
    "contextory-workspace-2.0.0.sha256",
  ];
  const hash = (bytes: string) =>
    createHash("sha256").update(bytes).digest("hex");
  const checksum = `${hash("released")}  ${names[0]}\n`;
  const published = new Map([
    [names[0], "sha256:" + hash("released")],
    [names[1], "sha256:" + hash(checksum)],
  ]);
  await writeFile(join(root, names[0]), "unpublished");
  await writeFile(join(root, names[1]), checksum);
  assert.deepEqual(await retireVerifiedPreview(root, names, published), []);
  await access(join(root, names[0]));
  await access(join(root, names[1]));

  await writeFile(join(root, names[0]), "released");
  assert.deepEqual(await retireVerifiedPreview(root, names, published), names);
  for (const name of names) {
    await assert.rejects(access(join(root, name)), { code: "ENOENT" });
  }
  assert.deepEqual(await retireVerifiedPreview(root, names, published), []);
  await access(join(root, "main.ts"));
});
