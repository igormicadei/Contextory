import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import {
  localReleaseFiles,
  openableReleaseFile,
} from "../../src/releases/files";
import { fixture } from "../helpers";
import {
  githubRepository,
  saveGitHubReleaseAsset,
} from "../../src/releases/github-download";

test("release files match their own versions and open only from the active project", async (t) => {
  const { root, storage: other } = await fixture(t);
  const packageFile = "artifacts/contextory-0.14.0.vsix";
  const executable = "dist/v0.13.0/app.exe";
  for (const folder of ["artifacts", "dist/v0.13.0"])
    await mkdir(join(root, folder), { recursive: true });
  for (const path of [
    packageFile,
    executable,
    "artifacts/contextory-0.14.01.vsix",
    "artifacts/contextory-0.14.0.png",
    "artifacts/contextory-0.14.0.vsix.txt",
  ])
    await writeFile(join(root, path), "fixture");
  const versions = ["0.13.0", "0.14.0"];
  assert.deepEqual(await localReleaseFiles(root, versions), [
    { version: "0.14.0", path: packageFile },
    { version: "0.13.0", path: executable },
  ]);
  assert.equal(
    await openableReleaseFile(root, packageFile, versions),
    join(root, packageFile),
  );
  assert.equal(
    await openableReleaseFile(other, packageFile, versions),
    undefined,
  );
  assert.equal(
    await openableReleaseFile(root, `../${packageFile}`, versions),
    undefined,
  );
});

test("previous GitHub packages are verified before copying them to the chosen destination", async (t) => {
  const { root, directory } = await fixture(t);
  assert.equal(
    githubRepository("git@github.com:owner/project.git"),
    "owner/project",
  );
  assert.equal(
    githubRepository("https://github.com/owner/project"),
    "owner/project",
  );
  assert.equal(
    githubRepository("https://other.example/owner/project"),
    undefined,
  );
  const data = "release fixture";
  const digest = createHash("sha256").update(data).digest("hex");
  const name = "app-1.0.0.exe";
  const release = {
    repo: "owner/project",
    tag: "v1.0.0",
    assets: [{ name, size: data.length, digest: "sha256:" + digest }],
  };
  const destination = join(directory, name);
  const download = (bytes: string) => async (args: string[]) => {
    assert.deepEqual(args.slice(0, 7), [
      "release",
      "download",
      release.tag,
      "--repo",
      release.repo,
      "--pattern",
      name,
    ]);
    await writeFile(args.at(-1)!, bytes);
    return "";
  };
  await assert.rejects(
    saveGitHubReleaseAsset(
      release,
      name,
      destination,
      download("fixture release"),
    ),
    /SHA-256/,
  );
  await assert.rejects(readFile(destination), { code: "ENOENT" });
  await saveGitHubReleaseAsset(release, name, destination, download(data));
  assert.equal(await readFile(destination, "utf8"), data);
  await assert.rejects(readFile(join(root, name)), { code: "ENOENT" });

  const checksum = `${digest} *${name}\n`;
  const olderRelease = {
    ...release,
    assets: [
      { name, size: data.length },
      { name: `${name}.sha256`, size: checksum.length },
    ],
  };
  const olderDestination = join(directory, "another-copy.exe");
  await saveGitHubReleaseAsset(
    olderRelease,
    name,
    olderDestination,
    async (args) => {
      await writeFile(
        args.at(-1)!,
        args.includes(`${name}.sha256`) ? checksum : data,
      );
      return "";
    },
  );
  assert.equal(await readFile(olderDestination, "utf8"), data);
});
