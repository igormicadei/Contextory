import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { lstat, readdir, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { ContextoryError, type SourceSnapshot } from "../contracts/model";
const exec = promisify(execFile);
const blocked =
  /(^|[\\/])(?:\.git|node_modules|\.contextory-local|\.venv|venv|__pycache__)(?:[\\/]|$)/;
export async function workspacePath(
  root: string,
  input: string,
): Promise<string> {
  if (!input || isAbsolute(input) || /(^|[\\/])\.\.(?:[\\/]|$)/.test(input))
    throw new ContextoryError(
      "INVALID_PATH",
      "Use a workspace-relative path without parent traversal.",
    );
  const base = await realpath(root);
  const path = await realpath(resolve(base, input));
  const rel = relative(base, path);
  if (rel.startsWith("..") || isAbsolute(rel) || blocked.test(rel))
    throw new ContextoryError(
      "INVALID_PATH",
      "Path is outside the authorized source workspace.",
    );
  return path;
}
export async function workspaceFiles(
  root: string,
  limit = 100000,
): Promise<string[]> {
  try {
    const result = await exec(
      "git",
      [
        "-C",
        root,
        "ls-files",
        "--cached",
        "--others",
        "--exclude-standard",
        "-z",
      ],
      { maxBuffer: 32 * 1024 * 1024, windowsHide: true, timeout: 10000 },
    );
    const files = [
      ...new Set(
        result.stdout.split("\0").filter((path) => path && !blocked.test(path)),
      ),
    ].sort();
    if (files.length > limit)
      throw new ContextoryError(
        "SOURCE_LIMIT",
        `Source manifest exceeds ${limit} files; narrow the workspace.`,
      );
    if (!files.length) {
      const top = await exec(
        "git",
        ["-C", root, "rev-parse", "--show-toplevel"],
        { windowsHide: true, timeout: 3000 },
      );
      if ((await realpath(top.stdout.trim())) !== (await realpath(root)))
        throw new Error(
          "Workspace has no files in its enclosing repository; enumerate the explicitly opened folder.",
        );
    }
    return files;
  } catch (error) {
    if (error instanceof ContextoryError) throw error;
  }
  const found: string[] = [];
  const walk = async (directory: string) => {
    for (const entry of await readdir(resolve(root, directory), {
      withFileTypes: true,
    })) {
      const name = directory ? `${directory}/${entry.name}` : entry.name;
      if (
        entry.isSymbolicLink() ||
        blocked.test(name) ||
        /^\.artifacts\/runs(?:\/|$)/.test(name) ||
        /(^|\/)(?:dist|build|coverage|artifacts|test-results|playwright-report|\.next)(\/|$)/.test(
          name,
        )
      )
        continue;
      if (entry.isDirectory()) await walk(name);
      else if (entry.isFile()) found.push(name);
      if (found.length > limit)
        throw new ContextoryError(
          "SOURCE_LIMIT",
          `Source manifest exceeds ${limit} files; narrow the workspace.`,
        );
    }
  };
  await walk("");
  return found.sort();
}
/** PT-BR: Assina os arquivos completos com buffer limitado e recusa mudanças durante a leitura.
 * EN: Hash complete files with a bounded buffer and reject changes during a read.
 */
export async function sourceSnapshot(
  root: string,
  scope?: { worktreeId?: string; repositoryId?: string },
): Promise<SourceSnapshot> {
  const hash = createHash("sha256");
  const files = await workspaceFiles(root);
  let count = 0;
  for (const name of files) {
    const path = resolve(root, name);
    try {
      const stat = await lstat(path);
      if (stat.isSymbolicLink()) {
        hash.update(name).update("symlink");
        continue;
      }
      if (!stat.isFile()) continue;
      const contentHash = createHash("sha256");
      const verifiedPath = await workspacePath(root, name);
      for await (const chunk of createReadStream(verifiedPath, {
        highWaterMark: 1024 * 1024,
      })) {
        contentHash.update(chunk);
      }
      const checked = await lstat(path);
      if (
        !checked.isFile() ||
        checked.size !== stat.size ||
        checked.mtimeMs !== stat.mtimeMs ||
        checked.ctimeMs !== stat.ctimeMs ||
        checked.dev !== stat.dev ||
        checked.ino !== stat.ino
      )
        throw new ContextoryError(
          "STALE_SOURCE",
          `Source file ${name} changed during snapshot.`,
        );
      hash
        .update(name.replaceAll("\\", "/"))
        .update("\0")
        .update(contentHash.digest());
      count++;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        hash.update(name).update("deleted");
        continue;
      }
      throw error;
    }
  }
  const gitHead = await exec("git", ["-C", root, "rev-parse", "HEAD"], {
    windowsHide: true,
    timeout: 3000,
  }).then(
    (r) => r.stdout.trim(),
    () => undefined,
  );
  hash.update(gitHead ?? "no-head");
  if (scope?.worktreeId) hash.update("\0checkout:").update(scope.worktreeId);
  return {
    hash: hash.digest("hex"),
    files: count,
    gitHead,
    capturedAt: new Date().toISOString(),
    ...(scope?.worktreeId
      ? { worktreeId: scope.worktreeId, repositoryId: scope.repositoryId }
      : {}),
  };
}
