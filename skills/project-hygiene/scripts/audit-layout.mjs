import { execFile } from "node:child_process";
import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { promisify } from "node:util";
import { join, resolve } from "node:path";

const exec = promisify(execFile);
const STACK_MARKERS = {
  "package.json": "Node.js / web",
  "pnpm-workspace.yaml": "Node.js workspace",
  "pyproject.toml": "Python",
  "requirements.txt": "Python",
  "setup.py": "Python",
  "Cargo.toml": "Rust",
  "go.mod": "Go",
  "pom.xml": "Java / Maven",
  "build.gradle": "Java / Gradle",
  "build.gradle.kts": "Java / Kotlin / Gradle",
  "composer.json": "PHP",
  Gemfile: "Ruby",
  "mix.exs": "Elixir",
};

const OUTPUT_PATHS = [
  [".artifact", "Run output or legacy generated data; inspect contents"],
  [".artifacts", "Disposable run output"],
  [".contextory-local", "Private workspace state; inspect purpose and preserve data"],
  ["scratch", "Temporary scratch or user data; inspect ownership"],
  ["tmp", "Temporary output or user data; inspect ownership"],
  ["temp", "Temporary output or user data; inspect ownership"],
  ["site", "Generated site or authored content; inspect project configuration"],
  ["_site", "Generated site output; verify the project build configuration"],
  ["docs-site", "Generated documentation output; inspect ownership"],
  ["docs/site", "Generated documentation or authored content; inspect configuration"],
  ["docs/build", "Documentation build output; verify project configuration"],
  ["docs/_build", "Sphinx documentation output; verify project configuration"],
  ["docs/.vitepress/dist", "VitePress documentation output"],
  ["docs/.vitepress/cache", "VitePress documentation cache"],
  [".documentation/site", "Generated documentation site; inspect its manifest"],
  [".documentation/integrations", "Generated integration documentation"],
  ["documentation/site", "Generated documentation or authored content; inspect configuration"],
  ["documentation/build", "Documentation build output; verify project configuration"],
  ["artifacts", "Build or retained distribution; inspect contents"],
  ["dist", "Tool-native build output; verify configured use"],
  ["build", "Tool-native build output; verify configured use"],
  ["target", "Rust or other tool-native build output"],
  ["out", "Tool-native output; verify configured use"],
  [".next", "Web framework build output"],
  [".svelte-kit", "Web framework build output"],
  ["coverage", "Test coverage output"],
  ["htmlcov", "Python coverage output"],
  ["test-results", "Test runner output"],
  ["playwright-report", "Browser test report output"],
  ["storybook-static", "Generated Storybook output"],
  ["__pycache__", "Python bytecode cache"],
  [".pytest_cache", "Python test cache"],
  [".mypy_cache", "Python type-check cache"],
  [".ruff_cache", "Python lint cache"],
  [".tox", "Python test environments; inspect before cleanup"],
  [".nox", "Python test environments; inspect before cleanup"],
  [".venv", "Python environment; preserve unless intentionally recreated"],
  ["venv", "Python environment; preserve unless intentionally recreated"],
  [
    "node_modules",
    "Package installation; preserve unless intentionally recreated",
  ],
  [".cache", "Tool cache; inspect ownership before cleanup"],
  [".turbo", "Build cache"],
  [".vite", "Web build cache"],
  [".parcel-cache", "Web build cache"],
  [".gradle", "Gradle cache; inspect ownership before cleanup"],
  [".worktrees", "Named linked worktrees; remove through Git only"],
  ["vendor", "Vendored dependencies or source; inspect before cleanup"],
  ["bin", "Build output or tool binaries; verify configured use"],
  ["obj", "Build output; verify configured use"],
  ["TestResults", ".NET test output"],
];

const DEPLOYMENT_MARKERS = [
  "Dockerfile",
  "compose.yaml",
  "docker-compose.yml",
  "vercel.json",
  "netlify.toml",
  "wrangler.toml",
  "fly.toml",
  "render.yaml",
  "serverless.yml",
  "cloudbuild.yaml",
  "terraform",
  "infra",
  "infrastructure",
  "helm",
  "k8s",
  "kubernetes",
  ".github/workflows",
];

const LARGE_PATHS = new Set([
  ".contextory-local",
  ".venv",
  "venv",
  "node_modules",
  "target",
  "vendor",
]);

