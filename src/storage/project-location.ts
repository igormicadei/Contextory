import { createHash, randomBytes } from "node:crypto";
import {
  lstat,
  mkdir,
  readFile,
  realpath,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { ContextoryError } from "../contracts/model";
import { tx } from "../i18n";
import { writeAtomic } from "./atomic";

const identitySchema = z.object({
  storageKey: z.string().regex(/^[a-f0-9]{24}$/),
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
const folderSchema = z.object({
  schema: z.literal(1),
  profiles: z.record(z.string().regex(/^[a-f0-9]{24}$/), identitySchema),
});
const locationSchema = identitySchema.extend({
  schema: z.literal(1),
  root: z.string().refine(isAbsolute),
  directoryId: z.string(),
});
type Identity = z.infer<typeof identitySchema>;
type Location = z.infer<typeof locationSchema>;
const locationFile = "project-location.json";
const identityFile = "identity.json";

function pathKey(path: string) {
  const normalized = resolve(path);
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}
export const sameProjectPath = (a: string, b: string) =>
  pathKey(a) === pathKey(b);
export const legacyProjectStorageKey = (root: string) =>
  createHash("sha256").update(pathKey(root)).digest("hex").slice(0, 24);

async function entry(path: string) {
  return lstat(path).catch((error) => {
    if (!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
    return undefined;
  });
}
function identityError() {
  return new ContextoryError(
    "PROJECT_STORAGE_UNAVAILABLE",
    tx(
      "Contextory could not verify this folder's project identity in this VS Code profile.",
    ),
  );
}
async function directory(path: string, create = false) {
  if (create)
    await mkdir(path).catch((error) => {
      if (error.code !== "EEXIST") throw error;
    });
  const info = await entry(path);
  if (info && !info.isDirectory()) throw identityError();
  return Boolean(info);
}
async function identityDirectory(root: string, create = false) {
  const local = join(root, ".contextory-local");
  const path = join(local, "editor-project");
  return (await directory(local, create)) && (await directory(path, create))
    ? path
    : undefined;
}
async function record<T>(path: string, schema: z.ZodType<T>) {
  const info = await entry(path);
  if (!info) return undefined;
  if (!info.isFile() || info.size > 16384) throw identityError();
  const text = await readFile(path, "utf8");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw identityError();
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw identityError();
  return parsed.data;
}
async function marker(root: string, profile: string) {
  const path = await identityDirectory(root);
  const folder = path
    ? await record(join(path, identityFile), folderSchema)
    : undefined;
  return folder?.profiles[profile];
}
function matches(a: Identity | undefined, b: Identity | undefined) {
  return !!a && !!b && a.storageKey === b.storageKey && a.token === b.token;
}
async function otherFolderOwns(
  root: string,
  profile: string,
  location: Location,
) {
  const previous = await realpath(location.root).catch((error) => {
    if (!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
    return undefined;
  });
  return (
    previous &&
    !sameProjectPath(previous, root) &&
    matches(location, await marker(previous, profile))
  );
}
async function directoryId(root: string) {
  const info = await stat(root, { bigint: true });
  return info.ino ? `${info.dev}:${info.ino}` : "";
}

// Serialize first-run adoption and copy detection across editor windows.
async function initialize<T>(path: string, work: () => Promise<T>) {
  const lock = join(path, "initializing.lock");
  for (let attempt = 0; ; attempt++) {
    try {
      await writeFile(lock, String(process.pid), { flag: "wx", mode: 0o600 });
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const info = await entry(lock);
      if (info && !info.isFile()) throw identityError();
      if (info && Date.now() - info.mtimeMs > 3000) {
        const pid = Number(await readFile(lock, "utf8").catch(() => ""));
        let stale = !Number.isSafeInteger(pid) || pid <= 0;
        if (!stale) {
          try {
            process.kill(pid, 0);
          } catch (probe) {
            stale = (probe as NodeJS.ErrnoException).code === "ESRCH";
          }
        }
        if (stale) await unlink(lock).catch(() => {});
      }
      if (attempt === 50) throw identityError();
      await delay(100);
    }
  }
  try {
    return await work();
  } finally {
    await unlink(lock).catch(() => {});
  }
}

export async function resolveEditorProjectStorage(
  root: string,
  projects: string,
) {
  await mkdir(projects, { recursive: true });
  const profile = legacyProjectStorageKey(projects);
  const identityPath = (await identityDirectory(root, true))!;
  return initialize(identityPath, async () => {
    const file = join(identityPath, identityFile);
    const folder = (await record(file, folderSchema)) ?? {
      schema: 1,
      profiles: {},
    };
    const identity = folder.profiles[profile];
    if (identity) {
      const storage = join(projects, identity.storageKey);
      if (!(await directory(storage))) throw identityError();
      const location = await record(
        join(storage, locationFile),
        locationSchema,
      );
      if (!location || !matches(identity, location)) throw identityError();
      if (!(await otherFolderOwns(root, profile, location))) return storage;
      // The original still owns this identity. The copied folder gets a separate ledger.
    }
    const currentId = await directoryId(root);
    const legacyKey = legacyProjectStorageKey(root);
    const legacy = join(projects, legacyKey);
    const location = (await directory(legacy))
      ? await record(join(legacy, locationFile), locationSchema)
      : undefined;
    const adopt =
      !location ||
      (currentId &&
        location.directoryId === currentId &&
        sameProjectPath(location.root, root));
    const storageKey = adopt ? legacyKey : randomBytes(12).toString("hex");
    const storage = join(projects, storageKey);
    await directory(storage, true);
    const next: Identity = {
      storageKey,
      token:
        adopt && location ? location.token : randomBytes(32).toString("hex"),
    };
    // Keep the local association private even in repos that don't ignore Contextory data.
    const ignore = join(identityPath, ".gitignore");
    if (!(await entry(ignore))) await writeAtomic(ignore, "*\n");
    await writeAtomic(
      join(storage, locationFile),
      JSON.stringify({ schema: 1, ...next, root, directoryId: currentId }),
    );
    folder.profiles[profile] = next;
    await writeAtomic(file, JSON.stringify(folder));
    return storage;
  });
}

// The service calls this with its storage lock held before opening the ledger.
export async function verifyEditorProjectLocation(
  root: string,
  storage: string,
) {
  const path = join(storage, locationFile);
  const location = await record(path, locationSchema);
  const profile = legacyProjectStorageKey(dirname(storage));
  const identity = await marker(root, profile);
  if (
    !location ||
    basename(storage) !== location.storageKey ||
    !matches(identity, location)
  )
    throw identityError();
  if (await otherFolderOwns(root, profile, location)) throw identityError();
  return {
    previousRoot: location.root === root ? undefined : location.root,
    async retain() {
      const currentId = await directoryId(root);
      if (location.root !== root || location.directoryId !== currentId)
        await writeAtomic(
          path,
          JSON.stringify({
            ...location,
            root,
            directoryId: currentId,
          } satisfies Location),
        );
    },
  };
}

export async function editorProjectOwnsStorage(root: string, storage: string) {
  const location = await record(join(storage, locationFile), locationSchema);
  return (
    !!location &&
    sameProjectPath(location.root, root) &&
    matches(
      location,
      await marker(root, legacyProjectStorageKey(dirname(storage))),
    )
  );
}
