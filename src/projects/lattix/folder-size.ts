import { lstat, readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setImmediate as yieldToEventLoop } from "node:timers/promises";
import { parse as parseJsonc } from "jsonc-parser";
import type { ParseError } from "jsonc-parser";
import {
  errorMessage,
  pathKey,
  projectRoot,
  smallText,
  targetFile,
} from "./host";
import { t } from "./i18n";
import type {
  FolderStorageCategory,
  FolderStorageEntry,
  FolderStorageSummary,
} from "./intake-contract";
import type { Target } from "./model";

const maxEntries = 200_000;
const maxDepth = 32;
const maxFirstLevel = 20;
const maxNested = 10;
const maxUnreadablePaths = 8;

export type ProjectStorageLocation = {
  label: string;
  root?: string;
  error?: string;
};

const emptyCategories = (): Record<FolderStorageCategory, number> => ({
  test: 0,
  build: 0,
  python: 0,
  node: 0,
  assets: 0,
  runtime: 0,
  cache: 0,
  context: 0,
  git: 0,
  other: 0,
});

function categoryFor(relativePath: string): FolderStorageCategory {
  const segments = relativePath
    .split(/[\\/]/)
    .filter(Boolean)
    .map((segment) => segment.toLowerCase());
  for (const segment of segments) {
    if (segment === ".git") return "git";
    if (
      segment.startsWith(".contextory") ||
      [".agents", ".claude", ".codex", ".mcp.json"].includes(segment) ||
      segment.startsWith("contextory.")
    )
      return "context";
    if (
      [
        ".vscode-test",
        "test-results",
        "test-output",
        "test-artifacts",
        "coverage",
        ".nyc_output",
        "playwright-report",
        "playwright-results",
        ".artifacts",
      ].includes(segment)
    )
      return "test";
    if (
      [
        "dist",
        "build",
        "build-cache",
        "out",
        "target",
        "release",
        "releases",
        "artifacts",
        "release-artifacts",
        ".next",
        ".output",
        ".turbo",
      ].includes(segment)
    )
      return "build";
    if (
      [
        ".venv",
        "venv",
        "virtualenv",
        "__pypackages__",
        "site-packages",
      ].includes(segment)
    )
      return "python";
    if (["node_modules", "bower_components", "web_modules"].includes(segment))
      return "node";
    if (
      [
        "assets",
        "data",
        "datasets",
        "models",
        "weights",
        "checkpoints",
      ].includes(segment)
    )
      return "assets";
    if (
      [
        "runtime",
        "runtimes",
        "deploy",
        "deployment",
        "docker",
        "containers",
      ].includes(segment)
    )
      return "runtime";
    if (
      [
        ".cache",
        "cache",
        "caches",
        ".npm",
        ".pnpm-store",
        ".yarn",
        ".pip",
        ".uv",
        "pip-cache",
        "npm-cache",
        "ms-playwright",
      ].includes(segment)
    )
      return "cache";
  }
  return "other";
}

function isWithin(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}

function keepLargest(
  entries: FolderStorageEntry[],
  entry: FolderStorageEntry,
  limit: number,
): void {
  if (entries.length < limit) entries.push(entry);
  else if (entry.bytes > entries[entries.length - 1].bytes)
    entries[entries.length - 1] = entry;
  else return;
  entries.sort(
    (left, right) =>
      right.bytes - left.bytes || left.path.localeCompare(right.path),
  );
}

export async function projectStorageLocations(
  target: Target,
  signal: AbortSignal,
): Promise<ProjectStorageLocation[]> {
  if (target.kind === "folder") {
    const root = await projectRoot(target);
    return [{ label: path.basename(root) || root, root }];
  }

  const workspaceFile = await realpath(targetFile(target));
  if (
    pathKey(workspaceFile) !== target.key ||
    !(await stat(workspaceFile)).isFile()
  ) {
    throw new Error(t("The selected location changed. Choose it again."));
  }
  const errors: ParseError[] = [];
  const workspace = parseJsonc(
    await smallText(workspaceFile, 512 * 1024),
    errors,
    { allowTrailingComma: true },
  ) as { folders?: Array<{ path?: unknown }> };
  if (errors.length || !Array.isArray(workspace?.folders)) {
    throw new Error(t("Could not read folders from this saved workspace."));
  }

  const locations: ProjectStorageLocation[] = [];
  const seenPaths = new Set<string>();
  const seenRoots = new Set<string>();
  for (const folder of workspace.folders) {
    signal.throwIfAborted();
    if (typeof folder?.path !== "string" || !folder.path.trim()) continue;
    let candidate: string;
    let label = folder.path;
    try {
      candidate = /^file:/i.test(folder.path)
        ? fileURLToPath(new URL(folder.path))
        : path.resolve(path.dirname(workspaceFile), folder.path);
      label = path.basename(candidate) || label;
      const lexicalKey = pathKey(candidate);
      if (seenPaths.has(lexicalKey)) continue;
      seenPaths.add(lexicalKey);

      const root = await realpath(candidate);
      if (!(await stat(root)).isDirectory()) {
        locations.push({
          label,
          error: t("The project location is not a folder."),
        });
        continue;
      }
      const rootKey = pathKey(root);
      if (seenRoots.has(rootKey)) continue;
      seenRoots.add(rootKey);
      locations.push({ label: path.basename(root) || label, root });
    } catch (error) {
      signal.throwIfAborted();
      locations.push({ label, error: errorMessage(error) });
    }
  }
  return locations;
}

