import { lstat, readFile } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep, join } from "node:path";
import { ContextoryError, type Actor, type Entity } from "../contracts/model";
import type { Input } from "../contracts/tools";
import { Ledger, digest } from "../storage/ledger";
import { ReleaseGit } from "../releases/git";
import { withRepositoryGitLock } from "./lock";

export type RequestGitState = {
  status?: string;
  branch?: string;
  baseBranch?: string;
  baseSha?: string;
  headSha?: string;
  remote?: string;
  remoteSha?: string;
  mergeSha?: string;
  mergedInto?: string;
  baseMergeSha?: string;
  readiness?: {
    ready: boolean;
    actor: string;
    provider?: string;
    headSha: string;
    summary: string;
    time: string;
  };
  commitSha?: string;
  commitParent?: string;
  commitTitle?: string;
  lastOperationId?: string;
  recovery?: {
    kind: "safe-fast-forward";
    fromSha: string;
    toSha: string;
    reason: string;
    time: string;
  };
  updatedAt?: string;
  error?: string;
  [key: string]: unknown;
};
type GitState = RequestGitState;

type WorkflowGitConfig = {
  baseBranch?: string;
  remote?: string | null;
};

type GitOperation = {
  signature: string;
  state: "running" | "failed" | "complete";
  result?: unknown;
  error?: string;
};

const completed = (state: string) =>
  state === "completed" || state === "completed_with_waivers";

const safeError = (error: unknown) =>
  error instanceof Error
    ? error.message.slice(0, 2000)
    : String(error).slice(0, 2000);

function branchFor(entity: Entity) {
  const match = /^(REQ|MS)-([a-f0-9]{8})$/i.exec(entity.id);
  if (!match)
    throw new ContextoryError(
      "GIT_ID_UNSUPPORTED",
      "Git branches require a Contextory request or milestone ID.",
    );
  return match[1].toLowerCase() + "-" + match[2].toLowerCase();
}

