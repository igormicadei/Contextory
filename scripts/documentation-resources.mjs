import { readFile, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { outputDirectory, plainPath } from "./build-paths.mjs";

// Verify every vendored byte before shipping it. The self-documentation renderer
// in scripts/documentation/vendor remains independently pinned at schema 1.
const source = "resources/documentation";
const manifest = JSON.parse(
  await readFile(join(source, "PROVENANCE.json"), "utf8"),
);
const sources = {
  ...manifest.files,
  "PROVENANCE.json": null,
  "bridge.py": null,
};
export const documentationOutputs = Object.keys(sources).map((path) =>
  join("documentation", path),
);

export async function copyDocumentation(dist) {
  const destination = await outputDirectory(join(dist, "documentation"));
  for (const [path, expected] of Object.entries(sources)) {
    const input =
      path === "bridge.py" ? "src/documentation/bridge.py" : join(source, path);
    const payload = await readFile(input);
    if (
      expected &&
      createHash("sha256").update(payload).digest("hex") !== expected
    )
      throw new Error("Bundled documentation resource changed: " + path);
    const target = join(destination, path);
    await outputDirectory(dirname(target));
    await plainPath(target);
    await copyFile(input, target);
  }
}
