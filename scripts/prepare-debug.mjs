import { download } from "@vscode/test-electron";
import { mkdir, lstat, realpath, symlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
// Pin the portable runtime so F5 and native smoke tests use the same tested build.
const version = "1.145.3";
const local = join(root, ".contextory-local");
await mkdir(local, { recursive: true });
const executable = await download({
  version,
  cachePath: join(local, "vscode-cache"),
  extensionDevelopmentPath: root,
});
const runtimeRoot =
  process.platform === "darwin"
    ? resolve(dirname(executable), "../../..")
    : dirname(executable);
// Keep historical or dangling links intact; the pinned runtime has its own alias.
const link = join(local, `debug-runtime-${version}`);
try {
  const info = await lstat(link);
  const actual = await realpath(link);
  if (
    !info.isSymbolicLink() ||
    actual.toLowerCase() !== (await realpath(runtimeRoot)).toLowerCase()
  ) {
    throw new Error(
      "The existing pinned debug-runtime alias points elsewhere. Keep it intact and inspect the conflicting alias before launch.",
    );
  }
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
  await symlink(
    runtimeRoot,
    link,
    process.platform === "win32" ? "junction" : "dir",
  );
}
await Promise.all(
  [
    "debug-user",
    "debug-extensions",
    "host-smoke-user",
    "host-smoke-extensions",
  ].map((name) => mkdir(join(local, name), { recursive: true })),
);
console.log(`Contextory debug runtime ready: VS Code ${version}`);
console.log(executable);
