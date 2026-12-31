import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  realpath,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { Catalog } from "../../src/projects/lattix/catalog";
import { Dependencies } from "../../src/projects/lattix/dependencies";
import { run } from "../../src/projects/lattix/host";
import { projectActivity } from "../../src/projects/lattix/project-activity";
import { readGitActivity } from "../../src/projects/lattix/git-activity";
import type { Source } from "../../src/projects/lattix/model";

test("project activity shows the folder timestamp without scanning a plain-text Git graph", async (t) => {
  const root = await realpath(
    await mkdtemp(path.join(os.tmpdir(), "lattix-activity-")),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (args: string[]) => run("git", args, root);
  const changed = new Date("2023-05-06T07:08:09.000Z");
  await utimes(root, changed, changed);
  assert.deepEqual(await projectActivity(root), {
    folderChanged: changed.toISOString(),
  });
  await git(["init", "-b", "main"]);
  await git(["config", "user.name", "Lattix test"]);
  await git(["config", "user.email", "lattix@example.invalid"]);
  await git(["commit", "--allow-empty", "-m", "Start history"]);
  await git(["switch", "-c", "feature"]);
  await git(["commit", "--allow-empty", "-m", "Feature work"]);
  await git(["switch", "main"]);
  await git(["commit", "--allow-empty", "-m", "Main work"]);
  await git(["merge", "--no-ff", "feature", "-m", "Merge feature"]);
  await utimes(root, changed, changed);
  const activity = await projectActivity(root);
  assert.equal(activity.folderChanged, changed.toISOString());
  const nested = path.join(root, "nested");
  await mkdir(nested);
  assert.deepEqual(await projectActivity(nested), {
    folderChanged: (await stat(nested)).mtime.toISOString(),
  });
});

test("reads Git Activity refs and redacts embedded remote credentials", async (t) => {
  const root = await realpath(
    await mkdtemp(path.join(os.tmpdir(), "lattix-git-activity-")),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (args: string[]) => run("git", args, root);
  await git(["init", "-b", "main"]);
  await git(["config", "user.name", "Lattix test"]);
  await git(["config", "user.email", "lattix@example.invalid"]);
  await writeFile(path.join(root, "activity.txt"), "Committed fixture\n");
  await git(["add", "activity.txt"]);
  await git(["commit", "-m", "Activity fixture"]);
  await git(["branch", "activity-branch"]);
  await git(["tag", "activity-tag"]);
  await git([
    "remote",
    "add",
    "origin",
    "https://fixture-user:fixture-secret@example.test/team/activity.git",
  ]);
  await git(["update-ref", "refs/remotes/origin/main", "HEAD"]);
  await writeFile(path.join(root, "activity.txt"), "Stashed fixture\n");
  await git(["stash", "push", "--message", "Activity stash fixture"]);

  const snapshot = await readGitActivity(root);
  assert.ok(
    snapshot.worktrees[0]?.main,
    "the repository worktree is pinned first",
  );
  assert.ok(
    snapshot.branches.local.some((item) => item.name === "activity-branch"),
  );
  assert.ok(snapshot.branches.local.some((item) => item.name === "main"));
  assert.ok(
    snapshot.branches.remote.some((item) => item.name === "origin/main"),
  );
  assert.ok(snapshot.tags.some((item) => item.name === "activity-tag"));
  assert.ok(snapshot.stashes.some((item) => item.name === "stash@{0}"));
  assert.match(
    snapshot.remotes[0]?.fetchUrl ?? "",
    /\[redacted\]@example\.test/,
  );
  assert.doesNotMatch(snapshot.remotes[0]?.fetchUrl ?? "", /fixture-secret/);
  const alternateParent = await mkdtemp(
    path.join(os.tmpdir(), "lattix-git-alt-parent-"),
  );
  t.after(() => rm(alternateParent, { recursive: true, force: true }));
  const alternate = path.join(alternateParent, "worktree");
  await git(["worktree", "add", "--detach", alternate, "HEAD"]);
  const openedFromAlternate = await readGitActivity(alternate);
  assert.equal(
    openedFromAlternate.current,
    root,
    "opening from an alternate checkout initially selects the primary worktree",
  );
  assert.equal(
    openedFromAlternate.worktrees[0]?.path,
    root,
    "the primary worktree is pinned first",
  );
  const selectedAlternate = await readGitActivity(alternate, alternate);
  assert.equal(
    selectedAlternate.current,
    await realpath(alternate),
    "the alternate worktree remains selectable",
  );
});

test("clones and fast-forwards real Git checkouts, then rejects dirty updates", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lattix-git-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const upstream = path.join(root, "upstream");
  const consumer = path.join(root, "consumer");
  await mkdir(upstream);
  await mkdir(consumer);
  await run("git", ["init", "-b", "main"], upstream);
  await run("git", ["config", "user.name", "Lattix test"], upstream);
  await run(
    "git",
    ["config", "user.email", "lattix@example.invalid"],
    upstream,
  );
  const commit = async (value: string) => {
    await writeFile(path.join(upstream, "api.txt"), value);
    await run("git", ["add", "api.txt"], upstream);
    await run("git", ["commit", "-m", value], upstream);
    return run("git", ["rev-parse", "HEAD"], upstream);
  };
  const first = await commit("Version one");
  await run("git", ["tag", "v1.0.0"], upstream);
  const catalog = new Catalog(path.join(root, "catalog"));
  const service = new Dependencies(catalog, () => "node");
  const source: Source = {
    manager: "git",
    url: pathToFileURL(upstream).href,
    ref: { kind: "branch", value: "main" },
  };
  const input = {
    root: consumer,
    providerId: "git-fixture",
    destination: "shared",
    source,
  };
  const plan = await service.plan(input);
  assert.equal(plan.chosen.value, first);
  assert.ok(plan.candidates.some((item) => item.label === "tag: v1.0.0"));
  const cloned = await service.apply(plan);
  assert.equal(cloned.installed, first);
  const second = await commit("Version two");
  await service.refresh(cloned);
  assert.equal((await catalog.read()).dependencies[0].available, second);
  const tracked = await service.apply(await service.plan(input));
  assert.equal(tracked.installed, second);
  assert.equal(tracked.previous, first);
  await commit("Version three");
  const checkout = path.join(consumer, "shared");
  await writeFile(path.join(checkout, "api.txt"), "Uncommitted local content");
  await assert.rejects(
    service.apply(await service.plan(input)),
    /uncommitted changes/,
  );
  assert.equal(await run("git", ["rev-parse", "HEAD"], checkout), second);
  assert.equal(
    (await catalog.read()).dependencies[0].operations.at(-1)?.result,
    "failed",
  );
});
