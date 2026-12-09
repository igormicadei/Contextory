import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import {
  localReleaseFiles,
  openableReleaseFile,
} from "../../src/releases/files";
import { fixture } from "../helpers";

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
