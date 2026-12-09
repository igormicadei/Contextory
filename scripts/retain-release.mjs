import { constants, createReadStream } from "node:fs";
import {
  copyFile,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  unlink,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { outputDirectory, plainPath, withOutputLock } from "./build-paths.mjs";

const repo = "igormicadei/Contextory";
const stableTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const packageFile = /^contextory-workspace-(\d+\.\d+\.\d+)\.(vsix|sha256)$/;
const gh = (args) =>
  execFileSync("gh", args, {
    windowsHide: true,
    encoding: "utf8",
    timeout: 60_000,
    maxBuffer: 16 * 1024 * 1024,
  });
const api = (...args) => JSON.parse(gh(["api", ...args]));

async function digest(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return "sha256:" + hash.digest("hex");
}

function publishedAssets(releases) {
  const published = new Map();
  for (const release of releases) {
    if (
      release.draft ||
      release.prerelease ||
      !stableTag.test(release.tag_name)
    )
      continue;
    for (const asset of release.assets)
      if (
        packageFile.exec(asset.name)?.[1] === release.tag_name.slice(1) &&
        asset.state === "uploaded" &&
        /^sha256:[0-9a-f]{64}$/.test(asset.digest)
      )
        published.set(asset.name, asset.digest);
  }
  return published;
}

export async function planRetention(
  directory,
  latest,
  releases,
  tracked,
  verified,
) {
  const keep = ["vsix", "sha256"].map(
    (suffix) => `contextory-workspace-${latest.tag_name.slice(1)}.${suffix}`,
  );
  const published = publishedAssets([...releases, latest]);
  if (keep.some((name) => !published.has(name)))
    throw new Error(
      "Latest stable release must have uploaded VSIX and checksum assets with GitHub digests.",
    );
  if (
    verified &&
    (latest.tag_name !== verified.tag ||
      keep.some((name) => published.get(name) !== verified.digests.get(name)))
  )
    throw new Error(
      "The latest stable tag or its assets changed after verification.",
    );
  const retire = [],
    preserved = [];
  for (const name of await readdir(directory).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  })) {
    if (
      !name.startsWith("contextory-workspace-") ||
      !/\.(vsix|sha256)$/.test(name) ||
      keep.includes(name)
    )
      continue;
    if (tracked.has(name)) {
      preserved.push({ name, reason: "tracked evidence" });
      continue;
    }
    const path = join(directory, name);
    const expected = published.get(name);
    if (
      expected &&
      (await plainPath(path).catch(() => undefined))?.isFile() &&
      (await digest(path)) === expected
    )
      retire.push({ name, digest: expected });
    else
      preserved.push({ name, reason: "no identical published asset verified" });
  }
  return { keep, retire, preserved, published };
}

async function matches(path, expected) {
  return (
    Boolean((await plainPath(path))?.isFile()) &&
    (await digest(path)) === expected
  );
}

export async function verifyPair(directory, keep, published) {
  for (const name of keep)
    if (!(await matches(join(directory, name), published.get(name))))
      throw new Error(
        `Published digest does not match ${join(directory, name)}`,
      );
  const [hash, file, extra] = (await readFile(join(directory, keep[1]), "utf8"))
    .trim()
    .split(/\s+/);
  if (extra || file !== keep[0] || "sha256:" + hash !== published.get(keep[0]))
    throw new Error(
      "The published checksum does not identify its matching VSIX.",
    );
}

export async function retireVerifiedPreview(directory, keep, published) {
  if (!(await plainPath(directory))?.isDirectory()) return [];
  const present = [];
  for (const name of keep) {
    const path = join(directory, name);
    if (!(await plainPath(path))) continue;
    if (!(await matches(path, published.get(name)))) return [];
    present.push(name);
  }
  for (const name of present) await unlink(join(directory, name));
  return present;
}

export async function retainLatestRelease({ apply = false, verified } = {}) {
  const root = await realpath(".");
  const directory = join(root, "artifacts");
  const local = join(root, ".contextory-local");
  await plainPath(directory);
  if (await plainPath(join(directory, ".git")))
    throw new Error("The artifacts directory contains a Git checkout.");
  const latest = api(`repos/${repo}/releases/latest`);
  if (latest.draft || latest.prerelease || !stableTag.test(latest.tag_name))
    throw new Error("GitHub did not return a published stable SemVer release.");
  const releases = api(
    "--paginate",
    "--slurp",
    `repos/${repo}/releases?per_page=100`,
  ).flat();
  const tracked = () =>
    new Set(
      execFileSync("git", ["ls-files", "-z", "--", "artifacts"], {
        cwd: root,
        encoding: "utf8",
        windowsHide: true,
      })
        .split("\0")
        .map((path) => basename(path)),
    );
  const { keep, retire, preserved, published } = await planRetention(
    directory,
    latest,
    releases,
    tracked(),
    verified,
  );
  const result = { release: latest.html_url, keep, retire, preserved };
  if (!apply) return { ...result, applied: false };
  await outputDirectory(local);
  const removed = [];
  await withOutputLock(join(local, "release-retain.lock"), async () => {
    await outputDirectory(directory);
    for (const name of keep) {
      const path = join(directory, name);
      if (
        (await plainPath(path)) &&
        !(await matches(path, published.get(name)))
      )
        throw new Error(
          `The existing stable asset differs from GitHub. Preserve it for review: ${path}`,
        );
    }
    if (
      !(await plainPath(join(directory, keep[0]))) ||
      !(await plainPath(join(directory, keep[1])))
    ) {
      const stage = await mkdtemp(join(local, "release-download-"));
      try {
        gh([
          "release",
          "download",
          latest.tag_name,
          "--repo",
          repo,
          "--dir",
          stage,
          "--pattern",
          keep[0],
          "--pattern",
          keep[1],
        ]);
        await verifyPair(stage, keep, published);
        for (const name of keep) {
          if (!(await plainPath(join(directory, name))))
            await copyFile(
              join(stage, name),
              join(directory, name),
              constants.COPYFILE_EXCL,
            );
        }
      } finally {
        if ((await plainPath(stage))?.isDirectory())
          await rm(stage, { recursive: true, force: true });
      }
    }
    await verifyPair(directory, keep, published);
    const currentTracked = tracked();
    for (const { name, digest: expected } of retire) {
      const path = join(directory, name);
      if (!currentTracked.has(name) && (await matches(path, expected))) {
        await unlink(path);
        removed.push(name);
      }
    }
  });
  const previewRemoved = verified
    ? await withOutputLock(join(local, "package.lock"), () =>
        retireVerifiedPreview(join(local, "package"), keep, published),
      )
    : [];
  return { ...result, applied: true, removed, previewRemoved };
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [arg, ...extra] = process.argv.slice(2);
  if (extra.length || (arg && arg !== "--apply"))
    throw new Error("Usage: npm run release:retain [-- --apply]");
  console.log(
    JSON.stringify(
      await retainLatestRelease({ apply: arg === "--apply" }),
      null,
      2,
    ),
  );
}
