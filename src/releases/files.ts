import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { compare, parts, releasePath, stableVersion } from "./config";

export interface LocalReleaseFile {
  version: string;
  path: string;
}

const packagedFile =
  /\.(?:vsix|exe|msi|msix|dmg|pkg|appimage|deb|rpm|whl|zip|tgz|tar\.gz|tar\.xz|sha256|sha512|sig|asc)$/i;
const filenameVersion = /(?:^|[-_])v?(\d+\.\d+\.\d+)(?=[-_.+]|$)/g;

export async function localReleaseFiles(root: string, versions: string[]) {
  const valid = new Set(
    versions.filter((version) => {
      if (!stableVersion.test(version)) return false;
      try {
        parts(version);
        return true;
      } catch {
        return false;
      }
    }),
  );
  const files: LocalReleaseFile[] = [];
  async function scan(folder: string, version?: string) {
    const absolute = join(root, folder);
    try {
      if (!(await lstat(absolute)).isDirectory()) return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    for (const entry of await readdir(absolute, { withFileTypes: true })) {
      const path = `${folder}/${entry.name}`;
      if (entry.isDirectory() && !version) {
        const nested = entry.name.replace(/^v/, "");
        if (valid.has(nested)) await scan(path, nested);
      } else if (entry.isFile() && packagedFile.test(entry.name)) {
        const tagged = [...entry.name.matchAll(filenameVersion)].map(
          (match) => match[1],
        );
        const found = new Set(
          tagged.length ? tagged : version ? [version] : [],
        );
        if (found.size !== 1) continue;
        const [v] = found;
        if (valid.has(v) && (!version || version === v))
          files.push({ version: v, path });
      }
    }
  }
  await Promise.all([scan("artifacts"), scan("dist")]);
  return files.sort(
    (a, b) => compare(b.version, a.version) || a.path.localeCompare(b.path),
  );
}

export async function openableReleaseFile(
  root: string,
  path: string,
  versions: string[],
) {
  if (
    !(await localReleaseFiles(root, versions)).some(
      (file) => file.path === path,
    )
  )
    return undefined;
  const absolute = await releasePath(root, path);
  return (await lstat(absolute)).isFile() ? absolute : undefined;
}
