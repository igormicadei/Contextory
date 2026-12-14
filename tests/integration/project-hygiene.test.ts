import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  inspectProjectLayout,
  runProjectLayoutCli,
} from "../../skills/project-hygiene/scripts/audit-layout.mjs";

function git(root: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
}

test("project layout audit works without Contextory and preserves root files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "project-hygiene-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "docs"));
  await mkdir(join(root, "tests"));
  await mkdir(join(root, "dist"));
  await mkdir(join(root, ".artifact"));
  await mkdir(join(root, "scratch"));
  await mkdir(join(root, ".documentation", "site"), { recursive: true });
  await mkdir(join(root, "docs", ".vitepress", "dist"), { recursive: true });
  await mkdir(join(root, ".cargo"));
  await mkdir(join(root, "artifacts", "releases", "1.0.0"), {
    recursive: true,
  });
  await mkdir(join(root, ".artifacts", "runs", "run-1", "results"), {
    recursive: true,
  });
  await mkdir(
    join(root, ".artifacts", "runs", "run-1", "scratch", "checkout"),
    { recursive: true },
  );
  await mkdir(join(root, ".github", "workflows"), { recursive: true });
  await writeFile(join(root, "README.md"), "Example project\n");
  await writeFile(
    join(root, "pyproject.toml"),
    "[project]\nname = 'example'\n\n[tool.poe.tasks]\ntest = 'pytest'\n",
  );
  await writeFile(
    join(root, "Cargo.toml"),
    "[package]\nname = 'example'\nversion = '1.0.0'\n",
  );
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      packageManager: "pnpm@9.0.0",
      scripts: {
        dev: "vite",
        debug: "vite --debug",
        build: "vite build",
        test: "vitest",
        deploy: "wrangler deploy",
      },
    }),
  );
  await writeFile(join(root, "Dockerfile"), "FROM scratch\n");
  await writeFile(join(root, "vercel.json"), "{}\n");
  await writeFile(join(root, "Makefile"), "build:\n\ttrue\ntest:\n\ttrue\n");
  await writeFile(join(root, "justfile"), "fmt:\n  cargo fmt\n");
  await writeFile(
    join(root, "Taskfile.yml"),
    "version: '3'\ntasks:\n  lint:\n    cmds:\n      - cargo clippy\n",
  );
  await writeFile(
    join(root, ".cargo", "config.toml"),
    "[alias]\ncheck-all = 'check --workspace'\n",
  );
  await writeFile(join(root, ".gitignore"), "/dist/\n/.artifacts/\n");
  await writeFile(join(root, "dist", "app.js"), "generated\n");
  await writeFile(join(root, ".artifact", "old-run.txt"), "legacy output\n");
  await writeFile(join(root, "scratch", "notes.txt"), "user data\n");
  await writeFile(
    join(root, ".documentation", "site", "index.html"),
    "generated documentation\n",
  );
  await writeFile(
    join(root, "docs", ".vitepress", "dist", "index.html"),
    "generated documentation\n",
  );
  await writeFile(
    join(root, ".artifacts", "runs", "run-1", "results", "evidence.json"),
    "{}\n",
  );
  await writeFile(
    join(root, ".artifacts", "runs", "run-1", "scratch", "checkout", ".git"),
    "gitdir: ../.git/worktrees/checkout\n",
  );
  await writeFile(
    join(
      root,
      ".artifacts",
      "runs",
      "run-1",
      "scratch",
      "checkout",
      "copy.bin",
    ),
    "nested checkout content must not be counted\n",
  );
  await writeFile(
    join(root, "artifacts", "releases", "1.0.0", "app.exe"),
    "retained release\n",
  );
  const cleanupScript = join(root, "cleanup-user-data.ps1");
  await writeFile(cleanupScript, "preserve this user script\n");

  git(root, "init");
  git(root, "config", "user.name", "Project Hygiene Test");
  git(root, "config", "user.email", "project-hygiene@example.invalid");
  git(
    root,
    "add",
    "README.md",
    ".gitignore",
    "package.json",
    "pyproject.toml",
    "Cargo.toml",
    "docs",
    "tests",
    "Dockerfile",
    "vercel.json",
    ".github",
  );
  git(root, "commit", "-m", "Add project metadata");

  const report = await runProjectLayoutCli(["--root", root, "--full"]);
  const canonicalRoot = await realpath(root);
  const data = report as {
    root: string;
    readOnly: boolean;
    stacks: string[];
    documentation: { directories: string[]; indexFiles: string[] };
    tests: { directories: string[] };
    commands: Record<string, string>;
    packageManager: string;
    commandSources: string[];
    taskCommands: Record<string, string>;
    generatedAndRetainedPaths: Array<{
      path: string;
      purpose: string;
      bytes: number;
    }>;
    deployments: string[];
    git: {
      available: boolean;
      dirtyEntries: number;
      worktrees: Array<{ path: string }>;
      candidateTracking: Record<string, number>;
      candidateIgnoreRules: Record<string, string | undefined>;
    };
  };

  assert.equal(await realpath(data.root), canonicalRoot);
  assert.equal(data.readOnly, true);
  assert.ok(data.stacks.includes("Python"));
  assert.ok(data.stacks.includes("Rust"));
  assert.ok(data.stacks.includes("Node.js / web"));
  assert.ok(data.documentation.directories.includes("docs"));
  assert.ok(data.documentation.indexFiles.includes("README.md"));
  assert.ok(data.tests.directories.includes("tests"));
  assert.equal(data.commands.build, "vite build");
  assert.equal(data.packageManager, "pnpm");
  assert.ok(data.commandSources.includes("pyproject.toml"));
  assert.ok(data.commandSources.includes("Cargo.toml"));
  assert.ok(data.commandSources.includes("Makefile"));
  assert.ok(data.commandSources.includes("justfile"));
  assert.ok(data.commandSources.includes("Taskfile.yml"));
  assert.ok(data.commandSources.includes(".cargo/config.toml"));
  assert.equal(data.taskCommands["python:test"], "configured task test");
  assert.equal(data.taskCommands["cargo:check-all"], "cargo check-all");
  assert.equal(data.taskCommands["make:build"], "make build");
  assert.equal(data.taskCommands["just:fmt"], "just fmt");
  assert.equal(data.taskCommands["task:lint"], "task lint");
  assert.equal(data.taskCommands["pnpm:build"], "pnpm run build");
  assert.ok(data.deployments.includes("Dockerfile"));
  assert.ok(data.deployments.includes("vercel.json"));
  assert.ok(data.deployments.includes(".github/workflows"));
  assert.ok(
    data.generatedAndRetainedPaths.some((entry) => entry.path === "dist"),
  );
  assert.ok(
    data.generatedAndRetainedPaths.some((entry) => entry.path === ".artifact"),
  );
  assert.ok(
    data.generatedAndRetainedPaths.some((entry) => entry.path === "scratch"),
  );
  assert.ok(
    data.generatedAndRetainedPaths.some(
      (entry) => entry.path === ".documentation/site",
    ),
  );
  assert.ok(
    data.generatedAndRetainedPaths.some(
      (entry) => entry.path === "docs/.vitepress/dist",
    ),
  );
  assert.ok(
    data.generatedAndRetainedPaths.some((entry) => entry.path === "artifacts"),
  );
  assert.equal(
    data.generatedAndRetainedPaths.find((entry) => entry.path === ".artifacts")
      ?.bytes,
    Buffer.byteLength("{}\n"),
  );
  assert.equal(data.git.available, true);
  assert.ok(
    await Promise.all(
      data.git.worktrees.map((entry) =>
        realpath(entry.path).catch(() => resolve(entry.path)),
      ),
    ).then((paths) => paths.includes(canonicalRoot)),
  );
  assert.equal(data.git.candidateTracking.dist, 0);
  assert.match(data.git.candidateIgnoreRules.dist ?? "", /\.gitignore/);
  assert.ok(data.git.dirtyEntries >= 1);
  assert.equal(
    await readFile(cleanupScript, "utf8"),
    "preserve this user script\n",
  );

  const direct = await inspectProjectLayout(root);
  assert.equal(direct.readOnly, true);
});

