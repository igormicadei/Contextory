import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, constants } from "node:fs";
import { copyFile, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { releaseConfig } from "./config";

const exec = promisify(execFile);
const gh = async (args: string[]) =>
  (
    await exec("gh", args, {
      cwd: tmpdir(),
      windowsHide: true,
      timeout: 120_000,
    })
  ).stdout;
const safeAssetName = /^[a-z0-9][a-z0-9._+-]{0,199}$/i;
const downloadable =
  /\.(?:vsix|exe|msi|msix|dmg|pkg|appimage|deb|rpm|whl|zip|tgz|tar\.gz|tar\.xz)$/i;
const sha256 = /^sha256:([a-f0-9]{64})$/i;
const asset = z.object({
  name: z.string(),
  size: z.number().int().nonnegative(),
  digest: z.string().nullish(),
});
const metadata = z.object({
  tagName: z.string(),
  isDraft: z.boolean(),
  assets: z.array(asset),
});
type ReleaseAssets = {
  repo: string;
  tag: string;
  assets: z.infer<typeof asset>[];
};

export function githubRepository(remote: string) {
  return /^(?:https:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?$/i.exec(
    remote.trim(),
  )?.[1];
}

export async function githubReleaseAssets(root: string, tag: string) {
  if (!/^[a-z0-9][a-z0-9._-]{0,159}$/i.test(tag))
    throw new Error("The selected release must have a valid tag.");
  const { remote } = await releaseConfig(root);
  const { stdout } = await exec("git", ["remote", "get-url", remote], {
    cwd: root,
    windowsHide: true,
    timeout: 5000,
  });
  const repo = githubRepository(stdout);
  if (!repo)
    throw new Error("The configured release remote must be on GitHub.");
  const release = metadata.parse(
    JSON.parse(
      await gh([
        "release",
        "view",
        tag,
        "--repo",
        repo,
        "--json",
        "tagName,isDraft,assets",
      ]),
    ),
  );
  if (release.tagName !== tag || release.isDraft)
    throw new Error("The selected tag has no published GitHub Release.");
  return {
    repo,
    tag,
    assets: release.assets.filter(({ name }) => safeAssetName.test(name)),
  };
}

export const downloadableAssets = ({ assets }: ReleaseAssets) =>
  assets.filter(({ name }) => downloadable.test(name));

async function hashFile(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

export async function saveGitHubReleaseAsset(
  release: ReleaseAssets,
  name: string,
  destination: string,
  run = gh,
) {
  const { repo, tag, assets } = release;
  const selected = downloadableAssets(release).find(
    (item) => item.name === name,
  );
  if (!selected || !safeAssetName.test(name))
    throw new Error("Choose an asset from the selected GitHub Release.");
  const scratch = await mkdtemp(join(tmpdir(), "contextory-release-"));
  try {
    const fetchAsset = async (file: z.infer<typeof asset>) => {
      if (!safeAssetName.test(file.name))
        throw new Error("Invalid release asset name.");
      const output = join(scratch, file.name);
      await run([
        "release",
        "download",
        tag,
        "--repo",
        repo,
        "--pattern",
        file.name,
        "--output",
        output,
      ]);
      if ((await stat(output)).size !== file.size)
        throw new Error("GitHub asset size differs.");
      return output;
    };
    let expected =
      selected.digest && sha256.exec(selected.digest)?.[1].toLowerCase();
    if (!expected) {
      const checksum = assets.find(
        (item) =>
          item.name === name + ".sha256" ||
          item.name === name.replace(/\.[^.]+$/, ".sha256"),
      );
      if (!checksum || checksum.size > 64_000)
        throw new Error(
          "GitHub did not provide a verifiable SHA-256 for this release asset.",
        );
      const lines = (await readFile(await fetchAsset(checksum), "utf8")).split(
        /\r?\n/,
      );
      const match = lines
        .map((line) => /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(line.trim()))
        .find((line) => line?.[2] === name);
      expected = match?.[1].toLowerCase();
    }
    if (!expected)
      throw new Error(
        "The release checksum does not identify the selected asset.",
      );
    const local = await fetchAsset(selected);
    if ((await hashFile(local)) !== expected)
      throw new Error("Downloaded release asset does not match its SHA-256.");
    await copyFile(local, destination, constants.COPYFILE_EXCL);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
