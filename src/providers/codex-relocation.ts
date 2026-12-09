import { lstat } from "node:fs/promises";
import { isAbsolute, relative, sep } from "node:path";
import { sameProjectPath } from "../storage/project-location";
import { codexWire, initializeCodex } from "./interaction/codex";

type Call = <T>(method: string, params: object) => Promise<T>;

export async function withCodex<T>(
  executable: string,
  cwd: string,
  run: (call: Call) => Promise<T>,
  env = process.env,
) {
  const rpc = codexWire({ executable, cwd, env });
  try {
    await initializeCodex(rpc);
    return await run(rpc.call);
  } finally {
    await rpc.wire.close();
  }
}

export async function oldCodexPath(path: string) {
  if (!isAbsolute(path)) return false;
  try {
    await lstat(path);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
}

type Projects = Record<string, { trust_level?: "trusted" | "untrusted" }>;
interface CodexConfig {
  config: { projects?: Projects };
  layers: {
    name: { type: string };
    version: string;
    config: { projects?: Projects };
  }[];
}

export async function carryCodexTrust(
  call: Call,
  previous: string,
  root: string,
) {
  if (sameProjectPath(previous, root) || !(await oldCodexPath(previous)))
    return false;
  const response = await call<CodexConfig>("config/read", {
    cwd: root,
    includeLayers: true,
  });
  const user = response.layers?.find((layer) => layer.name.type === "user");
  if (
    !user ||
    !Object.entries(user.config.projects ?? {}).some(
      ([path, entry]) =>
        isAbsolute(path) &&
        sameProjectPath(path, previous) &&
        entry.trust_level === "trusted",
    )
  )
    return false;
  const projects = { ...user.config.projects, ...response.config.projects };
  if (
    Object.entries(projects).some(
      ([path, entry]) =>
        isAbsolute(path) &&
        sameProjectPath(path, previous) &&
        entry.trust_level === "untrusted",
    )
  )
    return false;
  if (
    Object.entries(projects).some(([path, entry]) => {
      if (!isAbsolute(path) || !entry.trust_level) return false;
      const child = relative(path, root);
      return (
        child === "" ||
        (entry.trust_level === "untrusted" &&
          !isAbsolute(child) &&
          child !== ".." &&
          !child.startsWith(`..${sep}`))
      );
    })
  )
    return false;
  await call("config/value/write", {
    keyPath: "projects",
    value: { [root]: { trust_level: "trusted" } },
    mergeStrategy: "upsert",
    expectedVersion: user.version,
  });
  return true;
}

interface CodexThread {
  id: string;
  cwd: string;
  name?: string | null;
  preview?: string;
  status?: { type: string };
}

export async function movedCodexThreads(call: Call, previous: string[]) {
  const missing = (
    await Promise.all(
      previous.map(async (path) =>
        (await oldCodexPath(path)) ? path : undefined,
      ),
    )
  ).filter((path): path is string => !!path);
  if (!missing.length) return [];
  const threads = new Map<string, CodexThread>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await call<{
      data: CodexThread[];
      nextCursor?: string | null;
    }>("thread/list", {
      cwd: missing,
      limit: 100,
      cursor,
    });
    for (const thread of page.data) {
      if (
        typeof thread.id === "string" &&
        typeof thread.cwd === "string" &&
        missing.some((path) => sameProjectPath(path, thread.cwd))
      )
        threads.set(thread.id, thread);
    }
    cursor = page.nextCursor ?? undefined;
    if (!cursor || cursors.has(cursor)) break;
    cursors.add(cursor);
  } while (cursor);
  return [...threads.values()];
}

export async function resumeMovedCodexThread(
  call: Call,
  selected: CodexThread,
  root: string,
) {
  const { thread } = await call<{ thread: CodexThread }>("thread/read", {
    threadId: selected.id,
  });
  if (
    thread.id !== selected.id ||
    !sameProjectPath(thread.cwd, selected.cwd) ||
    !(await oldCodexPath(thread.cwd)) ||
    thread.status?.type === "active"
  )
    throw new Error(
      "The saved Codex chat is no longer at the previous workspace path or is active.",
    );
  const result = await call<{ thread: CodexThread; cwd: string }>(
    "thread/resume",
    {
      threadId: thread.id,
      cwd: root,
      excludeTurns: true,
    },
  );
  if (result.thread.id !== thread.id || !sameProjectPath(result.cwd, root))
    throw new Error(
      "Codex did not resume the same chat at the new workspace path.",
    );
  return result.thread.id;
}
