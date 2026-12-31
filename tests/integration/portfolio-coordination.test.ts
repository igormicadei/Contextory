import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { hostname } from "node:os";
import { mkdir, readFile, readdir, utimes, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fixture } from "../helpers";
import { ProjectWorkers } from "../../src/projects/lattix/coordination";
import { Catalog } from "../../src/projects/lattix/catalog";
import { localTarget } from "../../src/projects/lattix/host";
import {
  claimDocumentationRefresh,
  finishDocumentationRefresh,
} from "../../src/projects/lattix/project-refresh";
import { readProjectSources } from "../../src/projects/lattix/project-sources";

async function until(check: () => boolean) {
  const end = Date.now() + 5000;
  while (!check()) {
    assert.ok(Date.now() < end, "Timed out observing another window's update");
    await delay(20);
  }
}

async function holder(
  t: TestContext,
  directory: string,
  root: string,
  output: string,
) {
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      resolve("tests/fixtures/portfolio-worker.cjs"),
      directory,
      root,
      output,
    ],
    { windowsHide: true, stdio: ["ignore", "pipe", "pipe", "ipc"] },
  );
  const exited = once(child, "exit");
  t.after(async () => {
    if (child.connected) child.send("finish");
    await exited;
  });
  const [message] = await once(child, "message");
  assert.equal(
    message.type,
    output === "observe" ? "watching" : "entered",
    JSON.stringify(message),
  );
  return { child, exited };
}

test("two extension processes share one complete project job, renew it, and allow unrelated projects", async (t) => {
  const f = await fixture(t);
  const output = join(f.directory, "output.txt");
  const first = await holder(t, f.storage, f.root, output);
  const other = new ProjectWorkers(f.storage, 2000);
  let duplicate = 0;
  const compete = () =>
    other.run(join(f.root, "."), async () => {
      duplicate++;
    });
  assert.equal((await compete()).acquired, false);
  await delay(2400);
  assert.equal(
    (await compete()).acquired,
    false,
    "a long-running owner's lock is renewed",
  );
  const different = join(f.directory, "different");
  await mkdir(different);
  assert.equal(
    (await other.run(different, async () => "independent")).acquired,
    true,
  );
  first.child.send("finish");
  await first.exited;
  assert.equal(await readFile(output, "utf8"), "saved\n");
  assert.equal(duplicate, 0);
  assert.equal(
    (await compete()).acquired,
    true,
    "the next job can run after completion",
  );
  assert.equal(duplicate, 1);
});

test("an exited worker can be replaced without losing its unfinished project", async (t) => {
  const f = await fixture(t);
  const output = join(f.directory, "output.txt");
  const first = await holder(t, f.storage, f.root, output);
  first.child.send("exit");
  await first.exited;
  const receipt = (await readdir(join(f.storage, "project-workers"))).find(
    (name) => name.endsWith(".json"),
  )!;
  const abandonedLock = join(f.storage, "project-workers", receipt + ".lock");
  await mkdir(abandonedLock, { recursive: true });
  const expired = new Date(Date.now() - 5000);
  await utimes(abandonedLock, expired, expired);
  let saved = false;
  const replacement = await new ProjectWorkers(f.storage, 2000).run(
    f.root,
    async (worker) => {
      await worker.assertCurrent();
      saved = true;
    },
  );
  assert.equal(replacement.acquired, true);
  assert.equal(saved, true);
});

test("cancellation and failures release ownership while stale live-process records prevent overlap", async (t) => {
  const f = await fixture(t);
  const workers = new ProjectWorkers(f.storage, 2000);
  const alreadyCancelled = new AbortController();
  alreadyCancelled.abort();
  await assert.rejects(
    workers.run(
      f.root,
      async () => assert.fail("cancelled job ran"),
      alreadyCancelled.signal,
    ),
    { name: "AbortError" },
  );
  await assert.rejects(
    workers.run(f.root, async () => {
      throw new Error("fixture failed");
    }),
    /fixture failed/,
  );
  const cancel = new AbortController();
  await assert.rejects(
    workers.run(
      f.root,
      async (worker) => {
        cancel.abort();
        await worker.assertCurrent();
      },
      cancel.signal,
    ),
    { name: "AbortError" },
  );
  assert.equal((await workers.run(f.root, async () => true)).acquired, true);
  const state = (await readdir(join(f.storage, "project-workers"))).find(
    (name) => name.endsWith(".json"),
  )!;
  await writeFile(
    join(f.storage, "project-workers", state),
    JSON.stringify({
      id: "live",
      pid: process.pid,
      active: true,
      host: hostname(),
    }),
  );
  assert.equal(
    (
      await workers.run(f.root, async () =>
        assert.fail("overlapping a live owner"),
      )
    ).acquired,
    false,
  );
});

