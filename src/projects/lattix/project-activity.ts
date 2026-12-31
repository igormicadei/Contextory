import { stat } from "node:fs/promises";

export type ProjectActivity = { folderChanged?: string };

export async function projectActivity(root: string): Promise<ProjectActivity> {
  const folderChanged = await stat(root).then(
    (info) => info.mtime.toISOString(),
    () => undefined,
  );
  return folderChanged ? { folderChanged } : {};
}
