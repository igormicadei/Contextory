import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { unzipSync } from "fflate";
import { fileURLToPath } from "node:url";
import {
  inside,
  pathKey,
  projectRoot,
  run,
  smallText,
  targetFile,
} from "./host";
import type { Target } from "./model";
import { parse as parseJsonc } from "jsonc-parser";
import type { ParseError } from "jsonc-parser";
import { t } from "./i18n";

const exec = promisify(execFile);
const archiveMaxBytes = 48 * 1024 * 1024;
const expandedArchiveMaxBytes = 64 * 1024 * 1024;
const archiveEntryMaxBytes = 8 * 1024 * 1024;

export type LocalDocumentation =
  | { kind: "site"; root: string; entry: string }
  | { kind: "markdown"; root: string; path: string; text: string }
  | { kind: "unavailable" };

async function regularFile(file: string): Promise<boolean> {
  try {
    return (await lstat(file)).isFile();
  } catch {
    return false;
  }
}

async function siteAt(
  root: string,
  relative: string,
): Promise<LocalDocumentation | undefined> {
  try {
    const entry = await inside(root, path.join(relative, "index.html"));
    if (!(await stat(entry)).isFile()) return;
    return { kind: "site", root: await realpath(path.dirname(entry)), entry };
  } catch {
    return;
  }
}