function oneLine(value: string) {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export class RequestGitWorkflow {
  private readonly git: ReleaseGit;

  constructor(
    private readonly ledger: Ledger,
    root = ledger.root,
  ) {
    this.git = new ReleaseGit(root);
  }

  private entity(id: string) {
    const entity = this.ledger.get(id);
    if (!["request", "milestone", "spec"].includes(entity.kind))
      throw new ContextoryError(
        "WRONG_KIND",
        "Request Git actions target a request, milestone, or specification.",
      );
    return entity;
  }

  private async workspaceIsGit() {
    try {
      await this.git.assertRoot();
      return true;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "GIT_FAILED" || code === "GIT_ROOT_REQUIRED") return false;
      throw error;
    }
  }

  private async config(): Promise<WorkflowGitConfig> {
    const path = join(this.git.root, "contextory.git.json");
    try {
      const info = await lstat(path);
      if (info.isSymbolicLink() || !info.isFile())
        throw new ContextoryError(
          "INVALID_GIT_CONFIG",
          "contextory.git.json must be a regular file inside the project.",
        );
      const value = JSON.parse(await readFile(path, "utf8")) as Record<
        string,
        unknown
      >;
      if (
        Object.keys(value).some(
          (key) => !["schemaVersion", "baseBranch", "remote"].includes(key),
        ) ||
        (value.schemaVersion !== undefined && value.schemaVersion !== 1) ||
        (value.baseBranch !== undefined &&
          (typeof value.baseBranch !== "string" ||
            !value.baseBranch.trim() ||
            value.baseBranch.length > 200)) ||
        (value.remote !== undefined &&
          value.remote !== null &&
          (typeof value.remote !== "string" ||
            !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(value.remote)))
      )
        throw new ContextoryError(
          "INVALID_GIT_CONFIG",
          "Use schemaVersion 1 with an optional baseBranch and remote in contextory.git.json.",
        );
      return {
        baseBranch: value.baseBranch as string | undefined,
        remote: value.remote as string | null | undefined,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      if (error instanceof ContextoryError) throw error;
      throw new ContextoryError(
        "INVALID_GIT_CONFIG",
        "contextory.git.json could not be read as valid JSON.",
      );
    }
  }

  private async ref(ref: string) {
    try {
      await this.git.run(["show-ref", "--verify", "--quiet", ref]);
      return await this.git.run(["rev-parse", "--verify", ref]);
    } catch (error) {
      if (Number((error as { exitCode?: unknown }).exitCode) === 1)
        return undefined;
      throw error;
    }
  }

  private async remoteNames() {
    const value = await this.git.run(["remote"]);
    return value.split(/\r?\n/).filter(Boolean);
  }

  private async remote(config: WorkflowGitConfig) {
    const names = await this.remoteNames();
    const selected =
      config.remote === undefined
        ? names.includes("origin")
          ? "origin"
          : names.length === 1
            ? names[0]
            : names.length === 0
              ? undefined
              : undefined
        : (config.remote ?? undefined);
    if (
      config.remote === undefined &&
      !names.includes("origin") &&
      names.length > 1
    )
      throw new ContextoryError(
        "GIT_REMOTE_AMBIGUOUS",
        "Set remote in contextory.git.json because this repository has multiple remotes and none is named origin.",
      );
    if (selected && !names.includes(selected))
      throw new ContextoryError(
        "GIT_REMOTE_MISSING",
        "The configured Git remote does not exist in this repository.",
      );
    return selected;
  }

  private async baseBranch(
    configured: string | undefined,
    remote: string | undefined,
  ) {
    if (configured) {
      await this.git.run(["check-ref-format", "--branch", configured]);
      return configured;
    }
    if (remote) {
      try {
        const symbolic = await this.git.run([
          "symbolic-ref",
          "--quiet",
          "--short",
          "refs/remotes/" + remote + "/HEAD",
        ]);
        const prefix = remote + "/";
        if (symbolic.startsWith(prefix)) return symbolic.slice(prefix.length);
      } catch {
        // Repositories may have a remote without setting its default branch.
      }
    }
    for (const candidate of ["main", "master"])
      if (await this.ref("refs/heads/" + candidate)) return candidate;
    const current = await this.git.branch().catch(() => "");
    if (current && !/^(req|ms)-[a-f0-9]{8}$/i.test(current)) return current;
    throw new ContextoryError(
      "GIT_BASE_REQUIRED",
      "Set baseBranch in contextory.git.json or create a main/master base branch.",
    );
  }

  private async fetchRemoteBranch(remote: string, branch: string) {
    await this.git.run(
      [
        "fetch",
        "--no-tags",
        "--",
        remote,
        "refs/heads/" + branch + ":refs/remotes/" + remote + "/" + branch,
      ],
      120000,
    );
  }

  private async remoteHead(remote: string, branch: string) {
    const output = await this.git.run([
      "ls-remote",
      "--heads",
      "--",
      remote,
      "refs/heads/" + branch,
    ]);
    const line = output.split(/\r?\n/).find(Boolean);
    if (!line) return undefined;
    const [sha, ref] = line.split(/\s+/);
    if (ref !== "refs/heads/" + branch || !/^[a-f0-9]{40,64}$/.test(sha))
      throw new ContextoryError(
        "GIT_REMOTE_FORMAT",
        "Git returned an unexpected remote branch identity.",
      );
    return sha;
  }

  private async switchClean(branch: string) {
    const current = await this.git.branch().catch(() => "");
    if (current === branch) return;
    if (await this.trackedChanges())
      throw new ContextoryError(
        "GIT_DIRTY",
        "Commit or move tracked worktree changes before Contextory switches branches. Untracked files are preserved; Git will refuse a switch if one conflicts with a target path.",
      );
    await this.git.run(["switch", "--no-guess", branch]);
  }

  private async trackedChanges() {
    try {
      await this.git.run(["diff", "--quiet", "HEAD", "--"]);
      return false;
    } catch (error) {
      if ((error as { exitCode?: number }).exitCode === 1) return true;
      throw error;
    }
  }

  private async branchCheckedOut(branch: string) {
    const worktrees = await this.git.run(["worktree", "list", "--porcelain"]);
    return worktrees
      .split(/\r?\n\r?\n/)
      .some((worktree) =>
        worktree.split(/\r?\n/).includes(`branch refs/heads/${branch}`),
      );
  }

  private async fastForwardBranch(
    branch: string,
    from: string,
    to: string,
    remote: string,
  ) {
    if (from === to) return;
    if (!(await this.git.ancestor(from, to)))
      throw new ContextoryError(
        "GIT_REMOTE_DIVERGED",
        "The target branch cannot be fast-forwarded without overwriting commits.",
      );
    const current = await this.git.branch().catch(() => "");
    if (current === branch) {
      await this.git.run([
        "merge",
        "--ff-only",
        "refs/remotes/" + remote + "/" + branch,
      ]);
      return;
    }
    if (await this.branchCheckedOut(branch))
      throw new ContextoryError(
        "GIT_BRANCH_IN_USE",
        "The target branch is checked out in another worktree; synchronize it there before Contextory advances it.",
      );
    await this.git.run(["update-ref", `refs/heads/${branch}`, to, from]);
  }

  private async branchHead(branch: string) {
    const sha = await this.ref("refs/heads/" + branch);
    if (!sha)
      throw new ContextoryError(
        "GIT_BRANCH_MISSING",
        "The Contextory-managed Git branch does not exist locally.",
      );
    return sha;
  }

  private async pushBranch(remote: string | undefined, branch: string) {
    if (!remote) return { status: "local-only", remoteSha: undefined };
    let head = await this.branchHead(branch);
    let remoteSha = await this.remoteHead(remote, branch);
    if (remoteSha && remoteSha !== head) {
      if (await this.git.ancestor(remoteSha, head)) {
        // A normal fast-forward push is safe.
      } else if (await this.git.ancestor(head, remoteSha)) {
        await this.fetchRemoteBranch(remote, branch);
        await this.fastForwardBranch(branch, head, remoteSha, remote);
        head = await this.branchHead(branch);
      } else {
        throw new ContextoryError(
          "GIT_REMOTE_DIVERGED",
          "The local and remote branches diverged. Reconcile them before pushing; Contextory will not overwrite either ref.",
        );
      }
    }
    if (remoteSha !== head)
      await this.git.run(
        [
          "push",
          "--",
          remote,
          "refs/heads/" + branch + ":refs/heads/" + branch,
        ],
        120000,
      );
    remoteSha = await this.remoteHead(remote, branch);
    if (remoteSha !== head)
      throw new ContextoryError(
        "REMOTE_VERIFICATION_FAILED",
        "The exact remote branch SHA could not be verified after push.",
      );
    return { status: "pushed", remoteSha };
  }

  private store(
    entity: Entity,
    actor: Actor,
    gitState: GitState,
    state?: string,
    event = "git.branch_recorded",
  ) {
    const current = this.ledger.get(entity.id);
    const oldGit = current.data.git as GitState | undefined;
    const nextState = state ?? current.state;
    if (
      digest(oldGit ?? null) === digest(gitState) &&
      current.state === nextState
    )
      return current;
    const updated = this.ledger.update(current, current.revision, {
      state: nextState,
      data: {
        ...current.data,
        git: gitState,
        ...(completed(nextState)
          ? {
              completedAt: completed(current.state)
                ? (current.data.completedAt ?? current.updatedAt)
                : new Date().toISOString(),
            }
          : {}),
      },
    });
    this.ledger.audit(event, updated.id, actor, {
      revision: updated.revision,
      branch: gitState.branch,
      headSha: gitState.headSha,
      status: gitState.status,
    });
    this.ledger.onChange();
    return updated;
  }

  private unavailable(entity: Entity, actor: Actor, error: unknown) {
    const current = this.ledger.get(entity.id);
    const currentGit = current.data.git as GitState | undefined;
    const message = safeError(error);
    if (currentGit?.status === "unavailable" && currentGit.error === message)
      return current;
    return this.store(current, actor, {
      status: "unavailable",
      error: message,
      updatedAt: new Date().toISOString(),
    });
  }

  private async ensureBranch(
    entity: Entity,
    actor: Actor,
    baseBranch: string,
    baseRef: string,
    baseSha: string,
    remote: string | undefined,
    parentBranch?: string,
    checkout = true,
  ) {
    const branch = branchFor(entity);
    const collision = this.ledger
      .all()
      .find(
        (candidate) =>
          candidate.id !== entity.id &&
          ["request", "milestone"].includes(candidate.kind) &&
          branchFor(candidate) === branch,
      );
    if (collision)
      throw new ContextoryError(
        "GIT_BRANCH_COLLISION",
        `The Git branch ${branch} is already assigned to ${collision.id}.`,
      );
    let localHead = await this.ref("refs/heads/" + branch);
    const remoteSha = remote
      ? await this.remoteHead(remote, branch)
      : undefined;
    if (!localHead && remote && remoteSha) {
      await this.fetchRemoteBranch(remote, branch);
      await this.git.run([
        "branch",
        "--track",
        branch,
        "refs/remotes/" + remote + "/" + branch,
      ]);
      localHead = await this.branchHead(branch);
    } else if (!localHead) {
      await this.git.run(["branch", branch, baseRef]);
      localHead = await this.branchHead(branch);
    }
    const previous = entity.data.git as GitState | undefined;
    let establishedBase = previous?.baseSha ?? baseSha;
    let recovered: GitState["recovery"];
    const mergedMilestone =
      !previous &&
      entity.kind === "milestone" &&
      parentBranch === baseBranch &&
      (!remote || remoteSha === localHead) &&
      (await this.git.ancestor(localHead, baseSha)) &&
      (await this.findMerge(
        baseBranch,
        localHead,
        `Merge ${entity.id} into ${entity.parentId}`,
      ));
    if (mergedMilestone) {
      const mergeParent = mergedMilestone.parents[0];
      if (!mergeParent)
        throw new ContextoryError(
          "GIT_BASE_MISMATCH",
          "The already-merged milestone does not have a verifiable request parent.",
        );
      const mergeBase = await this.git.run([
        "merge-base",
        localHead,
        mergeParent,
      ]);
      if (
        !/^[a-f0-9]{40,64}$/i.test(mergeBase) ||
        !(await this.git.ancestor(mergeBase, localHead))
      )
        throw new ContextoryError(
          "GIT_BASE_MISMATCH",
          "The already-merged milestone does not have a verifiable request base.",
        );
      // Recognize a completed merge before considering fast-forward recovery:
      // moving the source ref to the target would change the verified history.
      establishedBase = mergeBase;
    }
    if (
      !(await this.git.ancestor(establishedBase, localHead)) &&
      !previous &&
      (await this.git.ancestor(localHead, baseSha)) &&
      (!remoteSha || (await this.git.ancestor(remoteSha, baseSha)))
    ) {
      const currentBranch = await this.git.branch().catch(() => "");
      if (currentBranch === branch) {
        if (await this.trackedChanges())
          throw new ContextoryError(
            "GIT_DIRTY",
            "The stale managed branch is checked out with tracked worktree changes; commit or move them before safe fast-forward recovery.",
          );
        await this.git.run(["merge", "--ff-only", baseSha]);
      } else {
        const worktrees = await this.git.run([
          "worktree",
          "list",
          "--porcelain",
        ]);
        if (worktrees.split(/\r?\n/).includes(`branch refs/heads/${branch}`))
          throw new ContextoryError(
            "GIT_BRANCH_IN_USE",
            "The stale managed branch is checked out in another worktree; update it there before recovery.",
          );
        await this.git.run([
          "update-ref",
          `refs/heads/${branch}`,
          baseSha,
          localHead,
        ]);
      }
      recovered = {
        kind: "safe-fast-forward",
        fromSha: localHead,
        toSha: baseSha,
        reason:
          "The uninitialized managed ref and any remote ref were verified as ancestors of the configured base; the fast-forward preserves all commits.",
        time: new Date().toISOString(),
      };
      localHead = baseSha;
      establishedBase = baseSha;
      const current = this.ledger.get(entity.id);
      this.store(
        current,
        actor,
        {
          ...((current.data.git as GitState | undefined) ?? {}),
          status: "recovering",
          branch,
          baseBranch,
          baseSha,
          parentBranch,
          headSha: baseSha,
          remote,
          remoteSha,
          recovery: recovered,
          updatedAt: recovered.time,
        },
        undefined,
        "git.branch_recovered",
      );
    }
    if (!(await this.git.ancestor(establishedBase, localHead)))
      throw new ContextoryError(
        "GIT_BASE_MISMATCH",
        "The existing branch does not descend from its recorded base; Contextory will not repoint it.",
      );
    if (checkout) await this.switchClean(branch);
    const pushed = await this.pushBranch(remote, branch);
    const headSha = await this.branchHead(branch);
    const current = this.ledger.get(entity.id);
    const currentGit = current.data.git as GitState | undefined;
    const stableFields: (keyof GitState)[] = [
      "status",
      "branch",
      "baseBranch",
      "baseSha",
      "parentBranch",
      "headSha",
      "remote",
      "remoteSha",
    ];
    const nextFields: GitState = {
      ...currentGit,
      status: pushed.status,
      branch,
      baseBranch,
      baseSha: currentGit?.baseSha ?? establishedBase,
      parentBranch,
      headSha,
      remote,
      remoteSha: pushed.remoteSha,
    };
    if (
      currentGit &&
      stableFields.every((field) => currentGit[field] === nextFields[field]) &&
      currentGit.error === undefined
    )
      return current;
    return this.store(
      current,
      actor,
      {
        ...nextFields,
        updatedAt: new Date().toISOString(),
        error: undefined,
      },
      undefined,
      "git.branch_synced",
    );
  }

  private async ensureRequestUnlocked(
    request: Entity,
    actor: Actor,
    checkout = true,
  ) {
    if (request.kind !== "request")
      throw new ContextoryError("WRONG_KIND", "Expected a request record.");
    const config = await this.config();
    const remote = await this.remote(config);
    const baseBranch = await this.baseBranch(config.baseBranch, remote);
    let baseRef = "refs/heads/" + baseBranch;
    if (remote) {
      const remoteBase = await this.remoteHead(remote, baseBranch);
      if (remoteBase) {
        await this.fetchRemoteBranch(remote, baseBranch);
        baseRef = "refs/remotes/" + remote + "/" + baseBranch;
      }
    }
    const baseSha = await this.ref(baseRef);
    if (!baseSha)
      throw new ContextoryError(
        "GIT_BASE_MISSING",
        "The configured base branch is missing locally and from its remote.",
      );
    return this.ensureBranch(
      request,
      actor,
      baseBranch,
      baseRef,
      baseSha,
      remote,
      undefined,
      checkout,
    );
  }

  async ensureRequestBranch(id: string, actor: Actor) {
    const request = this.ledger.get(id);
    if (request.kind !== "request")
      throw new ContextoryError("WRONG_KIND", "Expected a request record.");
    if (!(await this.workspaceIsGit()))
      return this.unavailable(
        request,
        actor,
        "This project root is not an independent Git repository.",
      );
    return withRepositoryGitLock(this.git, () =>
      this.ensureRequestUnlocked(this.ledger.get(id), actor),
    );
  }

  async ensureMilestoneBranch(id: string, actor: Actor) {
    const milestone = this.ledger.get(id);
    if (milestone.kind !== "milestone" || !milestone.parentId)
      throw new ContextoryError("WRONG_KIND", "Expected a milestone record.");
    if (!(await this.workspaceIsGit()))
      return this.unavailable(
        milestone,
        actor,
        "This project root is not an independent Git repository.",
      );
    return withRepositoryGitLock(this.git, async () => {
      const request = this.ledger.get(milestone.parentId!);
      const ensuredRequest = await this.ensureRequestUnlocked(
        request,
        actor,
        false,
      );
      const requestGit = ensuredRequest.data.git as GitState;
      const baseSha = await this.branchHead(requestGit.branch!);
      return this.ensureBranch(
        this.ledger.get(id),
        actor,
        requestGit.branch!,
        "refs/heads/" + requestGit.branch,
        baseSha,
        requestGit.remote,
        requestGit.branch,
      );
    });
  }

  async sync(id: string, actor: Actor) {
    const entity = this.ledger.get(id);
    if (entity.kind === "request") return this.ensureRequestBranch(id, actor);
    if (entity.kind === "milestone")
      return this.ensureMilestoneBranch(id, actor);
    throw new ContextoryError(
      "WRONG_KIND",
      "Only requests and milestones own Git branches.",
    );
  }

  private async safePaths(paths: string[]) {
    const root = await import("node:fs/promises").then((fs) =>
      fs.realpath(this.git.root),
    );
    const validated: string[] = [];
    for (const input of [...new Set(paths)]) {
      const path = input.replace(/\\/g, "/");
      const segments = path.split("/");
      if (
        !path ||
        isAbsolute(path) ||
        /^[A-Za-z]:/.test(path) ||
        path.startsWith("-") ||
        /[\0\r\n]/.test(path) ||
        segments.some(
          (part) =>
            !part ||
            part === "." ||
            part === ".." ||
            /^\.git$/i.test(part) ||
            /^node_modules$/i.test(part) ||
            /^\.contextory-local$/i.test(part),
        )
      )
        throw new ContextoryError(
          "INVALID_PATH",
          "Spec commit paths must be ordinary repository-relative paths.",
        );
      const absolute = resolve(root, path);
      const rel = relative(root, absolute);
      if (rel.startsWith(".." + sep) || rel === ".." || isAbsolute(rel))
        throw new ContextoryError(
          "INVALID_PATH",
          "A spec commit path leaves the repository.",
        );
      let cursor = root;
      for (const part of segments.slice(0, -1)) {
        cursor = join(cursor, part);
        try {
          const info = await lstat(cursor);
          if (info.isSymbolicLink() || !info.isDirectory())
            throw new ContextoryError(
              "INVALID_PATH",
              "Spec commit paths cannot traverse symlinks or files.",
            );
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") break;
          throw error;
        }
      }
      validated.push(path);
    }
    return validated;
  }

  private async findSpecCommit(
    branch: string,
    specId: string,
    generation: number,
  ) {
    const raw = await this.git.run([
      "log",
      "--format=%H%x00%P%x00%s",
      "refs/heads/" + branch,
      "--",
    ]);
    const found = raw
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.split("\0"))
      .filter(
        (parts) => parts.length === 3 && parts[2].startsWith(specId + ":"),
      )
      .map((parts) => ({
        hash: parts[0],
        parent: parts[1].split(" ")[0],
        subject: parts[2],
      }));
    const marked = found.filter((item) => {
      const match = /\[generation (\d+)\]$/.exec(item.subject);
      return match && Number(match[1]) === generation;
    });
    const unmarked = found.filter(
      (item) => !/\[generation \d+\]$/.test(item.subject),
    );
    const matching =
      marked.length > 0
        ? marked
        : generation <= 1 && unmarked.length === 1
          ? unmarked
          : [];
    if (matching.length > 1)
      throw new ContextoryError(
        "GIT_SPEC_COMMIT_AMBIGUOUS",
        "More than one commit claims this specification ID; inspect Git history before retrying.",
      );
    return matching[0];
  }

  async commitSpec(id: string, actor: Actor, operationId: string) {
    const spec = this.ledger.get(id);
    if (spec.kind !== "spec" || !spec.parentId)
      throw new ContextoryError("WRONG_KIND", "Expected a specification.");
    if (!(await this.workspaceIsGit()))
      return {
        status: "unavailable",
        error: "This project root is not an independent Git repository.",
        updatedAt: new Date().toISOString(),
      } satisfies GitState;
    const initialMilestone = this.ledger.get(spec.parentId);
    if (initialMilestone.kind !== "milestone")
      throw new ContextoryError("WRONG_KIND", "A spec needs a milestone.");
    if (!(initialMilestone.data.git as GitState | undefined)?.branch)
      await this.ensureMilestoneBranch(initialMilestone.id, actor);
    return withRepositoryGitLock(this.git, async () => {
      const milestone = this.ledger.get(spec.parentId!);
      if (milestone.kind !== "milestone")
        throw new ContextoryError("WRONG_KIND", "A spec needs a milestone.");
      const milestoneGit = milestone.data.git as GitState | undefined;
      if (!milestoneGit?.branch)
        throw new ContextoryError(
          "GIT_BRANCH_MISSING",
          "The owning milestone branch could not be recovered.",
        );
      const branch = milestoneGit.branch!;
      await this.switchClean(branch);
      const paths = await this.safePaths((spec.data.paths as string[]) ?? []);
      const staged = await this.git.run(["diff", "--cached", "--name-only"]);
      if (staged)
        throw new ContextoryError(
          "GIT_INDEX_NOT_CLEAN",
          "Commit or unstage existing index changes before Contextory records a specification commit.",
        );
      const generation = Number(spec.data.generation ?? 0);
      let commit = await this.findSpecCommit(branch, spec.id, generation);
      if (!commit) {
        if (paths.length)
          await this.git.run([
            "add",
            "-A",
            "--",
            ...paths.map((path) => ":(literal)" + path),
          ]);
        const parent = await this.git.head();
        const title = oneLine(spec.title).slice(0, 180);
        const subject =
          spec.id + ": " + title + " [generation " + generation + "]";
        await this.git.run(["commit", "--allow-empty", "-m", subject]);
        const hash = await this.git.head();
        const actualParent = await this.git.run([
          "rev-parse",
          "--verify",
          hash + "^",
        ]);
        if (actualParent !== parent)
          throw new ContextoryError(
            "GIT_PARENT_MISMATCH",
            "The specification commit parent changed unexpectedly.",
          );
        commit = { hash, parent, subject };
      }
      const pushed = await this.pushBranch(milestoneGit.remote, branch).catch(
        async (error) => {
          this.ledger.audit("git.spec_push_failed", spec.id, actor, {
            branch,
            commitSha: commit!.hash,
            parentSha: commit!.parent,
            remote: milestoneGit.remote,
            operationId,
            error: safeError(error),
          });
          this.ledger.onChange();
          throw error;
        },
      );
      const result: GitState = {
        ...(spec.data.git as GitState | undefined),
        status: pushed.status,
        branch,
        commitSha: commit.hash,
        commitParent: commit.parent,
        commitTitle: commit.subject,
        headSha: await this.branchHead(branch),
        remote: milestoneGit.remote,
        remoteSha: pushed.remoteSha,
        lastOperationId: operationId,
        updatedAt: new Date().toISOString(),
      };
      this.ledger.audit("git.spec_committed", spec.id, actor, {
        branch,
        commitSha: commit.hash,
        parentSha: commit.parent,
        remote: milestoneGit.remote,
        remoteSha: pushed.remoteSha,
        status: pushed.status,
        operationId,
      });
      this.ledger.onChange();
      return result;
    });
  }

  private async branchForTarget(target: Entity) {
    const metadata = target.data.git as GitState | undefined;
    if (!metadata?.branch)
      throw new ContextoryError(
        "GIT_BRANCH_MISSING",
        "Synchronize this request or milestone before recording readiness.",
      );
    return metadata;
  }

  private descendants(target: Entity) {
    const direct = this.ledger
      .list(target.id, Number.MAX_SAFE_INTEGER)
      .filter(
        (item) =>
          item.kind === (target.kind === "request" ? "milestone" : "spec"),
      );
    return direct;
  }

  private specsUnder(entity: Entity): Entity[] {
    if (entity.kind === "spec") return [entity];
    return this.descendants(entity).flatMap((child) => this.specsUnder(child));
  }

  private async cancelledMilestoneIsNoWork(
    request: Entity,
    milestone: Entity,
    requestHead: string,
  ) {
    if (milestone.kind !== "milestone" || milestone.state !== "cancelled")
      return false;
    const specs = this.descendants(milestone);
    if (specs.some((spec) => spec.state !== "cancelled" || spec.data.lease))
      return false;
    for (const spec of specs)
      if (
        this.ledger.db
          .prepare(
            "SELECT id FROM jobs WHERE state IN ('queued','running','cancelling') AND json_extract(data,'$.specId')=? LIMIT 1",
          )
          .get(spec.id)
      )
        return false;

    const requestGit = request.data.git as GitState | undefined;
    const milestoneGit = milestone.data.git as GitState | undefined;
    const branch = milestoneGit?.branch ?? branchFor(milestone);
    if (specs.length && (await this.branchCheckedOut(branch))) return false;
    const localHead = await this.ref("refs/heads/" + branch);
    const remote = milestoneGit?.remote ?? requestGit?.remote;
    const remoteHead = remote
      ? await this.remoteHead(remote, branch)
      : undefined;

    // Nonempty canceled scopes require complete ref/commit preservation.
    // Empty placeholders retain their existing no-unique-work behavior.
    if (specs.length && (!localHead || (remote && !remoteHead))) return false;
    if (remoteHead && remoteHead !== localHead) return false;
    const milestoneHead = localHead ?? remoteHead;
    if (milestoneHead && !(await this.git.ancestor(milestoneHead, requestHead)))
      return false;
    if (specs.length) {
      const commits = new Set<unknown>();
      for (const record of [milestone, ...specs]) {
        const git = record.data.git as GitState | undefined;
        for (const commit of [git?.headSha, git?.commitSha, git?.commitParent])
          if (commit !== undefined) commits.add(commit);
      }
      for (const spec of specs)
        for (const row of this.ledger.db
          .prepare(
            "SELECT data FROM audit WHERE entity_id=? AND type IN ('git.spec_committed','git.spec_push_failed')",
          )
          .all(spec.id)) {
          const data = JSON.parse(String(row.data)) as Record<string, unknown>;
          for (const commit of [data.commitSha, data.parentSha])
            if (commit !== undefined) commits.add(commit);
        }
      for (const commit of commits)
        if (
          typeof commit !== "string" ||
          !/^[a-f0-9]{40,64}$/.test(commit) ||
          !(await this.git.ancestor(commit, requestHead).catch(() => false))
        )
          return false;
    }
    return true;
  }

  private async assertChildrenComplete(target: Entity) {
    let children = this.descendants(target);
    if (target.kind === "request") {
      const requestGit = target.data.git as GitState | undefined;
      const requestHead = requestGit?.branch
        ? await this.branchHead(requestGit.branch)
        : undefined;
      if (requestHead) {
        const noWork = new Set<string>();
        for (const child of children)
          if (await this.cancelledMilestoneIsNoWork(target, child, requestHead))
            noWork.add(child.id);
        children = children.filter((child) => !noWork.has(child.id));
      }
    }
    if (!children.length || children.some((child) => !completed(child.state)))
      throw new ContextoryError(
        "GIT_CHILDREN_OPEN",
        "Complete required specifications and merge completed milestones before merging this ref. Only inactive, fully cancelled scopes with preserved Git work can be excluded; at least one verified completed milestone is required.",
      );
    if (
      target.kind === "request" &&
      children.some(
        (child) => !(child.data.git as GitState | undefined)?.mergeSha,
      )
    )
      throw new ContextoryError(
        "GIT_MILESTONE_UNMERGED",
        "Merge each completed milestone into its request branch first.",
      );
    const specs =
      target.kind === "milestone"
        ? children
        : children.flatMap((child) => this.specsUnder(child));
    for (const spec of specs)
      if (
        this.ledger.db
          .prepare(
            "SELECT id FROM entities WHERE parent_id=? AND kind='finding' AND state!='resolved' AND json_extract(data,'$.blocking')=1 LIMIT 1",
          )
          .get(spec.id)
      )
        throw new ContextoryError(
          "OPEN_FINDINGS",
          "Resolve all blocking findings before merging this ref.",
        );
    return children;
  }

  async status(id: string) {
    const entity = this.entity(id);
    const git = entity.data.git as GitState | undefined;
    if (!(await this.workspaceIsGit()))
      return { entity, git: git ?? { status: "unavailable" } };
    const branch = git?.branch;
    const headSha = branch ? await this.ref("refs/heads/" + branch) : undefined;
    const remoteSha =
      git?.remote && branch
        ? await this.remoteHead(git.remote, branch)
        : undefined;
    return {
      entity,
      git: {
        ...(git ?? { status: "uninitialized" }),
        actualBranch: await this.git.branch().catch(() => undefined),
        headSha,
        remoteSha,
        matchesExpectedHead: !git?.headSha || git.headSha === headSha,
      },
    };
  }

  async readiness(input: Input<"contextory_git_change">, actor: Actor) {
    const previous = this.ledger.db
      .prepare("SELECT signature,result FROM operations WHERE id=?")
      .get(input.operationId);
    if (previous) {
      if (
        previous.signature !==
        digest({ actor: actor.id, method: "git.readiness", args: input })
      )
        throw new ContextoryError(
          "OPERATION_CONFLICT",
          "Readiness operation input or actor changed.",
        );
      return JSON.parse(String(previous.result)) as Entity;
    }
    const target = this.entity(input.targetId!);
    if (!["request", "milestone"].includes(target.kind))
      throw new ContextoryError(
        "WRONG_KIND",
        "Readiness targets a request or milestone.",
      );
    if (target.revision !== input.expectedRevision)
      throw new ContextoryError(
        "REVISION_CONFLICT",
        "Read the target again before recording readiness.",
      );
    if (input.ready && actor.human)
      throw new ContextoryError(
        "AGENT_READINESS_REQUIRED",
        "A human approval does not replace the agent's own readiness confirmation.",
      );
    const git = await this.branchForTarget(target);
    const headSha = await this.branchHead(git.branch!);
    if (input.headSha !== headSha)
      throw new ContextoryError(
        "GIT_HEAD_CHANGED",
        "The branch moved; inspect current work before confirming readiness.",
      );
    if (input.ready) {
      await this.assertChildrenComplete(target);
      if (await this.trackedChanges())
        throw new ContextoryError(
          "GIT_DIRTY",
          "Commit or move tracked worktree changes before confirming merge readiness. Untracked files do not affect the branch head and are preserved.",
        );
      if (
        git.remote &&
        (await this.remoteHead(git.remote, git.branch!)) !== headSha
      )
        throw new ContextoryError(
          "GIT_SOURCE_NOT_PUSHED",
          "Push and verify the exact branch SHA before confirming merge readiness.",
        );
    }
    const readiness = {
      ready: input.ready!,
      actor: actor.id,
      provider: actor.provider,
      headSha,
      summary: input.summary!,
      time: new Date().toISOString(),
    };
    return this.ledger.transaction(
      input.operationId,
      actor,
      "git.readiness",
      input,
      () =>
        this.store(
          this.ledger.get(target.id),
          actor,
          {
            ...git,
            readiness,
            status: input.ready ? "ready-to-merge" : "more-work-required",
            headSha,
            updatedAt: new Date().toISOString(),
          },
          undefined,
          "git.readiness_recorded",
        ),
    );
  }

  private operationKey(operationId: string) {
    return "requestGit.operation." + operationId;
  }

  private async fetchAndFastForward(
    remote: string | undefined,
    branch: string,
  ) {
    const local = await this.branchHead(branch);
    if (!remote) return local;
    const remoteSha = await this.remoteHead(remote, branch);
    if (!remoteSha) return local;
    await this.fetchRemoteBranch(remote, branch);
    if (remoteSha === local) return local;
    if (await this.git.ancestor(local, remoteSha)) {
      await this.fastForwardBranch(branch, local, remoteSha, remote);
      return this.branchHead(branch);
    }
    if (await this.git.ancestor(remoteSha, local)) return local;
    throw new ContextoryError(
      "GIT_REMOTE_DIVERGED",
      "The target branch diverged from its remote. Reconcile both refs before merging.",
    );
  }

  private async findMerge(
    targetBranch: string,
    sourceHead: string,
    subject: string,
  ) {
    const merges = await this.findMerges(
      "refs/heads/" + targetBranch,
      sourceHead,
    );
    return merges.find(
      (merge) => merge.subject.toLowerCase() === subject.toLowerCase(),
    );
  }

  private async findMerges(targetRef: string, sourceHead: string) {
    const raw = await this.git.run([
      "log",
      "--merges",
      "--format=%H%x00%P%x00%s",
      targetRef,
    ]);
    const matches: Array<{ hash: string; parents: string[]; subject: string }> =
      [];
    for (const line of raw.split(/\r?\n/).filter(Boolean)) {
      const parts = line.split("\0");
      const parents = parts[1]?.split(" ") ?? [];
      if (parents.length === 2 && parents[1] === sourceHead)
        matches.push({ hash: parts[0], parents, subject: parts[2] ?? "" });
    }
    return matches;
  }

  private async mergeTreeMatches(mergeHash: string, parents: string[]) {
    if (parents.length !== 2) return false;
    try {
      const expectedTree = await this.git.run([
        "merge-tree",
        "--write-tree",
        parents[0],
        parents[1],
      ]);
      const actualTree = await this.git.run([
        "rev-parse",
        `${mergeHash}^{tree}`,
      ]);
      return expectedTree.split(/\s+/)[0] === actualTree;
    } catch (error) {
      if ((error as { exitCode?: number }).exitCode === 1) return false;
      throw error;
    }
  }

  private async hasPatchEquivalentCommits(
    destinationBranch: string,
    sourceHead: string,
    baseSha: string | undefined,
  ) {
    if (!baseSha) return false;
    const output = await this.git.run([
      "cherry",
      "refs/heads/" + destinationBranch,
      sourceHead,
      baseSha,
    ]);
    return output.split(/\r?\n/).some((line) => line.startsWith("- "));
  }

  private async journal(
    operationId: string,
    signature: string,
    state: GitOperation["state"],
    result?: unknown,
    error?: string,
  ) {
    const value: GitOperation = { signature, state, result, error };
    this.ledger.setMeta(this.operationKey(operationId), JSON.stringify(value));
    this.ledger.onChange();
    return value;
  }

  async merge(input: Input<"contextory_git_change">, actor: Actor) {
    const targetId = input.targetId!;
    const operationId = input.operationId;
    const signature = digest({
      actor: actor.id,
      action: input.action,
      targetId,
      expectedRevision: input.expectedRevision,
      headSha: input.headSha,
    });
    const previousRaw = this.ledger.meta(this.operationKey(operationId));
    if (previousRaw) {
      const previous = JSON.parse(previousRaw) as GitOperation;
      if (previous.signature !== signature)
        throw new ContextoryError(
          "OPERATION_CONFLICT",
          "operationId was already used for a different Git merge.",
        );
      if (previous.state === "complete") return previous.result;
    }
    if (!(await this.workspaceIsGit()))
      throw new ContextoryError(
        "GIT_REQUIRED",
        "Merging requires a Git repository.",
      );
    return withRepositoryGitLock(this.git, async () => {
      try {
        const target = this.ledger.get(targetId);
        const recoveredGit = target.data.git as GitState | undefined;
        if (recoveredGit?.lastOperationId === operationId) {
          const result = {
            target,
            branch: recoveredGit.mergedInto,
            sourceBranch: recoveredGit.branch,
            sourceHead: recoveredGit.headSha,
            mergeSha:
              target.kind === "milestone"
                ? recoveredGit.mergeSha
                : recoveredGit.baseMergeSha,
            remoteSha: recoveredGit.remoteSha,
            status: recoveredGit.status,
          };
          await this.journal(operationId, signature, "complete", result);
          return result;
        }
        if (!["request", "milestone"].includes(target.kind))
          throw new ContextoryError(
            "WRONG_KIND",
            "Merge targets a request or milestone.",
          );
        if (target.revision !== input.expectedRevision)
          throw new ContextoryError(
            "REVISION_CONFLICT",
            "Read the target again before merging.",
          );
        const sourceGit = await this.branchForTarget(target);
        const readiness = sourceGit.readiness;
        if (
          !readiness?.ready ||
          readiness.actor !== actor.id ||
          readiness.headSha !== input.headSha
        )
          throw new ContextoryError(
            "GIT_READINESS_REQUIRED",
            "Record a fresh ready=true confirmation for this exact branch head before merging.",
          );
        await this.assertChildrenComplete(target);
        await this.journal(operationId, signature, "running");
        const sourceBranch = sourceGit.branch!;
        const sourceHead = await this.branchHead(sourceBranch);
        if (sourceHead !== readiness.headSha)
          throw new ContextoryError(
            "GIT_HEAD_CHANGED",
            "The source branch moved after readiness; confirm again for its current head.",
          );
        const remote = sourceGit.remote;
        if (remote) {
          const sourceRemote = await this.remoteHead(remote, sourceBranch);
          if (sourceRemote !== sourceHead)
            throw new ContextoryError(
              "GIT_SOURCE_NOT_PUSHED",
              "Push and verify the exact source branch SHA before merging it.",
            );
        }
        let destination: Entity;
        let destinationBranch: string;
        if (target.kind === "milestone") {
          destination = this.ledger.get(target.parentId!);
          const parentGit = destination.data.git as GitState | undefined;
          if (!parentGit?.branch)
            throw new ContextoryError(
              "GIT_PARENT_BRANCH_MISSING",
              "Synchronize the owning request branch before merging a milestone.",
            );
          destinationBranch = parentGit.branch;
        } else {
          destination = target;
          destinationBranch = sourceGit.baseBranch!;
        }
        const destinationBefore = await this.branchHead(destinationBranch);
        let destinationRemoteHead: string | undefined;
        if (remote) {
          destinationRemoteHead = await this.remoteHead(
            remote,
            destinationBranch,
          );
          if (destinationRemoteHead) {
            await this.fetchRemoteBranch(remote, destinationBranch);
            if (
              destinationBefore !== destinationRemoteHead &&
              !(await this.git.ancestor(
                destinationBefore,
                destinationRemoteHead,
              )) &&
              !(await this.git.ancestor(
                destinationRemoteHead,
                destinationBefore,
              ))
            )
              throw new ContextoryError(
                "GIT_REMOTE_DIVERGED",
                "The destination branch diverged from its remote; inspect both histories before reconciling the merge.",
              );
          }
        }
        const subject =
          "Merge " +
          target.id +
          " into " +
          (target.kind === "milestone" ? destination.id : destinationBranch);
        const targetRefs = [
          "refs/heads/" + destinationBranch,
          ...(remote && destinationRemoteHead
            ? [`refs/remotes/${remote}/${destinationBranch}`]
            : []),
        ];
        const externalCandidates = new Map<
          string,
          { hash: string; parents: string[]; subject: string }
        >();
        for (const ref of targetRefs)
          for (const candidate of await this.findMerges(ref, sourceHead))
            externalCandidates.set(candidate.hash, candidate);
        const verifiedCandidates = [];
        for (const candidate of externalCandidates.values()) {
          if (
            sourceGit.baseSha &&
            !(await this.git.ancestor(sourceGit.baseSha, candidate.parents[0]))
          )
            continue;
          if (!(await this.mergeTreeMatches(candidate.hash, candidate.parents)))
            continue;
          const reachableLocally = await this.git.ancestor(
            candidate.hash,
            destinationBefore,
          );
          const reachableRemotely = Boolean(
            destinationRemoteHead &&
              (await this.git.ancestor(candidate.hash, destinationRemoteHead)),
          );
          if (reachableLocally || reachableRemotely)
            verifiedCandidates.push(candidate);
        }
        if (verifiedCandidates.length > 1)
          throw new ContextoryError(
            "GIT_MERGE_AMBIGUOUS",
            "More than one destination merge has the exact source head. Inspect the history before recording completion.",
          );
        let merge = verifiedCandidates[0];
        let destinationHead: string;
        let pushed: { status: string; remoteSha?: string };
        if (merge && destinationRemoteHead) {
          if (await this.git.ancestor(merge.hash, destinationRemoteHead)) {
            destinationHead = destinationRemoteHead;
            pushed = { status: "pushed", remoteSha: destinationRemoteHead };
            const localHead = await this.branchHead(destinationBranch);
            if (
              localHead !== destinationRemoteHead &&
              (await this.git.ancestor(localHead, destinationRemoteHead)) &&
              !(await this.branchCheckedOut(destinationBranch))
            ) {
              await this.git.run([
                "update-ref",
                `refs/heads/${destinationBranch}`,
                destinationRemoteHead,
                localHead,
              ]);
            }
          } else {
            await this.fetchAndFastForward(remote, destinationBranch);
            destinationHead = await this.branchHead(destinationBranch);
            pushed = await this.pushBranch(remote, destinationBranch);
          }
        } else if (merge) {
          pushed = await this.pushBranch(remote, destinationBranch);
          destinationHead = await this.branchHead(destinationBranch);
        } else {
          if (await this.trackedChanges())
            throw new ContextoryError(
              "GIT_DIRTY",
              "No verifiable merge exists yet. Commit or move tracked worktree changes before Contextory creates or switches to a merge. Untracked files are preserved unless one conflicts with a target path.",
            );
          await this.fetchAndFastForward(remote, destinationBranch);
          const currentDestinationHead =
            await this.branchHead(destinationBranch);
          if (await this.git.ancestor(sourceHead, currentDestinationHead))
            throw new ContextoryError(
              "GIT_MERGE_UNTRACKED",
              "The verified source is already included without an exact two-parent merge whose tree matches Git's merge result. Squash, rebase and ambiguous merges need manual inspection before completion.",
            );
          if (
            await this.hasPatchEquivalentCommits(
              destinationBranch,
              sourceHead,
              sourceGit.baseSha,
            )
          )
            throw new ContextoryError(
              "GIT_MERGE_UNTRACKED",
              "The destination contains patch-equivalent source commits, which may indicate a squash or rebase. Inspect the history before recording completion.",
            );
          await this.switchClean(destinationBranch);
          try {
            await this.git.run([
              "merge",
              "--no-ff",
              "--no-edit",
              "-m",
              subject,
              "refs/heads/" + sourceBranch,
            ]);
          } catch (error) {
            const status = await this.git.dirty().catch(() => "");
            if (status)
              await this.git.run(["merge", "--abort"]).catch(() => {});
            throw error;
          }
          const hash = await this.git.head();
          const parents = (
            await this.git.run(["rev-list", "--parents", "-n", "1", hash])
          )
            .split(" ")
            .slice(1);
          if (parents.length !== 2 || parents[1] !== sourceHead)
            throw new ContextoryError(
              "GIT_MERGE_MISMATCH",
              "The merge commit does not contain the verified source head.",
            );
          merge = {
            hash,
            parents,
            subject: await this.git.run(["show", "-s", "--format=%s", hash]),
          };
          if (!(await this.mergeTreeMatches(merge.hash, merge.parents)))
            throw new ContextoryError(
              "GIT_MERGE_MISMATCH",
              "The merge tree differs from Git's deterministic merge result; inspect the conflict resolution before recording completion.",
            );
          pushed = await this.pushBranch(remote, destinationBranch);
          destinationHead = await this.branchHead(destinationBranch);
        }
        if (!(await this.git.ancestor(merge.hash, destinationHead)))
          throw new ContextoryError(
            "GIT_MERGE_MISMATCH",
            "The recorded merge commit is not an ancestor of the destination head.",
          );
        const destinationLocalHead = await this.branchHead(destinationBranch);
        const mergedState =
          target.kind === "milestone"
            ? this.ledger
                .list(target.id, Number.MAX_SAFE_INTEGER)
                .some(
                  (child) =>
                    child.kind === "spec" &&
                    child.state === "completed_with_waivers",
                )
              ? "completed_with_waivers"
              : "completed"
            : this.specsUnder(target).some(
                  (spec) => spec.state === "completed_with_waivers",
                )
              ? "completed_with_waivers"
              : "completed";
        const targetGit = this.ledger.get(target.id).data.git as GitState;
        const completedTarget = await this.store(
          this.ledger.get(target.id),
          actor,
          {
            ...targetGit,
            status:
              pushed.status === "pushed" ? "merged-and-pushed" : "merged-local",
            headSha: sourceHead,
            ...(target.kind === "milestone"
              ? {
                  mergeSha: merge.hash,
                  mergedInto: destinationBranch,
                  remoteSha: pushed.remoteSha,
                }
              : {
                  baseMergeSha: merge.hash,
                  mergedInto: destinationBranch,
                  remoteSha: pushed.remoteSha,
                }),
            readiness,
            lastOperationId: operationId,
            updatedAt: new Date().toISOString(),
            error: undefined,
          },
          mergedState,
          target.kind === "milestone"
            ? "git.milestone_merged"
            : "git.request_merged",
        );
        if (target.kind === "milestone") {
          const currentDestination = this.ledger.get(destination.id);
          const destinationGit = currentDestination.data.git as GitState;
          await this.store(
            currentDestination,
            actor,
            {
              ...destinationGit,
              status: pushed.status,
              headSha: destinationLocalHead,
              remoteSha: pushed.remoteSha,
              updatedAt: new Date().toISOString(),
            },
            undefined,
            "git.request_branch_advanced",
          );
        }
        const result = {
          target: completedTarget,
          branch: destinationBranch,
          sourceBranch,
          sourceHead,
          mergeSha: merge.hash,
          parents: merge.parents,
          remoteSha: pushed.remoteSha,
          status: pushed.status,
        };
        await this.journal(operationId, signature, "complete", result);
        return result;
      } catch (error) {
        await this.journal(
          operationId,
          signature,
          "failed",
          undefined,
          safeError(error),
        );
        throw error;
      }
    });
  }

  async statusFor(id: string) {
    return this.status(id);
  }
}
