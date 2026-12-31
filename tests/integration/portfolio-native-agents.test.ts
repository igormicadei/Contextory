import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  findNativeLaunch,
  nativeDraft,
} from "../../src/projects/lattix/native-drafts";
import type { NativeProvider } from "../../src/projects/lattix/native-drafts";

const runtime = path.resolve("tests/fixtures/portfolio-native-agent.cjs");
async function fixture(t: { after: (fn: () => Promise<unknown>) => void }) {
  const cwd = await realpath(
    await mkdtemp(path.join(os.tmpdir(), "lattix-agent-test-")),
  );
  t.after(() =>
    rm(cwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }),
  );
  return {
    cwd,
    launch: (provider: NativeProvider, mode = "success") => ({
      cwd,
      executable: process.execPath,
      args: [runtime, provider, mode, cwd],
    }),
  };
}

for (const provider of ["codex", "claude", "bob"] as const) {
  test(
    provider + " completes one scoped draft over its native protocol",
    async (t) => {
      const { launch } = await fixture(t);
      const answer = JSON.parse(
        await nativeDraft(
          provider,
          launch(provider),
          "Synthetic project evidence.",
          AbortSignal.timeout(8000),
        ),
      );
      assert.equal(answer.metadata.slug, "fixture");
      assert.equal(answer.summary, "Draft summary");
    },
  );

  test(
    provider + " sends model and effort through the provider protocol",
    async (t) => {
      const { launch } = await fixture(t);
      const answer = JSON.parse(
        await nativeDraft(
          provider,
          launch(provider, "preferences"),
          "Project evidence.",
          AbortSignal.timeout(8000),
          { model: "fixture-model", reasoningEffort: "xhigh" },
        ),
      );
      assert.equal(answer.metadata.slug, "fixture");
    },
  );
}

test("native draft failures preserve scope, recoverable sign-in errors, and redaction", async (t) => {
  const { launch } = await fixture(t);
  await assert.rejects(
    nativeDraft(
      "codex",
      launch("codex", "wrong-root"),
      "Evidence",
      AbortSignal.timeout(8000),
    ),
    /selected project/,
  );
  await assert.rejects(
    nativeDraft(
      "codex",
      launch("codex", "disconnect"),
      "Evidence",
      AbortSignal.timeout(8000),
    ),
    /disconnected/,
  );
  await assert.rejects(
    nativeDraft(
      "claude",
      launch("claude", "error"),
      "Evidence",
      AbortSignal.timeout(8000),
    ),
    (error) =>
      error instanceof Error &&
      error.message.includes("[redacted]") &&
      !error.message.includes("fakesecret"),
  );
  await assert.rejects(
    nativeDraft(
      "bob",
      launch("bob", "auth"),
      "Evidence",
      AbortSignal.timeout(8000),
    ),
    /Sign in to Bob Shell/,
  );
});

test("canceling a Codex draft interrupts the actual turn and closes it", async (t) => {
  const { cwd, launch } = await fixture(t);
  const controller = new AbortController();
  const task = nativeDraft(
    "codex",
    launch("codex", "cancel"),
    "Evidence",
    controller.signal,
  );
  const rejected = assert.rejects(task, /Project draft canceled/);
  try {
    let ready: string | undefined;
    for (let i = 0; !ready && i < 80; i++) {
      ready = await readFile(path.join(cwd, "codex-ready"), "utf8").catch(
        () => undefined,
      );
      if (!ready) await delay(50);
    }
    assert.equal(ready, "ready");
    await delay(50);
  } finally {
    controller.abort();
  }
  await rejected;
  assert.equal(
    await readFile(path.join(cwd, "codex-canceled"), "utf8"),
    "canceled",
  );
});

test("runtime lookup skips project binaries on PATH and accepts a configured executable", async (t) => {
  const { cwd } = await fixture(t);
  const command = process.platform === "win32" ? "codex.exe" : "codex";
  const shim = path.join(cwd, command);
  await writeFile(shim, "", { mode: 0o755 });
  await assert.rejects(
    findNativeLaunch("codex", cwd, {
      configured: command,
      node: process.execPath,
      searchPath: cwd,
    }),
    /runtime unavailable/,
  );
  const selected = await findNativeLaunch("codex", cwd, {
    configured: shim,
    node: process.execPath,
    searchPath: "",
  });
  assert.equal(selected?.executable, shim);
});
