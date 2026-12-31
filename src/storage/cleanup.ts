import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  lstat,
  readdir,
  readFile,
  realpath,
  rmdir,
  unlink,
} from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { z } from "zod";
import { ContextoryError, type Actor } from "../contracts/model";
import { Ledger, digest } from "./ledger";
import { diskSpace } from "./disk-usage.mjs";
import { Worktrees } from "../worktrees/manager";
import {
  holderProbe,
  type HolderProbe,
  type HolderInspection,
} from "./process-holders";
import { ReleaseGit } from "../releases/git";
import { withRepositoryGitLock } from "../git/lock";

const relativePath = z
  .string()
  .min(1)
  .max(1000)
  .refine(
    (s) =>
      !isAbsolute(s) &&
      s
        .split(/[\\/]/)
        .every((p) => p && p !== "." && p !== ".." && !/[:\x00-\x1f]/.test(p)),
  );
const configSchema = z.object({
  schemaVersion: z.literal(1),
  generated: z
    .array(
      z.object({
        path: relativePath,
        reason: z.string().min(1),
        recreate: z.string().min(1),
        kind: z.enum(["generated", "reinstallable"]).default("generated"),
      }),
    )
    .max(100),
});
type Declaration = z.infer<typeof configSchema>["generated"][number];
export interface CleanupNode {
  id: string;
  parentId?: string;
  path: string;
  bytes: number;
  files: number;
  category:
    | "generated"
    | "reinstallable"
    | "protected"
    | "unknown"
    | "worktree";
  eligible: boolean;
  reason: string;
  worktreeId?: string;
  head?: string;
  fingerprint?: string;
}
interface Item {
  path: string;
  kind: "file" | "directory";
  size: number;
  mtime: number;
  ctime: number;
  dev: number;
  ino: number;
  hash?: string;
}
interface Removal {
  root: string;
  path: string;
  entries: Item[];
  fingerprint: string;
  worktreeId?: string;
  head?: string;
}
interface Plan {
  id: string;
  revision: number;
  projectId: string;
  root: string;
  worktreeId?: string;
  createdAt: string;
  expiresAt: number;
  nodes: CleanupNode[];
  removals: Record<string, Removal>;
  inventory: string;
  sourceHead: string;
  volume: Awaited<ReturnType<typeof diskSpace>>;
  results: {
    id: string;
    path: string;
    state: string;
    error?: string;
    bytes: number;
  }[];
  actor?: string;
  selected?: string[];
  operationId?: string;
  running?: boolean;
  inputFingerprint?: string;
  auditFailure?: string;
  audit?: {
    at: string;
    removedLogicalBytes: number;
    availableBytesChange: number;
    remaining: {
      path: string;
      exists: boolean;
      bytes?: number;
      reason?: string;
    }[];
    worktrees: Awaited<ReturnType<Worktrees["inspect"]>>;
  };
}
function fail(code: string, message: string): never {
  throw new ContextoryError(code, message);
}
const contains = (parent: string, child: string) => {
  const p = relative(parent, child);
  return !p || (p !== ".." && !p.startsWith(".." + sep) && !isAbsolute(p));
};
const protectedName =
  /(?:^|\/)(?:\.git|\.contextory-local|\.agents|\.codex|\.claude|\.bob|\.contextory|\.lattix|\.pinned|\.contextory-retain)(?:\/|$)|(?:^|\/)artifacts\/releases(?:\/|$)/i;