function validateArchiveSize(bytes: Buffer): void {
  const start = Math.max(0, bytes.length - 65_557);
  let end = -1;
  for (let offset = bytes.length - 22; offset >= start; offset--) {
    if (bytes.readUInt32LE(offset) === 0x06054b50) {
      end = offset;
      break;
    }
  }
  if (end < 0) throw new Error("The local gh-pages archive is invalid.");
  const archiveCommentBytes = bytes.readUInt16LE(end + 20);
  if (end + 22 + archiveCommentBytes !== bytes.length)
    throw new Error("The local gh-pages archive is invalid.");
  const entries = bytes.readUInt16LE(end + 10);
  const directoryBytes = bytes.readUInt32LE(end + 12);
  const directoryOffset = bytes.readUInt32LE(end + 16);
  let offset = directoryOffset;
  if (
    entries === 0xffff ||
    directoryBytes === 0xffffffff ||
    directoryOffset === 0xffffffff ||
    entries > 20_000 ||
    directoryOffset + directoryBytes > end
  )
    throw new Error("The local gh-pages archive exceeds the preview limits.");
  let expanded = 0;
  for (let index = 0; index < entries; index++) {
    if (
      offset + 46 > bytes.length ||
      bytes.readUInt32LE(offset) !== 0x02014b50
    ) {
      throw new Error("The local gh-pages archive is invalid.");
    }
    const size = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    if (size === 0xffffffff || size > archiveEntryMaxBytes)
      throw new Error(
        "A file in the local gh-pages archive exceeds the preview limits.",
      );
    expanded += size;
    if (expanded > expandedArchiveMaxBytes)
      throw new Error("The local gh-pages archive exceeds the preview limits.");
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (
    offset !== directoryOffset + directoryBytes ||
    expanded > expandedArchiveMaxBytes
  ) {
    throw new Error("The local gh-pages archive is invalid.");
  }
}

async function gitArchive(root: string, commit: string): Promise<Buffer> {
  const result = await exec(
    "git",
    ["archive", "--format=zip", "--prefix=gh-pages/", commit],
    {
      cwd: root,
      windowsHide: true,
      timeout: 30_000,
      maxBuffer: archiveMaxBytes,
      encoding: "buffer",
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", NO_COLOR: "1" },
    },
  );
  const bytes = Buffer.isBuffer(result.stdout)
    ? result.stdout
    : Buffer.from(result.stdout);
  if (bytes.length > archiveMaxBytes)
    throw new Error("The local gh-pages archive exceeds the preview limits.");
  validateArchiveSize(bytes);
  return bytes;
}

async function ghPagesSite(
  projectRoot: string,
  storageRoot: string,
  source: "remote" | "local",
): Promise<LocalDocumentation | undefined> {
  let repository: string;
  try {
    repository = await realpath(
      await run("git", ["rev-parse", "--show-toplevel"], projectRoot, 5_000),
    );
  } catch {
    return;
  }
  let output: string;
  try {
    output = await run(
      "git",
      [
        "for-each-ref",
        "--format=%(refname)%00%(objectname)",
        "refs/heads/gh-pages",
        "refs/remotes",
      ],
      repository,
      5_000,
    );
  } catch {
    return;
  }
  const refs = output
    .split(/\r?\n/)
    .flatMap((line) => {
      const [ref, commit] = line.split("\0");
      const matchesSource =
        source === "remote"
          ? ref.startsWith("refs/remotes/")
          : ref === "refs/heads/gh-pages";
      if (
        !commit ||
        !matchesSource ||
        (!ref.endsWith("/gh-pages") && ref !== "refs/heads/gh-pages")
      )
        return [];
      return [{ ref, commit }];
    })
    .sort(
      (a, b) =>
        Number(b.ref === "refs/remotes/origin/gh-pages") -
          Number(a.ref === "refs/remotes/origin/gh-pages") ||
        a.ref.localeCompare(b.ref),
    );
  const selected = refs[0];
  if (!selected) return;

  const key = createHash("sha256")
    .update(pathKey(repository) + "\0" + selected.commit)
    .digest("hex");
  const parent = path.join(storageRoot, "project-documentation", "gh-pages");
  const destination = path.join(parent, key);
  const cached = await siteAt(destination, ".");
  if (cached) return cached;

  await mkdir(parent, { recursive: true });
  const temporary = await mkdtemp(path.join(parent, ".extract-"));
  try {
    const files = unzipSync(await gitArchive(repository, selected.commit));
    let expanded = 0;
    for (const [archivePath, data] of Object.entries(files)) {
      const relative = archivePath.startsWith("gh-pages/")
        ? archivePath.slice("gh-pages/".length)
        : archivePath;
      if (
        !relative ||
        relative.endsWith("/") ||
        relative.includes("\\") ||
        path.posix.isAbsolute(relative) ||
        relative
          .split("/")
          .some((part) => !part || part === "." || part === "..")
      )
        continue;
      if (data.length > archiveEntryMaxBytes)
        throw new Error(
          "A file in the local gh-pages archive exceeds the preview limits.",
        );
      expanded += data.length;
      if (expanded > expandedArchiveMaxBytes)
        throw new Error(
          "The local gh-pages archive exceeds the preview limits.",
        );
      const target = path.resolve(temporary, ...relative.split("/"));
      const fromRoot = path.relative(temporary, target);
      if (
        fromRoot === ".." ||
        fromRoot.startsWith(".." + path.sep) ||
        path.isAbsolute(fromRoot)
      )
        continue;
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, data, { flag: "wx" });
    }
    const entry = path.join(temporary, "index.html");
    if (!(await regularFile(entry))) return;
    try {
      await rename(temporary, destination);
    } catch (error) {
      if (!(await regularFile(path.join(destination, "index.html"))))
        throw error;
    }
    const cachedSite = await siteAt(destination, ".");
    if (cachedSite) return cachedSite;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

async function localBuiltSite(
  root: string,
): Promise<LocalDocumentation | undefined> {
  const candidates = [
    ".documentation/site",
    ".lattix/docs",
    "docs/_site",
    "docs/site",
    "docs/build/html",
    "docs/_build/html",
    "docs/build",
    "docs",
    "documentation",
    "website/build",
    "_site",
    "site",
    "build/docs/html",
    "build/docs",
    "dist/docs",
    "public/docs",
    "gh-pages",
  ];
  for (const candidate of candidates) {
    const found = await siteAt(root, candidate);
    if (found) return found;
  }
}

async function readme(root: string): Promise<LocalDocumentation | undefined> {
  let names: string[];
  try {
    names = await readdir(root);
  } catch {
    return;
  }
  const name = names.find((value) => value.toLocaleLowerCase() === "readme.md");
  if (!name) return;
  try {
    const file = await inside(root, name);
    if (!(await regularFile(file))) return;
    return {
      kind: "markdown",
      root,
      path: file,
      text: await smallText(file, 512 * 1024),
    };
  } catch {
    return;
  }
}

export async function projectDocumentationRoots(
  target: Target,
): Promise<string[]> {
  if (target.kind === "folder") return [await projectRoot(target)];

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
  ) as { folders?: { path?: unknown }[] };
  if (errors.length || !Array.isArray(workspace?.folders)) return [];

  const roots: string[] = [];
  const seen = new Set<string>();
  for (const folder of workspace.folders) {
    if (typeof folder.path !== "string" || !folder.path.trim()) continue;
    let candidate: string;
    try {
      candidate = /^file:/i.test(folder.path)
        ? fileURLToPath(new URL(folder.path))
        : path.resolve(path.dirname(workspaceFile), folder.path);
      candidate = await realpath(candidate);
      if (!(await stat(candidate)).isDirectory()) continue;
    } catch {
      continue;
    }
    const key = pathKey(candidate);
    if (!seen.has(key)) {
      seen.add(key);
      roots.push(candidate);
    }
  }
  return roots;
}

export async function resolveProjectDocumentation(
  projectRoots: string[],
  storageRoot: string,
): Promise<LocalDocumentation> {
  for (const projectRoot of projectRoots) {
    const ghPages = await ghPagesSite(projectRoot, storageRoot, "remote").catch(
      () => undefined,
    );
    if (ghPages) return ghPages;
  }
  for (const projectRoot of projectRoots) {
    const built = await localBuiltSite(projectRoot);
    if (built) return built;
  }
  for (const projectRoot of projectRoots) {
    const ghPages = await ghPagesSite(projectRoot, storageRoot, "local").catch(
      () => undefined,
    );
    if (ghPages) return ghPages;
  }
  for (const projectRoot of projectRoots) {
    const document = await readme(projectRoot);
    if (document) return document;
  }
  return { kind: "unavailable" };
}
