import { open, readFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { ContextoryError } from "../contracts/model";
import type { ReleaseGit } from "../releases/git";

/** Serialize Git mutations shared by request workflows and project releases. */
export async function withRepositoryGitLock<T>(
  git: ReleaseGit,
  operation: () => Promise<T>,
): Promise<T> {
  await git.assertRoot();
  const gitDir = resolve(
    git.root,
    await git.run(["rev-parse", "--git-common-dir"]),
  );
  // Keep the legacy lock path so release publication and request merges exclude
  // one another even when they run through separate service managers.
  const path = join(gitDir, "contextory-release.lock");
  try {
    const old = JSON.parse(await readFile(path, "utf8")) as { pid?: number };
    if (!Number.isInteger(old.pid) || Number(old.pid) <= 0)
      throw new ContextoryError(
        "GIT_BUSY",
        "An unrecognized Contextory Git mutation lock exists.",
      );
    try {
      process.kill(Number(old.pid), 0);
      throw new ContextoryError(
        "GIT_BUSY",
        "Another Contextory Git mutation owns this repository.",
      );
    } catch (error) {
      if (error instanceof ContextoryError) throw error;
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
    await unlink(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  let handle;
  try {
    handle = await open(path, "wx", 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST")
      throw new ContextoryError(
        "GIT_BUSY",
        "Another Contextory Git mutation owns this repository.",
      );
    throw error;
  }
  try {
    await handle.writeFile(JSON.stringify({ pid: process.pid }));
    await handle.close();
    return await operation();
  } finally {
    await handle.close().catch(() => {});
    await unlink(path).catch(() => {});
  }
}