export async function scanFolderStorage(
  root: string,
  signal: AbortSignal,
): Promise<FolderStorageSummary> {
  const canonicalRoot = await realpath(root);
  const rootInfo = await lstat(canonicalRoot);
  if (!rootInfo.isDirectory())
    throw new Error(t("The project location is not a folder."));

  const categories = emptyCategories();
  const firstLevel: FolderStorageEntry[] = [];
  const nested: FolderStorageEntry[] = [];
  let totalBytes = 0;
  let fileCount = 0;
  let directoryCount = 0;
  let scannedEntries = 0;
  let unreadableCount = 0;
  const unreadablePaths: string[] = [];
  let skippedSymlinkCount = 0;
  let entryLimitReached = false;
  let depthLimitReached = false;
  let rootFilesBytes = 0;
  let firstLevelCount = 0;
  let nestedCount = 0;
  const markUnreadable = (relativePath: string): void => {
    unreadableCount++;
    if (unreadablePaths.length < maxUnreadablePaths)
      unreadablePaths.push(relativePath || ".");
  };

  const visit = async (
    directory: string,
    relativeDirectory: string,
    depth: number,
  ): Promise<number> => {
    signal.throwIfAborted();
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      signal.throwIfAborted();
      markUnreadable(relativeDirectory);
      return 0;
    }

    let directoryBytes = 0;
    for (const entry of entries) {
      signal.throwIfAborted();
      if (scannedEntries >= maxEntries) {
        entryLimitReached = true;
        break;
      }
      scannedEntries++;
      const absolute = path.join(directory, entry.name);
      const relative = relativeDirectory
        ? path.join(relativeDirectory, entry.name)
        : entry.name;

      let info;
      try {
        info = await lstat(absolute);
      } catch {
        signal.throwIfAborted();
        markUnreadable(relative);
        continue;
      }
      if (info.isSymbolicLink()) {
        skippedSymlinkCount++;
        continue;
      }

      if (info.isDirectory()) {
        directoryCount++;
        const resolved = await realpath(absolute).catch(() => undefined);
        if (!resolved) {
          signal.throwIfAborted();
          markUnreadable(relative);
          continue;
        }
        if (!isWithin(canonicalRoot, resolved)) {
          skippedSymlinkCount++;
          continue;
        }
        if (depth >= maxDepth) {
          depthLimitReached = true;
          continue;
        }

        const bytes = await visit(absolute, relative, depth + 1);
        directoryBytes += bytes;
        const folder: FolderStorageEntry = {
          path: relative,
          bytes,
          category: categoryFor(relative),
        };
        if (depth === 0) {
          firstLevelCount++;
          keepLargest(firstLevel, folder, maxFirstLevel);
        } else {
          nestedCount++;
          keepLargest(nested, folder, maxNested);
        }
      } else if (info.isFile()) {
        const bytes = info.size;
        const category = categoryFor(relative);
        directoryBytes += bytes;
        fileCount++;
        categories[category] += bytes;
        if (!relativeDirectory) rootFilesBytes += bytes;
      }

      if (scannedEntries % 512 === 0) await yieldToEventLoop();
    }
    return directoryBytes;
  };

  totalBytes = await visit(canonicalRoot, "", 0);
  if (rootFilesBytes > 0) {
    firstLevel.unshift({ path: ".", bytes: rootFilesBytes, category: "other" });
  }

  return {
    label: path.basename(canonicalRoot) || canonicalRoot,
    totalBytes,
    fileCount,
    directoryCount,
    scannedEntries,
    categories,
    firstLevel,
    firstLevelOmitted: Math.max(0, firstLevelCount - maxFirstLevel),
    nested,
    nestedOmitted: Math.max(0, nestedCount - maxNested),
    unreadableCount,
    unreadablePaths,
    unreadableOmitted: Math.max(0, unreadableCount - unreadablePaths.length),
    skippedSymlinkCount,
    entryLimitReached,
    depthLimitReached,
    partial: unreadableCount > 0 || entryLimitReached || depthLimitReached,
  };
}
