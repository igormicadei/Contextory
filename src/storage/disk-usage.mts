import { lstat, opendir, readdir, realpath, statfs } from "node:fs/promises";
import { join, relative } from "node:path";

export const GiB = 1024 ** 3;
const defaultPaths = [
  ".validation",
  "test-results",
  ".artifacts",
  "build",
  "dist",
  "target",
  "src-tauri/target",
  "artifacts",
  "coverage",
  "playwright-report",
  "node_modules",
  ".venv",
  ".contextory-local",
];

const gitMetadata = (name: string) => name.toLowerCase() === ".git";

function storagePath(path: string) {
  return (
    path.length <= 240 &&
    path
      .split("/")
      .every(
        (part) =>
          part &&
          part !== "." &&
          part !== ".." &&
          !gitMetadata(part) &&
          !/[\\:\x00-\x1f]/.test(part) &&
          !/[ .]$/.test(part),
      )
  );
}

export async function diskSpace(path: string) {
  const fs = await statfs(path);
  const availableBytes = fs.bavail * fs.bsize;
  return {
    availableBytes,
    capacityBytes: fs.blocks * fs.bsize,
    status:
      availableBytes < 50 * GiB
        ? "critical"
        : availableBytes < 80 * GiB
          ? "warning"
          : "ok",
  };
}

export async function checkBuildSpace(path: string) {
  const volume = await diskSpace(path);
  const available = (volume.availableBytes / GiB).toFixed(1);
  if (volume.availableBytes < GiB)
    throw new Error(
      `Build needs at least 1 GiB free on its output volume (${available} GiB available).`,
    );
  if (volume.status !== "ok")
    console.warn(
      `Build volume is ${volume.status}: ${available} GiB available.`,
    );
}

async function hasGit(directory: string) {
  try {
    await lstat(join(directory, ".git"));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return false;
  }
}

export async function diskUsage(
  workspace: string,
  paths?: readonly string[],
  full = false,
) {
  if (paths && (paths.length < 1 || paths.length > 12))
    throw new Error("Supply at most 12 workspace-relative storage paths.");
  const root = await realpath(workspace);
  const selected = paths
    ? paths.map((path) => path.replaceAll("\\", "/"))
    : [
        ...defaultPaths,
        ...(await readdir(root, { withFileTypes: true }))
          .filter(
            (entry) =>
              entry.name.startsWith(".") &&
              storagePath(entry.name) &&
              (entry.isDirectory() || entry.isSymbolicLink()),
          )
          .map(({ name }) => name)
          .sort(),
      ];
  for (const path of selected)
    if (!storagePath(path))
      throw new Error(`Expected a workspace-relative storage path: ${path}`);
  const targets = [...new Set(selected)];
  const deadline = full ? Infinity : performance.now() + 15_000;
  const locations = [];
  for (const [index, path] of targets.entries()) {
    const now = performance.now();
    // Leave some scan time for every remaining location, even after a large cache.
    const scanUntil = now + (deadline - now) / (targets.length - index);
    const result = {
      path,
      bytes: 0,
      files: 0,
      skipped: 0,
      missing: false,
      partial: false,
    };
    locations.push(result);
    let remaining = full ? Infinity : 60_000;
    async function scan(current: string): Promise<void> {
      if (--remaining < 0 || performance.now() >= scanUntil) {
        result.partial = true;
        return;
      }
      const info = await lstat(current);
      if (info.isSymbolicLink()) {
        result.skipped++;
      } else if (info.isFile()) {
        result.bytes += info.size;
        result.files++;
      } else if (info.isDirectory()) {
        // Recheck containment before descending, including Windows junctions.
        if (
          relative(current, await realpath(current)) ||
          (await hasGit(current))
        ) {
          result.skipped++;
          return;
        }
        for await (const entry of await opendir(current)) {
          try {
            await scan(join(current, entry.name));
          } catch {
            result.partial = true;
          }
          if (remaining < 0 || performance.now() >= scanUntil) {
            result.partial = true;
            break;
          }
        }
      }
    }
    try {
      let current = root;
      for (const part of path.split("/")) {
        current = join(current, part);
        if (
          (await lstat(current)).isSymbolicLink() ||
          relative(current, await realpath(current))
        ) {
          result.skipped++;
          break;
        }
        if (current !== join(root, path) && (await hasGit(current))) {
          result.skipped++;
          break;
        }
      }
      if (!result.skipped) await scan(current);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        result.missing = true;
      else result.partial = true;
    }
  }
  const volume = await diskSpace(root);
  locations.sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));
  const review = locations
    .filter(({ bytes }) => bytes >= GiB)
    .slice(0, 5)
    .map(({ path, bytes, partial }) => ({
      path,
      bytes,
      partial,
      action:
        /(^|\/)(build|dist|target|node_modules|\.venv|vscode-cache)(\/|$)/.test(
          path,
        )
          ? "Find the owning build or cache command, check active consumers and preserve any unique installer before using its cleanup command."
          : path.startsWith(".") &&
              !/^\.(artifacts?|validation)(\/|$)/.test(path)
            ? "Inspect this directory's purpose and which files are tracked or in use. Preserve project documentation, configuration, ledgers and pinned evidence. Review owned generated output for cleanup."
            : "Review whether these are complete runs or published artifacts. Keep pinned evidence and unique files, then retire verified redundant copies.",
    }));
  return {
    root,
    measuredAt: new Date().toISOString(),
    volume,
    measurement: "logical file bytes by path",
    locations,
    review,
    agentAction:
      review.length || volume.status !== "ok"
        ? "Review the largest paths and prepare an authorized cleanup. Check Git worktrees, active processes, retained evidence and release digests before removing files. Rerun the audit afterward and report the change in available bytes."
        : null,
  };
}

export async function auditProjects(collection: string, full = false) {
  const root = await realpath(collection);
  const entries = (await readdir(root, { withFileTypes: true }))
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.isSymbolicLink() &&
        !gitMetadata(entry.name),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const projects: Array<
    Awaited<ReturnType<typeof diskUsage>> & { sampledBytes: number }
  > = [];
  const skipped: string[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, entries.length) }, async () => {
      for (let entry = entries[next++]; entry; entry = entries[next++]) {
        try {
          const path = join(root, entry.name);
          if (relative(path, await realpath(path))) {
            skipped.push(entry.name);
            continue;
          }
          const project = await diskUsage(path, undefined, full);
          projects.push({
            ...project,
            sampledBytes: project.locations.reduce(
              (total, item) => total + item.bytes,
              0,
            ),
          });
        } catch {
          skipped.push(entry.name);
        }
      }
    }),
  );
  projects.sort(
    (a, b) => b.sampledBytes - a.sampledBytes || a.root.localeCompare(b.root),
  );
  return {
    root,
    measuredAt: new Date().toISOString(),
    projects,
    skipped: skipped.sort(),
    volume: await diskSpace(root),
    mode: full ? "full" : "bounded",
    measurement:
      "sampled logical bytes from common generated locations and dot-prefixed folders in immediate project directories",
    agentAction:
      "Start with the largest measured projects and paths. Have the agent review active work, Git worktrees, unique data and published digests before authorized cleanup, then repeat the scan to report space reclaimed.",
  };
}
