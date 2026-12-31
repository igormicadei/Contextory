import { realpath } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { sameProjectPath } from "../storage/project-location";

/** Resolve the opened workspace entry used to route project operations. */
export async function workspaceFolderForRoot<
  T extends { uri: { fsPath: string } },
>(folders: readonly T[] | undefined, root: string): Promise<T | undefined> {
  if (!isAbsolute(root)) return;
  const direct = folders?.find((folder) =>
    sameProjectPath(folder.uri.fsPath, root),
  );
  if (direct) return direct;
  const canonical = await realpath(root).catch(() => undefined);
  if (!canonical) return;
  const matches = await Promise.all(
    (folders ?? []).map(async (folder) => {
      const path = await realpath(folder.uri.fsPath).catch(() => undefined);
      return path && sameProjectPath(path, canonical) ? folder : undefined;
    }),
  );
  return matches.find((folder) => folder !== undefined);
}
