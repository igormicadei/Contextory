import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { hostname } from "node:os";
import lockfile from "proper-lockfile";
import { writeAtomic } from "./catalog";

type Owner = {
  id: string;
  pid: number;
  active: boolean;
  host?: string;
  finishedAt?: number;
};
export type ProjectWorker = {
  signal: AbortSignal;
  assertCurrent(): Promise<void>;
};

async function ownerAt(file: string): Promise<Owner | undefined> {
  try {
    const value = JSON.parse(await readFile(file, "utf8")) as Owner;
    if (
      typeof value.id !== "string" ||
      !Number.isSafeInteger(value.pid) ||
      value.pid <= 0 ||
      typeof value.active !== "boolean" ||
      (value.host !== undefined && typeof value.host !== "string")
    )
      throw new Error("Invalid project worker ownership record.");
    return value;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
}

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

/** Share complete background jobs across extension hosts using the collection. */
export class ProjectWorkers {
  constructor(
    private readonly directory: string,
    private readonly staleMs = 30_000,
  ) {}

  async run<T>(
    root: string,
    work: (worker: ProjectWorker) => Promise<T>,
    parent?: AbortSignal,
    minimumIntervalMs = 0,
  ): Promise<{ acquired: false } | { acquired: true; result: T }> {
    parent?.throwIfAborted();
    if (!path.isAbsolute(root))
      throw new Error("Project workers require an absolute project root.");
    let canonical: string;
    try {
      canonical = await realpath(root);
    } catch (error) {
      if (
        !["ENOENT", "ENOTDIR"].includes(
          (error as NodeJS.ErrnoException).code ?? "",
        )
      )
        throw error;
      canonical = path.resolve(root);
    }
    if (process.platform === "win32") canonical = canonical.toLowerCase();
    const parentDirectory = path.join(this.directory, "project-workers");
    await mkdir(parentDirectory, { recursive: true });
    const file = path.join(
      parentDirectory,
      createHash("sha256").update(canonical).digest("hex") + ".json",
    );
    const controller = new AbortController();
    const signal = parent
      ? AbortSignal.any([parent, controller.signal])
      : controller.signal;
    let compromised = false;
    let release: () => Promise<void>;
    try {
      release = await lockfile.lock(file, {
        realpath: false,
        retries: 0,
        stale: this.staleMs,
        update: Math.max(1000, Math.floor(this.staleMs / 3)),
        onCompromised(error) {
          compromised = true;
          controller.abort(error);
        },
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ELOCKED")
        return { acquired: false };
      throw error;
    }
    const owner: Owner = {
      id: randomUUID(),
      pid: process.pid,
      active: true,
      host: hostname(),
    };
    let registered = false;
    try {
      const previous = await ownerAt(file);
      // An expired heartbeat alone never permits overlapping a still-live job.
      // PID reuse or an unverifiable process conservatively keeps that job owned.
      if (
        previous?.active &&
        (previous.host !== owner.host || alive(previous.pid))
      )
        return { acquired: false };
      if (
        !previous?.active &&
        previous?.finishedAt !== undefined &&
        Date.now() - previous.finishedAt < minimumIntervalMs
      )
        return { acquired: false };
      signal.throwIfAborted();
      await writeAtomic(file, owner);
      registered = true;
      const assertCurrent = async () => {
        signal.throwIfAborted();
        if ((await ownerAt(file))?.id !== owner.id)
          throw new Error(
            "Project worker ownership changed; its result was not saved.",
          );
      };
      const result = await work({ signal, assertCurrent });
      await assertCurrent();
      return { acquired: true, result };
    } finally {
      try {
        if (registered && (await ownerAt(file))?.id === owner.id)
          await writeAtomic(file, {
            ...owner,
            active: false,
            finishedAt: Date.now(),
          });
      } finally {
        if (!compromised) await release();
      }
    }
  }
}