test("a different extension process receives the current shared catalog after another window saves", async (t) => {
  const f = await fixture(t);
  const peer = await holder(t, f.storage, f.root, "observe");
  const observed: string[] = [];
  peer.child.on("message", (message: any) => {
    if (message.type === "catalog") observed.push(message.folder);
  });
  const catalog = new Catalog(f.storage);
  await catalog.change((data) => {
    data.discovery.folder = f.root;
  });
  await until(() => observed.includes(f.root));
  const next = join(f.root, "next");
  await catalog.change((data) => {
    data.discovery.folder = next;
  });
  await until(() => observed.includes(next));
  peer.child.send("finish");
  await peer.exited;
});

test("project scan intervals are shared across windows after a completed check", async (t) => {
  const f = await fixture(t);
  const first = new ProjectWorkers(f.storage),
    second = new ProjectWorkers(f.storage);
  assert.equal(
    (await first.run(f.root, async () => "checked", undefined, 30_000))
      .acquired,
    true,
  );
  assert.equal(
    (
      await second.run(
        f.root,
        async () => assert.fail("duplicate project scan"),
        undefined,
        30_000,
      )
    ).acquired,
    false,
  );
});

test("an ownership check prevents stale background metadata from being written", async (t) => {
  const f = await fixture(t);
  const catalog = new Catalog(f.storage);
  const metadata = {
    schemaVersion: 1 as const,
    slug: "sample",
    title: "Original",
    description: "Authored",
  };
  await catalog.add(metadata, await localTarget(f.root, "folder"));
  // Match the editor's baseline: load the persisted, normalized manifest.
  const project = (await catalog.read()).projects[0];
  const manifest = await readFile(
    join(f.root, ".lattix", "project.json"),
    "utf8",
  );
  await assert.rejects(
    catalog.edit(
      project.id,
      { ...project.metadata, title: "Stale draft" },
      {
        baseline: project,
        beforeWrite: async () => {
          throw new Error("ownership changed");
        },
      },
    ),
    /ownership changed/,
  );
  assert.equal((await catalog.read()).projects[0].metadata.title, "Original");
  assert.equal(
    await readFile(join(f.root, ".lattix", "project.json"), "utf8"),
    manifest,
  );
});

test("catalog observers in both windows see atomic writes and first imports, with independent disposal", async (t) => {
  const f = await fixture(t);
  const a = new Catalog(join(f.storage, "collection"));
  const b = new Catalog(a.directory);
  let updatesA = 0,
    updatesB = 0;
  const stopA = a.watch(() => updatesA++, 25);
  const stopB = b.watch(() => updatesB++, 25);
  f.cleanups.push(async () => {
    stopA();
    stopB();
  });
  await a.change((data) => {
    data.discovery.folder = f.root;
  });
  await until(() => updatesA > 0 && updatesB > 0);
  assert.equal((await b.read()).discovery.folder, f.root);
  stopA();
  const previousA = updatesA,
    previousB = updatesB;
  await b.change((data) => {
    data.discovery.folder = join(f.root, "changed");
  });
  await until(() => updatesB > previousB);
  assert.equal(updatesA, previousA);
  assert.equal((await a.read()).discovery.folder, join(f.root, "changed"));
});

test("failed and interrupted documentation inputs retry after cooldown, while completed inputs stay coalesced", async (t) => {
  const f = await fixture(t);
  await writeFile(join(f.root, "README.md"), "# Project\n");
  const sources = await readProjectSources(f.root, {});
  const now = Date.now() + 15_000;
  const claim = (at: number) =>
    claimDocumentationRefresh(f.storage, f.root, sources, async () => true, at);
  assert.equal(await claim(now), true);
  await finishDocumentationRefresh(
    f.storage,
    f.root,
    sources.fingerprint,
    false,
  );
  assert.equal(await claim(now + 299_999), false);
  assert.equal(await claim(now + 300_000), true);
  assert.equal(
    await claim(now + 600_000),
    true,
    "a receipt left pending by an exited owner can retry",
  );
  await finishDocumentationRefresh(
    f.storage,
    f.root,
    sources.fingerprint,
    true,
  );
  assert.equal(await claim(now + 900_000), false);
});