/** Read-only plans and explicit typed execution share one owner for UI and native callers. */
export class Cleanup {
  handleExecutable?: string;
  private executing = new Set<string>();
  constructor(
    private ledger: Ledger,
    private worktrees: Worktrees,
    private probeOverride?: HolderProbe,
  ) {}
  private probe(path: string) {
    return (this.probeOverride ?? holderProbe(this.handleExecutable))(path);
  }
  private save(plan: Plan) {
    this.ledger.db
      .prepare(
        "INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run("cleanup.plan:" + plan.id, JSON.stringify(plan));
    this.ledger.onChange();
  }
  private load(id: string): Plan {
    const raw = this.ledger.meta("cleanup.plan:" + id);
    if (!raw)
      fail("PLAN_MISSING", "Analyze cleanup again; this plan is unavailable.");
    return JSON.parse(raw);
  }
  private public(plan: Plan) {
    const { removals: _, inventory: __, ...visible } = plan;
    return JSON.parse(JSON.stringify(visible)) as typeof visible;
  }
  private async checked(root: string, path: string) {
    if (!relativePath.safeParse(path).success)
      fail(
        "INVALID_PATH",
        "Cleanup paths must stay inside the selected checkout.",
      );
    let cursor = root;
    for (const part of path.split(/[\\/]/)) {
      cursor = join(cursor, part);
      const info = await lstat(cursor);
      if (
        info.isSymbolicLink() ||
        !contains(root, await realpath(cursor)) ||
        relative(cursor, await realpath(cursor))
      )
        fail(
          "LINKED_PATH",
          "Linked or redirected cleanup paths are protected.",
        );
    }
    return cursor;
  }
  private async tracked(root: string) {
    return new ReleaseGit(root).run(["ls-files", "-z"]).then(
      (s) => s.split("\0").filter(Boolean),
      () => [],
    );
  }
  private async inventory(
    root: string,
    path: string,
    tracked: string[],
    protection: string[],
  ): Promise<{ entries: Item[]; reason?: string; bytes: number }> {
    const entries: Item[] = [];
    let bytes = 0;
    const deadline = Date.now() + 20000;
    const walk = async (name: string, depth: number) => {
      if (depth > 40 || entries.length >= 30000 || Date.now() > deadline)
        throw Error("Partial inventory: refine the selected folder.");
      if (
        protectedName.test(name) ||
        protection.some((p) => contains(resolve(root, p), resolve(root, name)))
      )
        throw Error(
          "Contains retained evidence, private state or protected data.",
        );
      if (tracked.some((p) => p === name || p.startsWith(name + "/")))
        throw Error("Contains tracked project files.");
      const full = await this.checked(root, name);
      const s = await lstat(full);
      if (!s.isDirectory() && !s.isFile())
        throw Error("Contains a special filesystem entry.");
      if (
        s.isDirectory() &&
        (await lstat(join(full, ".git")).catch(() => undefined))
      )
        throw Error("Contains a nested repository or linked checkout.");
      const item: Item = {
        path: name,
        kind: s.isDirectory() ? "directory" : "file",
        size: s.size,
        mtime: s.mtimeMs,
        ctime: s.ctimeMs,
        dev: s.dev,
        ino: s.ino,
      };
      if (s.isFile()) {
        const hash = createHash("sha256");
        for await (const chunk of createReadStream(full)) hash.update(chunk);
        const after = await lstat(full);
        if (
          after.size !== s.size ||
          after.mtimeMs !== s.mtimeMs ||
          after.ctimeMs !== s.ctimeMs ||
          after.ino !== s.ino
        )
          throw Error("Files changed during analysis.");
        item.hash = hash.digest("hex");
        bytes += s.size;
      }
      entries.push(item);
      if (s.isDirectory())
        for (const child of (await readdir(full)).sort())
          await walk(name + "/" + child, depth + 1);
    };
    try {
      await walk(path, 0);
      return { entries, bytes };
    } catch (e) {
      return { entries, bytes, reason: (e as Error).message };
    }
  }
  private protections() {
    const explicit = JSON.parse(
      this.ledger.meta("cleanup.pins") ?? "[]",
    ) as string[];
    const artifacts = this.ledger
      .all()
      .filter((e) => e.kind === "evidence")
      .flatMap((e) =>
        typeof e.data.artifactPath === "string" ? [e.data.artifactPath] : [],
      );
    return [...new Set([...explicit, ...artifacts])];
  }
  async plan(input: { worktreeId?: string; paths?: string[] }) {
    const scope = await this.worktrees.execution(undefined, input.worktreeId);
    const root = await realpath(scope.root);
    let declarations: Declaration[] = [];
    try {
      declarations = configSchema.parse(
        JSON.parse(
          await readFile(join(root, "contextory.storage.json"), "utf8"),
        ),
      ).generated;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    const requested = input.paths ?? [
      ...new Set([
        ...declarations.map((d) => d.path),
        ".artifacts/runs",
        "coverage",
        "test-results",
        "build",
        "dist",
        "node_modules",
      ]),
    ];
    if (requested.length > 100)
      fail("PATH_LIMIT", "Analyze at most 100 cleanup roots at a time.");
    const tracked = await this.tracked(root),
      pins = this.protections();
    const plan: Plan = {
      id: `clean-${randomUUID()}`,
      revision: 1,
      projectId: this.ledger.projectId,
      root,
      worktreeId: scope.worktreeId,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + 15 * 60000,
      nodes: [],
      removals: {},
      inventory: "",
      sourceHead: await new ReleaseGit(root).head().catch(() => ""),
      volume: await diskSpace(root),
      results: [],
    };
    const candidates = requested
      .map((p) => p.replaceAll("\\", "/"))
      .filter((p, i, a) => a.indexOf(p) === i)
      .sort();
    const roots = candidates.filter(
      (p) =>
        !candidates.some((other) => p !== other && p.startsWith(other + "/")),
    );
    const visit = async (path: string, parentId?: string) => {
      if (!relativePath.safeParse(path).success)
        fail(
          "INVALID_PATH",
          "Choose a contained workspace-relative output path.",
        );
      const full = resolve(root, path);
      const s = await lstat(full).catch((e) => {
        if (e.code === "ENOENT") return undefined;
        throw e;
      });
      if (!s) return;
      const id = "node-" + digest({ root, path }).slice(0, 24);
      const declaration = declarations
        .filter((d) => path === d.path || path.startsWith(d.path + "/"))
        .sort((a, b) => b.path.length - a.path.length)[0];
      const node: CleanupNode = {
        id,
        parentId,
        path,
        bytes: 0,
        files: 0,
        category: declaration?.kind ?? "unknown",
        eligible: false,
        reason: declaration
          ? declaration.reason
          : "No reviewed generated-output declaration. Preserve until classified.",
      };
      plan.nodes.push(node);
      if (
        protectedName.test(path) ||
        pins.some(
          (p) =>
            contains(full, resolve(root, p)) ||
            contains(resolve(root, p), full),
        )
      ) {
        node.category = "protected";
        node.reason = "Contains retained evidence or private state.";
        return;
      }
      if (s.isSymbolicLink()) {
        node.category = "protected";
        node.reason = "Symbolic links and junctions are not cleanup targets.";
        return;
      }
      // Inspect consumers before traversing any proposed generated target.
      let holders: HolderInspection = { verified: false, holders: [] };
      if (declaration) holders = await this.probe(full);
      if (declaration && !holders.verified) {
        node.reason = holders.reason ?? "Consumer inspection is incomplete.";
        return;
      }
      if (holders.holders.length) {
        node.reason =
          "In use: " +
          holders.holders.map((h) => `${h.description} (${h.pid})`).join(", ");
        return;
      }
      if (!declaration) {
        // The run hierarchy is shown only to find explicitly declared child roots.
        for (const d of declarations.filter(
          (d) =>
            d.path.startsWith(path + "/") &&
            !declarations.some(
              (other) =>
                other !== d &&
                d.path.startsWith(other.path + "/") &&
                other.path.startsWith(path + "/"),
            ),
        ))
          await visit(d.path, id);
        return;
      }
      const measured = await this.inventory(root, path, tracked, pins);
      node.bytes = measured.bytes;
      node.files = measured.entries.filter((i) => i.kind === "file").length;
      if (measured.reason) {
        node.reason = measured.reason;
        node.category = "protected";
        return;
      }
      const active = this.ledger.db
        .prepare("SELECT data FROM jobs WHERE state IN ('queued','running')")
        .all()
        .some((row) => {
          const d = JSON.parse(String(row.data));
          return (
            !scope.worktreeId ||
            !d.worktreeId ||
            d.worktreeId === scope.worktreeId
          );
        });
      if (active) {
        node.reason = "A project validation job is running.";
        return;
      }
      node.eligible = true;
      node.fingerprint = digest(measured.entries);
      plan.removals[id] = {
        root,
        path,
        entries: measured.entries,
        fingerprint: node.fingerprint,
      };
      // Show actual folders for review without exposing raw paths as execution input.
      for (const entry of measured.entries.filter(
        (i) => i.kind === "directory" && i.path !== path,
      )) {
        const subId = "node-" + digest({ root, path: entry.path }).slice(0, 24);
        const descendants = measured.entries.filter(
          (e) => e.path === entry.path || e.path.startsWith(entry.path + "/"),
        );
        const parent = entry.path.slice(0, entry.path.lastIndexOf("/"));
        plan.nodes.push({
          id: subId,
          parentId: "node-" + digest({ root, path: parent }).slice(0, 24),
          path: entry.path,
          bytes: descendants.reduce(
            (n, e) => n + (e.kind === "file" ? e.size : 0),
            0,
          ),
          files: descendants.filter((e) => e.kind === "file").length,
          category: node.category,
          eligible: true,
          reason: node.reason,
          fingerprint: digest(descendants),
        });
        plan.removals[subId] = {
          root,
          path: entry.path,
          entries: descendants,
          fingerprint: digest(descendants),
        };
      }
    };
    for (const path of roots) await visit(path);
    const worktrees = await this.worktrees.inspect();
    for (const wt of worktrees.worktrees.filter((w) => !w.primary)) {
      const id = "checkout-" + wt.id;
      plan.nodes.push({
        id,
        path: wt.root,
        bytes: 0,
        files: wt.files.length,
        category: "worktree",
        eligible: wt.canRetire,
        reason: wt.canRetire
          ? "Integrated, clean and inactive; Git retirement preserves a source branch."
          : wt.retirementBlockers.join(" "),
        worktreeId: wt.id,
        head: wt.head,
      });
      if (wt.canRetire)
        plan.removals[id] = {
          root: wt.root,
          path: "",
          entries: [],
          fingerprint: digest({ id: wt.id, head: wt.head }),
          worktreeId: wt.id,
          head: wt.head,
        };
    }
    plan.inventory = digest(plan.nodes);
    this.save(plan);
    return this.public(plan);
  }
  get(id: string) {
    return this.public(this.load(id));
  }
  async apply(
    input: {
      planId: string;
      expectedRevision: number;
      selected: string[];
      operationId: string;
      authorization: string;
    },
    actor: Actor,
  ) {
    const plan = this.load(input.planId);
    if (plan.operationId) {
      if (
        plan.operationId !== input.operationId ||
        plan.actor !== actor.id ||
        digest(plan.selected) !== digest(input.selected) ||
        (plan.inputFingerprint && plan.inputFingerprint !== digest(input))
      )
        fail(
          "OPERATION_CONFLICT",
          "This cleanup plan already belongs to a different operation or input.",
        );
      if (!plan.running) return this.public(plan);
      if (this.executing.has(plan.id))
        fail("CLEANUP_RUNNING", "This exact cleanup is already running.");
      plan.running = false;
      plan.revision++;
      plan.results.push({
        id: "interrupted",
        path: plan.root,
        state: "blocked",
        bytes: 0,
        error:
          "The previous process ended during cleanup. Reanalyze before removing remaining paths.",
      });
      this.save(plan);
      return this.public(plan);
    }
    if (plan.revision !== input.expectedRevision || plan.expiresAt < Date.now())
      fail("STALE_PLAN", "The cleanup plan expired or changed. Analyze again.");
    if (!input.authorization.trim())
      fail(
        "AUTHORIZATION_REQUIRED",
        "Describe the user's authorized cleaning scope.",
      );
    if (
      !input.selected.length ||
      new Set(input.selected).size !== input.selected.length
    )
      fail("INVALID_SELECTION", "Select distinct eligible candidate IDs.");
    for (const id of input.selected)
      if (!plan.removals[id] || !plan.nodes.find((n) => n.id === id)?.eligible)
        fail(
          "PROTECTED_TARGET",
          "The selection includes an unknown or protected target.",
        );
    const normalized = input.selected.filter(
      (id) =>
        !input.selected.some(
          (parent) =>
            parent !== id &&
            plan.removals[parent].root === plan.removals[id].root &&
            plan.removals[parent].path &&
            plan.removals[id].path.startsWith(plan.removals[parent].path + "/"),
        ),
    );
    if (
      (await realpath(plan.root)) !== plan.root ||
      (await new ReleaseGit(plan.root).head().catch(() => "")) !==
        plan.sourceHead
    )
      fail(
        "STALE_PLAN",
        "The checkout identity or HEAD changed after analysis.",
      );
    // Reconcile all linked checkouts again before any removal, not only selected ones.
    await this.worktrees.inspect();
    const tracked = await this.tracked(plan.root),
      pins = this.protections();
    for (const id of normalized) {
      const target = plan.removals[id];
      const inspection = await this.probe(
        target.worktreeId
          ? target.root
          : await this.checked(target.root, target.path),
      );
      if (!inspection.verified || inspection.holders.length)
        fail(
          "ACTIVE_CONSUMER",
          inspection.reason ?? "A selected target has active consumers.",
        );
      if (!target.worktreeId) {
        const current = await this.inventory(
          target.root,
          target.path,
          tracked,
          pins,
        );
        if (current.reason || digest(current.entries) !== target.fingerprint)
          fail(
            "STALE_PLAN",
            current.reason ?? "Selected content changed after analysis.",
          );
      }
    }
    plan.actor = actor.id;
    plan.operationId = input.operationId;
    plan.inputFingerprint = digest(input);
    plan.selected = input.selected;
    plan.running = true;
    plan.revision++;
    this.executing.add(plan.id);
    this.save(plan);
    this.ledger.audit("cleanup.started", plan.id, actor, {
      authorization: input.authorization,
      selected: normalized,
      inventory: plan.inventory,
    });
    try {
      for (const id of normalized) {
        const target = plan.removals[id];
        const node = plan.nodes.find((n) => n.id === id)!;
        let removedBytes = 0;
        try {
          const inspection = await this.probe(
            target.worktreeId
              ? target.root
              : await this.checked(target.root, target.path),
          );
          if (!inspection.verified || inspection.holders.length)
            fail(
              "ACTIVE_CONSUMER",
              inspection.reason ?? "Target acquired an active consumer.",
            );
          if (target.worktreeId)
            await this.worktrees.retirement(
              target.worktreeId,
              target.head!,
              actor,
              input.operationId + ":" + id,
            );
          else
            await withRepositoryGitLock(
              new ReleaseGit(target.root),
              async () => {
                const current = await this.inventory(
                  target.root,
                  target.path,
                  await this.tracked(target.root),
                  this.protections(),
                );
                if (
                  current.reason ||
                  digest(current.entries) !== target.fingerprint
                )
                  fail(
                    "STALE_PLAN",
                    current.reason ?? "Target changed before removal.",
                  );
                const git = new ReleaseGit(target.root),
                  index = resolve(
                    target.root,
                    await git.run(["rev-parse", "--git-path", "index"]),
                  );
                const indexIdentity = async () =>
                  lstat(index).then(
                    (s) =>
                      `${s.dev}:${s.ino}:${s.size}:${s.mtimeMs}:${s.ctimeMs}`,
                    () => "missing",
                  );
                const initialIndex = await indexIdentity();
                if ((await git.head()) !== plan.sourceHead)
                  fail("STALE_PLAN", "Repository HEAD changed before removal.");
                for (const entry of [...current.entries].sort(
                  (a, b) => b.path.length - a.path.length,
                )) {
                  const path = await this.checked(target.root, entry.path);
                  const now = await lstat(path);
                  if (
                    now.ino !== entry.ino ||
                    now.dev !== entry.dev ||
                    now.isDirectory() !== (entry.kind === "directory")
                  )
                    fail(
                      "STALE_PLAN",
                      "An entry changed identity during cleanup.",
                    );
                  if ((await indexIdentity()) !== initialIndex)
                    fail(
                      "STALE_PLAN",
                      "The Git index changed during cleanup; remaining content was preserved.",
                    );
                  if (entry.kind === "file") {
                    if (
                      now.size !== entry.size ||
                      now.mtimeMs !== entry.mtime ||
                      now.ctimeMs !== entry.ctime
                    )
                      fail("STALE_PLAN", "A file changed during cleanup.");
                    const hash = createHash("sha256");
                    for await (const chunk of createReadStream(path))
                      hash.update(chunk);
                    const after = await lstat(path);
                    if (
                      hash.digest("hex") !== entry.hash ||
                      after.ino !== entry.ino ||
                      after.dev !== entry.dev ||
                      after.size !== entry.size ||
                      after.mtimeMs !== entry.mtime ||
                      after.ctimeMs !== entry.ctime
                    )
                      fail(
                        "STALE_PLAN",
                        "File content changed immediately before removal.",
                      );
                    await unlink(path);
                    removedBytes += entry.size;
                  } else await rmdir(path);
                }
              },
            );
          plan.results.push({
            id,
            path: node.path,
            state: "removed",
            bytes: removedBytes,
          });
        } catch (e) {
          plan.results.push({
            id,
            path: node.path,
            state: removedBytes ? "partial" : "blocked",
            error: (e as Error).message,
            bytes: removedBytes,
          });
        }
        this.save(plan);
      }
    } finally {
      plan.running = false;
      plan.revision++;
      try {
        const before = plan.volume.availableBytes;
        plan.volume = await diskSpace(plan.root);
        const remaining = [];
        for (const id of normalized) {
          const target = plan.removals[id],
            path = target.worktreeId
              ? target.root
              : resolve(target.root, target.path);
          const info = await lstat(path).catch(() => undefined);
          if (!info) {
            remaining.push({ path, exists: false });
            continue;
          }
          if (target.worktreeId) {
            remaining.push({ path, exists: true });
            continue;
          }
          const holders = await this.probe(path);
          if (!holders.verified || holders.holders.length) {
            remaining.push({
              path,
              exists: true,
              reason:
                holders.reason ??
                "Active consumer; residual inventory preserved.",
            });
            continue;
          }
          const measured = await this.inventory(
            target.root,
            target.path,
            await this.tracked(target.root),
            this.protections(),
          );
          remaining.push({
            path,
            exists: true,
            bytes: measured.bytes,
            reason: measured.reason,
          });
        }
        plan.audit = {
          at: new Date().toISOString(),
          removedLogicalBytes: plan.results.reduce(
            (sum, r) => sum + r.bytes,
            0,
          ),
          availableBytesChange: plan.volume.availableBytes - before,
          remaining,
          worktrees: await this.worktrees.inspect(),
        };
      } catch (e) {
        plan.auditFailure =
          "Residual audit did not complete: " + (e as Error).message;
      } finally {
        this.save(plan);
        this.executing.delete(plan.id);
      }
    }
    this.ledger.audit("cleanup.finished", plan.id, actor, {
      results: plan.results,
      volume: plan.volume,
    });
    return this.public(plan);
  }
}
