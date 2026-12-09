import {
  readFile,
  realpath,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  auditProjects,
  checkBuildSpace,
  diskUsage,
  GiB,
} from "../src/storage/disk-usage.mts";
import { outputDirectory, plainPath } from "./build-paths.mjs";

const options = process.argv.slice(2);
const projects =
  options[0] === "--projects" &&
  Boolean(options[1]) &&
  (options.length === 2 || (options.length === 3 && options[2] === "--full"));
if (
  !projects &&
  (options.length > 1 ||
    options.some((arg) => !["--preflight", "--record"].includes(arg)))
)
  throw new Error(
    "Usage: npm run storage:audit [-- --record | --projects <directory> [--full]]",
  );
const root = await realpath(".");
if (projects) {
  console.log(
    JSON.stringify(
      await auditProjects(options[1], options[2] === "--full"),
      null,
      2,
    ),
  );
} else if (options.includes("--preflight")) {
  await checkBuildSpace(root);
} else {
  const current = await diskUsage(root);
  const local = join(root, ".contextory-local");
  const baseline = join(local, "storage-baseline.json");
  const previous = (await plainPath(baseline))
    ? JSON.parse(await readFile(baseline, "utf8"))
    : undefined;
  const old = new Map(
    previous?.root === root
      ? previous.locations
          .filter((item) => !item.partial && !item.skipped)
          .map((item) => [item.path, item.bytes])
      : [],
  );
  const changes = current.locations
    .filter((item) => !item.partial && !item.skipped && old.has(item.path))
    .map((item) => ({
      path: item.path,
      deltaBytes: item.bytes - old.get(item.path),
    }))
    .sort((a, b) => b.deltaBytes - a.deltaBytes);
  const growthBytes = changes.reduce(
    (total, item) => total + item.deltaBytes,
    0,
  );
  if (options.includes("--record")) {
    await outputDirectory(local);
    const stage = join(local, `storage-baseline-${randomUUID()}.tmp`);
    await writeFile(stage, JSON.stringify(current) + "\n", { flag: "wx" });
    try {
      await rename(stage, baseline);
    } finally {
      await unlink(stage).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    }
  }
  console.log(
    JSON.stringify(
      {
        ...current,
        comparedTo: previous?.root === root ? previous.measuredAt : null,
        changes,
        growthBytes,
        growthAlert: growthBytes >= 10 * GiB,
        agentAction:
          growthBytes >= 10 * GiB
            ? "Review the growing locations and propose a cleanup that keeps unique or referenced evidence. Repeat the audit after authorized cleanup."
            : current.agentAction,
      },
      null,
      2,
    ),
  );
}