test("project layout audit rejects a file as the project root", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "project-hygiene-invalid-root-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "README.md");
  await writeFile(file, "not a project directory\n");
  await assert.rejects(
    inspectProjectLayout(file),
    /existing project directory/,
  );
  await assert.rejects(
    runProjectLayoutCli(["--root", file]),
    /existing project directory/,
  );
});

test("project layout audit reports detached worktree commits and local data", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "project-hygiene-worktrees-"));
  const worktree = join(root, ".worktrees", "detached-task");
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, ".worktrees"), { recursive: true });
  await writeFile(join(root, "README.md"), "Base checkout\n");
  await writeFile(join(root, ".gitignore"), "/.worktrees/\n/cache/\n");
  git(root, "init");
  git(root, "config", "user.name", "Project Hygiene Test");
  git(root, "config", "user.email", "project-hygiene@example.invalid");
  git(root, "add", "README.md", ".gitignore");
  git(root, "commit", "-m", "Create base checkout");
  git(root, "worktree", "add", "--detach", worktree, "HEAD");

  execFileSync(
    "git",
    ["-C", worktree, "config", "user.name", "Project Hygiene Test"],
    { stdio: "pipe" },
  );
  execFileSync(
    "git",
    ["-C", worktree, "config", "user.email", "project-hygiene@example.invalid"],
    { stdio: "pipe" },
  );
  await writeFile(
    join(worktree, "detached-task.txt"),
    "unique worktree commit\n",
  );
  execFileSync("git", ["-C", worktree, "add", "detached-task.txt"], {
    stdio: "pipe",
  });
  execFileSync(
    "git",
    ["-C", worktree, "commit", "-m", "Add detached task change"],
    { stdio: "pipe" },
  );
  await mkdir(join(worktree, "cache"));
  await writeFile(join(worktree, "cache", "generated.tmp"), "ignored output\n");
  await writeFile(
    join(worktree, "cleanup-handoff.ps1"),
    "keep this user script\n",
  );

  const report = (await inspectProjectLayout(root)) as {
    git: {
      head: string;
      worktrees: Array<{
        path: string;
        detached: boolean;
        relationshipToCurrentHead: string;
        commitsUniqueToWorktree: number | null;
        uniqueCommits: Array<{ sha: string; subject: string }>;
        status: {
          available: boolean;
          dirtyEntries: number;
          ignoredEntries: number;
          entries: string[];
        };
      }>;
    };
  };
  const detached = report.git.worktrees.find((entry) =>
    entry.path
      .replace(/[\\/]+/g, "/")
      .toLowerCase()
      .endsWith("/.worktrees/detached-task"),
  );
  assert.ok(detached, JSON.stringify(report.git.worktrees));
  assert.equal(detached.detached, true);
  assert.equal(detached.relationshipToCurrentHead, "worktree-ahead-of-current");
  assert.equal(detached.commitsUniqueToWorktree, 1);
  assert.match(
    detached.uniqueCommits[0]?.subject ?? "",
    /Add detached task change/,
  );
  assert.equal(detached.status.available, true);
  assert.equal(detached.status.dirtyEntries, 1);
  assert.equal(detached.status.ignoredEntries, 1);
  assert.ok(
    detached.status.entries.some((entry) =>
      entry.includes("cleanup-handoff.ps1"),
    ),
  );
  assert.ok(detached.status.entries.some((entry) => entry.includes("cache/")));
});

