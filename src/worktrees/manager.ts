import { randomUUID } from "node:crypto";
import { lstat, realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";
import {
  ContextoryError,
  isCompletedState,
  type Actor,
} from "../contracts/model";
import { Ledger, digest } from "../storage/ledger";
import { ReleaseGit } from "../releases/git";
import { withRepositoryGitLock } from "../git/lock";
import { sourceSnapshot } from "../verification/workspace";

export interface Checkout {
  id: string;
  repositoryId: string;
  root: string;
  gitDir?: string;
  head: string;
  branch?: string;
  detached: boolean;
  primary: boolean;
  locked?: string;
  prunable?: string;
  unavailable?: string;
  records: { id: string; kind: string; title: string; state: string }[];
  sessions: {
    id: string;
    revision: number;
    provider?: unknown;
    nativeSessionId?: unknown;
    state: string;
  }[];
  jobs: string[];
  protected: boolean;
}
export interface CheckoutFile {
  status: string;
  path: string;
}
export interface WorktreeInput {
  action: "associate" | "session" | "end-session" | "protect" | "retain";
  worktreeId: string;
  operationId: string;
  recordId?: string;
  expectedRevision?: number;
  sessionId?: string;
  protected?: boolean;
  reason?: string;
}
const key = (p: string) =>
  process.platform === "win32" ? resolve(p).toLowerCase() : resolve(p);
function error(code: string, message: string): never {
  throw new ContextoryError(code, message);
}

/** One project ledger owns associations; Git's common directory establishes membership. */
export class Worktrees {
  readonly git: ReleaseGit;
  constructor(readonly ledger: Ledger) {
    this.git = new ReleaseGit(ledger.root);
  }
  private meta<T>(name: string, fallback: T): T {
    return JSON.parse(this.ledger.meta(name) ?? JSON.stringify(fallback));
  }
  private save(name: string, value: unknown) {
    this.ledger.db
      .prepare(
        "INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(name, JSON.stringify(value));
  }
  async repository() {
    await this.git.assertRoot();
    const common = await realpath(
      resolve(
        this.ledger.root,
        await this.git.run(["rev-parse", "--git-common-dir"]),
      ),
    );
    const info = await stat(common, { bigint: true });
    const identity = `${info.dev}:${info.ino}`;
    const old = this.meta<{
      id: string;
      common: string;
      identity: string;
    } | null>("worktree.repository", null);
    if (old && (old.identity !== identity || key(old.common) !== key(common)))
      error(
        "REPOSITORY_CHANGED",
        "The project no longer points to its recorded Git repository.",
      );
    const result = { id: old?.id ?? `repo-${randomUUID()}`, common, identity };
    this.save("worktree.repository", result);
    return result;
  }
  async list(): Promise<{
    available: boolean;
    reason?: string;
    repositoryId?: string;
    worktrees: Checkout[];
  }> {
    let repo: Awaited<ReturnType<Worktrees["repository"]>>;
    try {
      repo = await this.repository();
    } catch (e) {
      return { available: false, reason: (e as Error).message, worktrees: [] };
    }
    const raw = await this.git.run(["worktree", "list", "--porcelain", "-z"]);
    const registered = this.meta<
      Record<string, { id: string; root: string; gitDir: string }>
    >("worktree.registry", {});
    const protectedIds = this.meta<string[]>("worktree.protected", []);
    const entities = this.ledger.all();
    const worktrees: Checkout[] = [];
    for (const chunk of raw.split("\0\0").filter(Boolean)) {
      const fields = chunk.split("\0");
      let root = fields.find((s) => s.startsWith("worktree "))?.slice(9);
      if (!root || fields.includes("bare")) continue;
      let gitDir: string | undefined, unavailable: string | undefined;
      try {
        const canonicalRoot = await realpath(root);
        if (
          key(canonicalRoot) !== key(root) ||
          !(await lstat(root)).isDirectory()
        )
          throw Error("Checkout path changed or is linked.");
        root = canonicalRoot;
        const git = new ReleaseGit(root);
        const actualCommon = await realpath(
          resolve(root, await git.run(["rev-parse", "--git-common-dir"])),
        );
        if (key(actualCommon) !== key(repo.common))
          throw Error("Checkout belongs to another repository.");
        gitDir = await realpath(
          resolve(root, await git.run(["rev-parse", "--git-dir"])),
        );
      } catch (e) {
        unavailable = (e as Error).message;
      }
      const previous = Object.values(registered).find((item) =>
        gitDir
          ? key(item.gitDir) === key(gitDir)
          : key(item.root) === key(root),
      );
      const id =
        previous?.id ??
        `wt-${digest({ repository: repo.id, gitDir: gitDir ?? root }).slice(0, 24)}`;
      if (gitDir) registered[id] = { id, root, gitDir };
      const records = entities.filter(
        (e) =>
          ["request", "milestone", "spec"].includes(e.kind) &&
          (e.data.worktreeIds as string[] | undefined)?.includes(id),
      );
      const sessions = entities.filter(
        (e) => e.kind === "session" && e.data.worktreeId === id,
      );
      const jobs = this.ledger.db
        .prepare("SELECT id,data FROM jobs WHERE state IN ('queued','running')")
        .all()
        .filter((row) => {
          const data = JSON.parse(String(row.data));
          return (
            data.worktreeId === id || records.some((e) => e.id === data.specId)
          );
        })
        .map((row) => String(row.id));
      const primary = key(root) === key(this.ledger.root);
      worktrees.push({
        id,
        repositoryId: repo.id,
        root,
        gitDir,
        head: fields.find((s) => s.startsWith("HEAD "))?.slice(5) ?? "",
        branch: fields
          .find((s) => s.startsWith("branch "))
          ?.slice(7)
          .replace(/^refs\/heads\//, ""),
        detached: fields.includes("detached"),
        primary,
        locked: fields.find((s) => s === "locked" || s.startsWith("locked ")),
        prunable: fields.find(
          (s) => s === "prunable" || s.startsWith("prunable "),
        ),
        unavailable,
        records: records.map((e) => ({
          id: e.id,
          kind: e.kind,
          title: e.title,
          state: e.state,
        })),
        sessions: sessions.map((e) => ({
          id: e.id,
          revision: e.revision,
          provider: e.data.provider,
          nativeSessionId: e.data.nativeSessionId,
          state: e.state,
        })),
        jobs,
        protected:
          primary ||
          protectedIds.includes(id) ||
          !!fields.find(
            (s) =>
              s.startsWith("branch refs/heads/") &&
              /\/(?:deploy|deployment|service|gh-pages)(?:\/|$)/i.test(s),
          ),
      });
    }
    this.save("worktree.registry", registered);
    return { available: true, repositoryId: repo.id, worktrees };
  }
  async resolve(id?: string) {
    const result = await this.list();
    const checkout = result.worktrees.find((item) =>
      id ? item.id === id : item.primary,
    );
    if (!checkout || checkout.unavailable || checkout.prunable)
      error(
        "WORKTREE_UNAVAILABLE",
        checkout?.unavailable ?? "Choose a current, verified project worktree.",
      );
    return checkout;
  }
  binding(specId?: string) {
    return specId
      ? (this.ledger.get(specId).data.executionWorktreeId as string | undefined)
      : undefined;
  }
  async execution(specId?: string, id?: string) {
    const bound = this.binding(specId);
    if (bound && id && bound !== id)
      error(
        "WRONG_WORKTREE",
        "The specification attempt is assigned to a different checkout.",
      );
    if (!bound && !id) return { root: this.ledger.root };
    const wt = await this.resolve(bound ?? id);
    return { root: wt.root, worktreeId: wt.id, repositoryId: wt.repositoryId };
  }
  async snapshot(specId?: string, id?: string) {
    const scope = await this.execution(specId, id);
    return sourceSnapshot(scope.root, scope);
  }
  async files(wt: Checkout): Promise<CheckoutFile[]> {
    const raw = await new ReleaseGit(wt.root).run([
      "status",
      "--porcelain=v1",
      "-z",
      "--ignored",
      "--untracked-files=all",
    ]);
    const parts = raw.split("\0"),
      entries: CheckoutFile[] = [];
    for (let i = 0; i < parts.length; i++) {
      const entry = parts[i];
      if (!entry) continue;
      entries.push({ status: entry.slice(0, 2), path: entry.slice(3) });
      if (/R|C/.test(entry.slice(0, 2)) && parts[i + 1])
        entries.push({ status: "rename-source", path: parts[++i] });
    }
    return entries;
  }
  private inactive(wt: Checkout): string[] {
    const blocks: string[] = [];
    if (wt.protected)
      blocks.push("Primary, protected, service or deployment checkout.");
    if (wt.locked || wt.prunable || wt.unavailable)
      blocks.push(wt.locked ?? wt.prunable ?? wt.unavailable!);
    if (wt.jobs.length) blocks.push("Validation jobs are running.");
    if (wt.sessions.some((e) => e.state === "active"))
      blocks.push(
        "An associated native session is active or has not been closed.",
      );
    for (const record of wt.records) {
      const e = this.ledger.get(record.id);
      const lease = e.data.lease as { expiresAt?: number } | null;
      if (lease && Number(lease.expiresAt) > Date.now())
        blocks.push(`Active lease: ${e.id}`);
      if (record.kind === "spec" && !isCompletedState(record.state))
        blocks.push(`Unfinished specification: ${e.id}`);
      if (record.kind !== "spec") {
        const descendants = (id: string): typeof wt.records =>
          this.ledger
            .all()
            .filter(
              (child) =>
                child.parentId === id &&
                ["milestone", "spec"].includes(child.kind),
            )
            .flatMap((child) => [
              {
                id: child.id,
                kind: child.kind,
                title: child.title,
                state: child.state,
              },
              ...descendants(child.id),
            ]);
        const children = descendants(record.id);
        if (
          (!children.length &&
            !isCompletedState(record.state) &&
            record.state !== "cancelled") ||
          children.some(
            (c) =>
              c.kind === "spec" &&
              !isCompletedState(c.state) &&
              c.state !== "cancelled",
          )
        )
          blocks.push(`Unfinished associated work: ${e.id}`);
      }
    }
    return blocks;
  }
  async inspect() {
    const result = await this.list();
    const worktrees = [];
    for (const wt of result.worktrees) {
      let files: CheckoutFile[] = [],
        inspectionError: string | undefined;
      try {
        files = await this.files(wt);
      } catch (e) {
        inspectionError = (e as Error).message;
      }
      const blockers = this.inactive(wt);
      if (inspectionError) blockers.push(inspectionError);
      const reachable =
        !wt.head ||
        (await this.git
          .run(["merge-base", "--is-ancestor", wt.head, "HEAD"])
          .then(
            () => true,
            () => false,
          ));
      if (!reachable)
        blockers.push(
          "Unique commits have not reached the authorized checkout.",
        );
      if (files.length)
        blockers.push(
          "Account for tracked, untracked and ignored files before retirement.",
        );
      worktrees.push({
        ...wt,
        files,
        inspectionError,
        integrated: reachable,
        retirementBlockers: blockers,
        canRetire: blockers.length === 0,
      });
    }
    return { ...result, worktrees };
  }
  async change(input: WorktreeInput, actor: Actor) {
    const wt = await this.resolve(input.worktreeId);
    if (input.action === "retain")
      return withRepositoryGitLock(this.git, async () => {
        const branch = `worktree-retained/${wt.id}/${wt.head.slice(0, 12)}`;
        const ref = `refs/heads/${branch}`;
        const existing = await this.git
          .run(["rev-parse", "--verify", ref])
          .catch(() => "");
        if (existing && existing !== wt.head)
          error(
            "MOVED_REF",
            "The retained branch moved; no ref was overwritten.",
          );
        if (!existing)
          await this.git.run([
            "update-ref",
            ref,
            wt.head,
            "0".repeat(wt.head.length),
          ]);
        return this.ledger.transaction(
          input.operationId,
          actor,
          "worktree.retain",
          input,
          () => {
            this.ledger.audit("worktree.retained", wt.id, actor, {
              head: wt.head,
              branch,
              root: wt.root,
            });
            return { worktreeId: wt.id, head: wt.head, branch };
          },
        );
      });
    return this.ledger.transaction(
      input.operationId,
      actor,
      "worktree.change",
      input,
      () => {
        if (input.action === "protect") {
          if (!actor.human)
            error(
              "FORBIDDEN",
              "Only the project UI may change worktree protection.",
            );
          const ids = new Set(this.meta<string[]>("worktree.protected", []));
          if (input.protected) ids.add(wt.id);
          else ids.delete(wt.id);
          this.save("worktree.protected", [...ids]);
          return { worktreeId: wt.id, protected: input.protected };
        }
        const sessionAction =
          input.action === "session" || input.action === "end-session";
        const record = this.ledger.get(
          sessionAction ? (input.sessionId ?? "") : (input.recordId ?? ""),
        );
        if (record.revision !== input.expectedRevision)
          error(
            "REVISION_CONFLICT",
            "Read the current record revision before associating a checkout.",
          );
        if (sessionAction) {
          if (
            record.kind !== "session" ||
            (!actor.human && record.data.actor !== actor.id)
          )
            error(
              "WRONG_OWNER",
              "Associate only your exact Contextory session.",
            );
          if (
            input.action === "session" &&
            record.data.worktreeId &&
            record.data.worktreeId !== wt.id
          )
            error(
              "WRONG_WORKTREE",
              "The exact session already belongs to another checkout. Attach a separate Contextory session for the other checkout.",
            );
          if (input.action === "end-session") {
            if (record.data.worktreeId !== wt.id || !input.reason?.trim())
              error(
                "INVALID_SESSION",
                "End only the exact recorded checkout session and give a reason.",
              );
            if (
              this.ledger.all().some((e) => {
                const lease = e.data.lease as {
                  sessionId?: string;
                  expiresAt?: number;
                } | null;
                return (
                  lease?.sessionId === record.id &&
                  Number(lease.expiresAt) > Date.now()
                );
              })
            )
              error(
                "ACTIVE_ATTEMPT",
                "Finish or release all session leases before ending checkout use.",
              );
            const closed = this.ledger.update(record, record.revision, {
              state: "closed",
              data: {
                ...record.data,
                checkoutUseEndedAt: new Date().toISOString(),
                checkoutUseEndReason: input.reason,
              },
            });
            this.ledger.audit("worktree.session_ended", record.id, actor, {
              worktreeId: wt.id,
              reason: input.reason,
            });
            return closed;
          }
        } else {
          if (!["request", "milestone", "spec"].includes(record.kind))
            error(
              "WRONG_KIND",
              "Choose a request, milestone or specification.",
            );
          if (
            record.kind === "spec" &&
            (isCompletedState(record.state) ||
              record.state === "cancelled" ||
              record.data.lease)
          )
            error(
              "ACTIVE_ATTEMPT",
              "Release or reopen the specification before changing its execution checkout.",
            );
        }
        const updated = this.ledger.update(record, record.revision, {
          data: {
            ...record.data,
            worktreeIds: [
              ...new Set([
                ...((record.data.worktreeIds as string[]) ?? []),
                wt.id,
              ]),
            ],
            ...(record.kind === "session"
              ? { worktreeId: wt.id, repositoryId: wt.repositoryId }
              : record.kind === "spec"
                ? { executionWorktreeId: wt.id, latestOutcome: null }
                : {}),
          },
        });
        this.ledger.audit("worktree.associated", record.id, actor, {
          worktreeId: wt.id,
          head: wt.head,
          reason: input.reason,
          revision: updated.revision,
        });
        return updated;
      },
    );
  }
  async retirement(
    id: string,
    expectedHead: string,
    actor: Actor,
    operationId: string,
  ) {
    await this.change(
      {
        action: "retain",
        worktreeId: id,
        operationId: operationId + ":retain",
      },
      actor,
    );
    return withRepositoryGitLock(this.git, async () => {
      const state = await this.inspect();
      const wt = state.worktrees.find((w) => w.id === id);
      if (!wt || wt.head !== expectedHead)
        error("STALE_WORKTREE", "The checkout changed after cleanup planning.");
      if (!wt.canRetire)
        error("WORKTREE_BLOCKED", wt.retirementBlockers.join(" "));
      await this.git.run(["worktree", "remove", wt.root]);
      if ((await this.list()).worktrees.some((w) => w.id === id))
        error(
          "WORKTREE_REGISTERED",
          "Git still reports the checkout after removal.",
        );
      return this.ledger.transaction(
        operationId,
        actor,
        "worktree.retire",
        { id, expectedHead },
        () => {
          this.ledger.audit("worktree.retired", id, actor, {
            root: wt.root,
            head: expectedHead,
          });
          return { worktreeId: id, removed: true, root: wt.root };
        },
      );
    });
  }
  async integrations() {
    const state = await this.inspect();
    if (!state.available)
      return {
        head: "",
        fingerprint: digest({ available: false }),
        worktrees: [] as ((typeof state.worktrees)[number] & {
          integrationBlockers: string[];
          eligible: boolean;
        })[],
      };
    const entries = state.worktrees
      .filter((w) => !w.primary)
      .map((w) => {
        const blockers = this.inactive(w);
        if (w.files.length || w.inspectionError)
          blockers.push("Reconcile checkout files first.");
        if (
          !w.records.some((r) => r.kind === "spec" && isCompletedState(r.state))
        )
          blockers.push(
            "No completed tracked specification is associated with this checkout.",
          );
        return {
          ...w,
          integrationBlockers: blockers,
          eligible: !w.integrated && blockers.length === 0,
        };
      });
    const head = await this.git.head();
    return {
      head,
      fingerprint: digest({
        head,
        entries: entries.map((w) => ({
          id: w.id,
          head: w.head,
          eligible: w.eligible,
          files: w.files,
          records: w.records,
          sessions: w.sessions,
        })),
      }),
      worktrees: entries,
    };
  }
}
