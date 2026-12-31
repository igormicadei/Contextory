import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
for (const script of ["build.mjs", "prepare-debug.mjs"]) {
  const result = spawnSync(process.execPath, [join(root, "scripts", script)], {
    cwd: root,
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status) process.exit(result.status);
}
const runtime = join(
  root,
  ".contextory-local",
  "debug-runtime-1.145.3",
  process.platform === "win32"
    ? "Code.exe"
    : process.platform === "darwin"
      ? "Visual Studio Code.app/Contents/MacOS/Electron"
      : "code",
);
if (!existsSync(runtime))
  throw Error(
    "The isolated editor runtime is unavailable. Run npm run prepare:debug.",
  );
const args = [
  "--new-window",
  `--extensionDevelopmentPath=${root}`,
  `--user-data-dir=${join(root, ".contextory-local", "debug-user")}`,
  `--extensions-dir=${join(root, ".contextory-local", "debug-extensions")}`,
  "--disable-extensions",
  "--disable-updates",
  "--skip-welcome",
  "--skip-release-notes",
  ...(process.argv.includes("--debug") ? ["--inspect-extensions=9333"] : []),
  root,
];
if (process.argv.includes("--dry-run")) {
  console.log(JSON.stringify({ executable: runtime, args }, null, 2));
  process.exit(0);
}
if (process.argv.includes("--debug"))
  console.log(
    "Attach a Node debugger to localhost:9333 (extension host). Source maps are under dist/.",
  );
const child = spawn(runtime, args, {
  cwd: root,
  stdio: "inherit",
  windowsHide: true,
});
child.on("error", (e) => {
  console.error(e.message);
  process.exitCode = 1;
});
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