test("cleanup guidance reconciles detached worktrees and protects live consumers", async () => {
  const [hygiene, storage, workflow, cleanupScript, runtimeInstructions] = await Promise.all([
    readFile("skills/project-hygiene/SKILL.md", "utf8"),
    readFile("skills/contextory-storage/SKILL.md", "utf8"),
    readFile("skills/contextory-workflow/SKILL.md", "utf8"),
    readFile("cleanup-release-docs-site.ps1", "utf8"),
    readFile("src/agents/instructions.ts", "utf8"),
  ]);

  assert.match(
    hygiene,
    /Whenever any project cleanup is authorized/,
  );
  assert.match(hygiene, /integrate it into the current authorized checkout/);
  assert.match(hygiene, /retire every reconciled inactive detached checkout/);
  assert.match(hygiene, /Account for every changed or untracked path/);
  assert.match(hygiene, /any path is unknown or not safely retained, keep that checkout/);
  assert.match(hygiene, /If history is unrelated, integration conflicts.*keep that checkout/);
  assert.match(hygiene, /Size totals stop at nested Git checkouts/);
  assert.match(hygiene, /git worktree remove <path>/);
  assert.match(hygiene, /Access denied.*not proof of a process lock/);
  assert.match(hygiene, /Protect the active editor, a shared-ledger owner/);

  assert.match(
    storage,
    /include inactive detached task worktrees by default.*integrate each unique detached commit/i,
  );
  assert.match(
    storage,
    /Retire every reconciled inactive detached checkout/i,
  );
  assert.match(storage, /Access denied.*never authorizes termination by itself/);
  assert.match(storage, /every tracked, untracked and ignored path as already present, integrated, retained/);
  assert.match(
    workflow,
    /Treat every detached checkout as in scope.*integrate every unique commit/i,
  );
  assert.match(
    workflow,
    /Retire every reconciled inactive detached checkout/i,
  );
  assert.match(workflow, /Record an explicit disposition for each tracked, untracked and ignored path/);
  assert.match(runtimeInstructions, /Account for every dirty tracked, untracked and ignored path/);
  assert.match(
    runtimeInstructions,
    /Retire every reconciled inactive detached checkout/,
  );

  assert.match(cleanupScript, /\[Alias\('StopDocsPreview'\)\]/);
  assert.match(cleanupScript, /\[switch\]\$StopConsumers/);
  assert.match(cleanupScript, /\[string\]\$Scope = 'Workspace'/);
  assert.match(cleanupScript, /\[string\]\$ReleaseRoot/);
  assert.match(cleanupScript, /\$PSScriptRoot/);
  assert.match(cleanupScript, /'Workspace', 'Release'/);
  assert.match(cleanupScript, /STOP-DOCS-CONSUMER-/);
  assert.match(cleanupScript, /FORCE-STOP-DOCS-CONSUMER-/);
  assert.match(
    cleanupScript,
    /protected editor, service or system process; refusing to stop/,
  );
  assert.match(cleanupScript, /ConfirmedByRestartManager/);
  assert.match(
    cleanupScript,
    /Windows could not inspect file-holding processes.*does not confirm a process lock/,
  );
  const processStop = cleanupScript.indexOf(
    "Stop-AuthorizedTargetConsumers -Target $target",
  );
  const manifestRead = cleanupScript.indexOf("$manifest = Join-Path $target");
  assert.ok(processStop > 0 && processStop < manifestRead);
});