const COMMAND_SOURCE_FILES = [
  "README.md",
  "CONTRIBUTING.md",
  "AGENTS.md",
  "package.json",
  "pyproject.toml",
  "requirements.txt",
  "setup.py",
  "setup.cfg",
  "tox.ini",
  "noxfile.py",
  "Cargo.toml",
  "Makefile",
  "makefile",
  "GNUmakefile",
  "justfile",
  "Justfile",
  "Taskfile.yml",
  "Taskfile.yaml",
  ".vscode/tasks.json",
  "docs/DEVELOPMENT.md",
  "docs/development.md",
];

async function runGit(root, args) {
  try {
    const { stdout } = await exec("git", args, {
      cwd: root,
      windowsHide: true,
      timeout: 15000,
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
    return { ok: true, stdout: stdout.trimEnd() };
  } catch (error) {
    const value = error;
    return {
      ok: false,
      code: value?.code,
      stdout: value?.stdout?.trimEnd?.() ?? "",
      stderr: value?.stderr?.trimEnd?.() ?? "",
    };
  }
}

async function isDirectory(path) {
  try {
    return (await lstat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function readTopLevel(root) {
  return new Set(await readdir(root).catch(() => []));
}

function findMarkers(entries, markers) {
  const byLowerCase = new Map(
    [...entries].map((name) => [name.toLowerCase(), name]),
  );
  return markers
    .map((marker) => byLowerCase.get(marker.toLowerCase()))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

async function measureTree(root, relativePath, limit) {
  const first = join(root, ...relativePath.split("/"));
  const stack = [{ path: first, depth: 0 }];
  let entries = 0;
  let files = 0;
  let directories = 0;
  let bytes = 0;
  let partial = false;
  while (stack.length) {
    const current = stack.pop();
    if (!current || current.depth > 32) {
      partial = true;
      continue;
    }
    let children;
    try {
      children = await readdir(current.path, { withFileTypes: true });
    } catch {
      partial = true;
      continue;
    }
    for (const child of children) {
      if (++entries > limit) {
        partial = true;
        stack.length = 0;
        break;
      }
      if (child.name === ".git" || child.isSymbolicLink()) continue;
      const childPath = join(current.path, child.name);
      if (child.isDirectory()) {
        try {
          await lstat(join(childPath, ".git"));
          continue;
        } catch (error) {
          if (error?.code !== "ENOENT") {
            partial = true;
            continue;
          }
        }
        directories++;
        stack.push({ path: childPath, depth: current.depth + 1 });
      } else if (child.isFile()) {
        files++;
        try {
          bytes += (await lstat(childPath)).size;
        } catch {
          partial = true;
        }
      }
    }
  }
  return { entries, files, directories, bytes, partial };
}

async function gitMetadata(root, candidates) {
  const topLevel = await runGit(root, ["rev-parse", "--show-toplevel"]);
  if (!topLevel.ok)
    return {
      available: false,
      reason: "The directory is not inside a Git repository.",
    };

  const [branchResult, headResult, statusResult, worktreeResult] =
    await Promise.all([
      runGit(root, ["branch", "--show-current"]),
      runGit(root, ["rev-parse", "HEAD"]),
      runGit(root, [
        "status",
        "--porcelain=v1",
        "--branch",
        "--untracked-files=normal",
      ]),
      runGit(root, ["worktree", "list", "--porcelain"]),
    ]);
  const tracked = new Map();
  const ignoreRules = new Map();
  await Promise.all(
    candidates.map(async (path) => {
      const [trackedResult, ignoreResult] = await Promise.all([
        runGit(root, ["ls-files", "--", path]),
        runGit(root, ["check-ignore", "-v", "--", path]),
      ]);
      tracked.set(
        path,
        trackedResult.stdout.split(/\r?\n/).filter(Boolean).length,
      );
      const match = ignoreResult.stdout.match(/^([^\t]+)\t/);
      ignoreRules.set(path, match?.[1]);
    }),
  );
  const statusLines = statusResult.stdout
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("##"));
  const worktreeRecords = worktreeResult.stdout
    .split(/\r?\n\r?\n/)
    .filter(Boolean)
    .map((record) => {
      const lines = record.split(/\r?\n/);
      const value = (prefix) =>
        lines.find((line) => line.startsWith(prefix))?.slice(prefix.length);
      return {
        path: value("worktree "),
        head: value("HEAD "),
        branch: value("branch ")?.replace(/^refs\/heads\//, ""),
        detached: lines.includes("detached"),
        locked: lines.includes("locked"),
        prunable: lines.some((line) => line.startsWith("prunable ")),
      };
    });
  const worktrees = await Promise.all(
    worktreeRecords.map(async (worktree) => {
      const [status, relation, commonBase] = await Promise.all([
        worktree.path
          ? runGit(worktree.path, [
              "status",
              "--porcelain=v1",
              "--ignored",
              "--untracked-files=normal",
            ])
          : Promise.resolve({ ok: false, stdout: "", stderr: "Missing path" }),
        headResult.ok && worktree.head
          ? runGit(root, [
              "rev-list",
              "--left-right",
              "--count",
              `${headResult.stdout}...${worktree.head}`,
            ])
          : Promise.resolve({
              ok: false,
              stdout: "",
              stderr: "HEAD unavailable",
            }),
        headResult.ok && worktree.head
          ? runGit(root, ["merge-base", headResult.stdout, worktree.head])
          : Promise.resolve({
              ok: false,
              stdout: "",
              stderr: "HEAD unavailable",
            }),
      ]);
      const [currentOnly, worktreeOnly] = relation.ok
        ? relation.stdout.split(/\s+/).map((value) => Number(value))
        : [null, null];
      const uniqueCommitsResult =
        relation.ok && worktreeOnly > 0
          ? await runGit(root, [
              "log",
              "--max-count=20",
              "--format=%H%x00%s",
              `${headResult.stdout}..${worktree.head}`,
            ])
          : { ok: true, stdout: "" };
      const uniqueCommits = uniqueCommitsResult.ok
        ? uniqueCommitsResult.stdout
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => {
              const separator = line.indexOf("\0");
              return {
                sha: separator < 0 ? line : line.slice(0, separator),
                subject: separator < 0 ? "" : line.slice(separator + 1),
              };
            })
        : [];
      const entries = status.ok
        ? status.stdout
            .split(/\r?\n/)
            .filter((line) => line && !line.startsWith("##"))
        : [];
      return {
        ...worktree,
        status: status.ok
          ? {
              available: true,
              dirtyEntries: entries.filter((line) => !line.startsWith("!!"))
                .length,
              ignoredEntries: entries.filter((line) => line.startsWith("!!"))
                .length,
              entries: entries.slice(0, 100),
              truncated: entries.length > 100,
            }
          : {
              available: false,
              reason: status.stderr || "Could not read worktree status.",
            },
        relationshipToCurrentHead: !relation.ok
          ? "unknown"
          : !commonBase.ok
            ? "unrelated-history"
            : worktreeOnly === 0
              ? "already-present-in-current"
              : currentOnly === 0
                ? "worktree-ahead-of-current"
                : "diverged-from-current",
        commitsUniqueToWorktree: relation.ok ? worktreeOnly : null,
        uniqueCommitsTruncated: worktreeOnly > uniqueCommits.length,
        uniqueCommits,
      };
    }),
  );
  return {
    available: true,
    repositoryRoot: topLevel.stdout,
    branch: branchResult.stdout || null,
    head: headResult.ok ? headResult.stdout : null,
    dirtyEntries: statusLines.length,
    worktrees,
    candidateTracking: Object.fromEntries(tracked),
    candidateIgnoreRules: Object.fromEntries(ignoreRules),
  };
}

async function packageScripts(root) {
  try {
    const packageJson = JSON.parse(
      await readFile(join(root, "package.json"), "utf8"),
    );
    const scripts = packageJson.scripts ?? {};
    const names = [
      "dev",
      "debug",
      "build",
      "test",
      "lint",
      "typecheck",
      "package",
      "release",
      "deploy",
    ];
    return Object.fromEntries(
      names
        .filter((name) => scripts[name])
        .map((name) => [name, scripts[name]]),
    );
  } catch {
    return {};
  }
}

async function commandInventory(root, entries, packageScriptMap) {
  const commandSources = [];
  const entryByLowerCase = new Map(
    [...entries].map((name) => [name.toLowerCase(), name]),
  );
  for (const path of COMMAND_SOURCE_FILES) {
    const topLevelEntry = entryByLowerCase.get(path.toLowerCase());
    if (path.includes("/") || topLevelEntry) {
      try {
        const actualPath = path.includes("/") ? path : (topLevelEntry ?? path);
        if ((await lstat(join(root, ...actualPath.split("/")))).isFile())
          commandSources.push(actualPath);
      } catch {
        // A missing optional manifest is not an audit error.
      }
    }
  }

  const taskCommands = {};
  const readOptional = async (path) =>
    readFile(join(root, ...path.split("/")), "utf8").catch(() => "");
  let packageManager = null;
  try {
    const packageText = await readOptional("package.json");
    const packageJson = packageText ? JSON.parse(packageText) : undefined;
    const declared = packageJson?.packageManager?.match(
      /^(npm|pnpm|yarn|bun)(?:@|$)/,
    )?.[1];
    packageManager =
      declared ??
      (packageJson
        ? entryByLowerCase.has("pnpm-lock.yaml")
          ? "pnpm"
          : entryByLowerCase.has("yarn.lock")
            ? "yarn"
            : entryByLowerCase.has("bun.lock") ||
                entryByLowerCase.has("bun.lockb")
              ? "bun"
              : "npm"
        : null);
  } catch {
    // A missing or malformed package manifest does not prevent other task discovery.
  }
  const makeFile = ["GNUmakefile", "Makefile", "makefile"].find((name) =>
    entries.has(name),
  );
  if (makeFile) {
    const text = await readOptional(makeFile);
    for (const match of text.matchAll(/^([A-Za-z0-9_.-]+)\s*:(?![=])/gm)) {
      const target = match[1];
      if (target && target !== ".PHONY")
        taskCommands[`make:${target}`] = `make ${target}`;
    }
  }

  const justFile = ["justfile", "Justfile"].find((name) => entries.has(name));
  if (justFile) {
    const text = await readOptional(justFile);
    for (const match of text.matchAll(
      /^([A-Za-z][A-Za-z0-9_-]*)\s*(?:\([^)]*\))?\s*:/gm,
    ))
      taskCommands[`just:${match[1]}`] = `just ${match[1]}`;
  }

  const taskFile = ["Taskfile.yml", "Taskfile.yaml"].find((name) =>
    entries.has(name),
  );
  if (taskFile) {
    const text = await readOptional(taskFile);
    let inTasks = false;
    for (const line of text.split(/\r?\n/)) {
      if (/^tasks:\s*(?:#.*)?$/.test(line)) {
        inTasks = true;
        continue;
      }
      if (inTasks && /^\S/.test(line)) inTasks = false;
      const match = inTasks && line.match(/^  ([A-Za-z0-9_-]+):\s*(?:#.*)?$/);
      if (match) taskCommands[`task:${match[1]}`] = `task ${match[1]}`;
    }
  }

  let cargoConfigText = "";
  for (const path of [".cargo/config.toml", ".cargo/config"]) {
    cargoConfigText = await readOptional(path);
    if (cargoConfigText) {
      if (!commandSources.includes(path)) commandSources.push(path);
      break;
    }
  }
  if (cargoConfigText) {
    let inAliases = false;
    for (const line of cargoConfigText.split(/\r?\n/)) {
      const section = line.match(/^\s*\[([^\]]+)\]\s*$/)?.[1];
      if (section) {
        inAliases = section === "alias";
        continue;
      }
      const alias = inAliases && line.match(/^\s*([A-Za-z0-9_-]+)\s*=\s*["']/);
      if (alias) taskCommands[`cargo:${alias[1]}`] = `cargo ${alias[1]}`;
    }
  }

  const pyproject = entries.has("pyproject.toml")
    ? await readOptional("pyproject.toml")
    : "";
  if (pyproject) {
    let taskSection = "";
    for (const line of pyproject.split(/\r?\n/)) {
      const section = line.match(/^\s*\[([^\]]+)\]\s*$/)?.[1];
      if (section) {
        taskSection = section;
        continue;
      }
      if (
        /^tool\.(?:poe\.tasks|taskipy\.tasks|hatch\.envs\.[^.]+\.scripts)$/.test(
          taskSection,
        )
      ) {
        const task = line.match(/^\s*([A-Za-z0-9_-]+)\s*=/);
        if (task)
          taskCommands[`python:${task[1]}`] = `configured task ${task[1]}`;
      }
    }
  }

  if (packageManager)
    for (const name of Object.keys(packageScriptMap))
      taskCommands[`${packageManager}:${name}`] =
        `${packageManager} run ${name}`;

  return {
    commands: packageScriptMap,
    packageManager,
    commandSources: [...new Set(commandSources)].sort((a, b) =>
      a.localeCompare(b),
    ),
    taskCommands,
  };
}

export async function inspectProjectLayout(inputRoot, { full = false } = {}) {
  const root = await realpath(resolve(inputRoot));
  if (!(await isDirectory(root)))
    throw new Error("--root must be an existing project directory.");
  const entries = await readTopLevel(root);
  const markerNames = [...entries];
  const stacks = findMarkers(entries, Object.keys(STACK_MARKERS)).map(
    (marker) => STACK_MARKERS[marker],
  );
  const docs = findMarkers(entries, [
    "docs",
    "doc",
    "documentation",
    ".documentation",
  ]);
  const tests = findMarkers(entries, ["tests", "test", "__tests__", "spec"]);
  const docsFiles = markerNames
    .filter((name) =>
      /^(readme|contributing|changelog|changes)(\.|$)/i.test(name),
    )
    .sort((a, b) => a.localeCompare(b));
  const testConfigFiles = markerNames
    .filter((name) =>
      /^(pytest\.ini|tox\.ini|jest\.config\..+|vitest\.config\..+|playwright\.config\..+|karma\.conf\..+|\.coveragerc)$/i.test(
        name,
      ),
    )
    .sort((a, b) => a.localeCompare(b));
  const deploymentPaths = [];
  for (const marker of DEPLOYMENT_MARKERS) {
    if (marker.includes("/")) {
      if (await isDirectory(join(root, ...marker.split("/"))))
        deploymentPaths.push(marker);
    } else if (entries.has(marker)) deploymentPaths.push(marker);
  }
  const outputPaths = [];
  for (const [path, purpose] of OUTPUT_PATHS) {
    const absolute = join(root, ...path.split("/"));
    if (!(await isDirectory(absolute))) continue;
    const ignored = !full && LARGE_PATHS.has(path);
    const size = ignored
      ? {
          entries: null,
          files: null,
          directories: null,
          bytes: null,
          partial: true,
        }
      : await measureTree(root, path, full ? 200000 : 25000);
    outputPaths.push({
      path,
      purpose,
      ...size,
      scan: ignored
        ? "not traversed in standard mode; use --full when needed"
        : full
          ? "full bounded inventory"
          : "bounded inventory",
    });
  }
  const packageScriptMap = await packageScripts(root);
  const commandData = await commandInventory(root, entries, packageScriptMap);
  for (const name of Object.keys(packageScriptMap))
    if (name === "deploy" && !deploymentPaths.includes("package.json"))
      deploymentPaths.push("package.json");
  const allPaths = [...new Set(outputPaths.map((entry) => entry.path))];
  return {
    schemaVersion: 1,
    root,
    generatedAt: new Date().toISOString(),
    readOnly: true,
    stacks: [...new Set(stacks)],
    documentation: { directories: docs, indexFiles: docsFiles },
    tests: { directories: tests, configurationFiles: testConfigFiles },
    ...commandData,
    generatedAndRetainedPaths: outputPaths,
    deployments: [...new Set(deploymentPaths)].sort(),
    git: await gitMetadata(root, allPaths),
    guidance: [
      "Names and ignore rules do not prove a directory is disposable; review its contents, ownership, references, active consumers and project configuration before cleanup.",
      "Keep established paths in place unless an intentional migration is authorized and verified.",
      "This audit never moves or deletes files and never changes Git refs.",
    ],
  };
}

export async function runProjectLayoutCli(args) {
  let root;
  let full = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--root") {
      root = args[++index];
      if (!root || root.startsWith("--"))
        throw new Error("--root requires a project directory.");
    } else if (arg === "--full") full = true;
    else throw new Error("Usage: project-layout --root <directory> [--full]");
  }
  if (!root)
    throw new Error("Usage: project-layout --root <directory> [--full]");
  return inspectProjectLayout(root, { full });
}
