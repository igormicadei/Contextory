import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { buildDist } from "./build.mjs";
import { outputDirectory, plainPath, withOutputLock } from "./build-paths.mjs";
import { checkBuildSpace } from "../src/storage/disk-usage.mts";

const root = await realpath(".");
const { version } = JSON.parse(await readFile("package.json", "utf8"));
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version))
  throw new Error("Stable package version required");
const stem = `contextory-workspace-${version}`;
const name = stem + ".vsix";
const local = await outputDirectory(join(root, ".contextory-local"));
const scratch = await outputDirectory(join(local, "package-stage"));
const output = join(local, "package");
const vsce = join(root, "node_modules/@vscode/vsce/vsce");

await withOutputLock(join(local, "package.lock"), async () => {
  await checkBuildSpace(scratch);
  const stage = await mkdtemp(join(scratch, "vsix-"));
  let leaveStage = false;
  try {
    const project = join(stage, "project");
    const payload = join(stage, "payload");
    const previous = join(stage, "previous");
    await mkdir(project);
    await mkdir(payload);
    const listing = execFileSync(
      process.execPath,
      [vsce, "ls", "--no-dependencies"],
      {
        encoding: "utf8",
        windowsHide: true,
      },
    )
      .trim()
      .split(/\r?\n/);
    for (const file of [".vscodeignore", ...listing]) {
      const path = file.replaceAll("\\", "/");
      if (path.startsWith("dist/")) continue;
      if (
        path
          .split("/")
          .some(
            (part) =>
              !part || part === "." || part === ".." || part.includes(":"),
          )
      )
        throw new Error(`Unexpected VSIX input: ${file}`);
      const source = join(root, path);
      if (!(await plainPath(source))?.isFile())
        throw new Error(`VSIX input must be a regular file: ${file}`);
      const destination = join(project, path);
      await mkdir(dirname(destination), { recursive: true });
      await copyFile(source, destination);
    }
    await buildDist(join(project, "dist"), { sourcemap: false });
    execFileSync(
      process.execPath,
      [
        vsce,
        "package",
        "--no-dependencies",
        "--skip-license",
        "-o",
        join(payload, name),
      ],
      { cwd: project, stdio: "inherit", windowsHide: true },
    );
    const checksum = createHash("sha256")
      .update(await readFile(join(payload, name)))
      .digest("hex");
    await writeFile(join(payload, stem + ".sha256"), `${checksum}  ${name}\n`);

    const existing = await plainPath(output);
    if (existing) {
      if (!existing.isDirectory())
        throw new Error(`Expected a package directory: ${output}`);
      const files = await readdir(output, { withFileTypes: true });
      if (
        files.length > 2 ||
        files.some(
          (file) =>
            !file.isFile() ||
            !/^contextory-workspace-\d+\.\d+\.\d+\.(vsix|sha256)$/.test(
              file.name,
            ),
        )
      )
        throw new Error(
          `Review unexpected content in ${output} before replacing the preview.`,
        );
      await rename(output, previous);
    }
    try {
      await rename(payload, output);
    } catch (error) {
      if (existing) {
        try {
          await rename(previous, output);
        } catch {
          leaveStage = true;
          throw new Error(
            `Could not restore the previous package. It is available at ${previous}.`,
            { cause: error },
          );
        }
      }
      throw error;
    }
    console.log(`${checksum}  ${join(output, name)}`);
  } finally {
    if (!leaveStage && (await plainPath(stage))?.isDirectory())
      await rm(stage, { recursive: true, force: true, maxRetries: 3 });
  }
});
