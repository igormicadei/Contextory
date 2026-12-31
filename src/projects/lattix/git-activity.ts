import { realpath } from "node:fs/promises";
import path from "node:path";
import { projectStorageLocations } from "./folder-size";
import { pathKey, run } from "./host";
import { t } from "./i18n";
import type { Target } from "./model";

const fieldSeparator = "\x1f";
const maximumGraphCommits = 2000;

export type GitCommit = {
  hash: string;
  parents: string[];
  refs: string[];
  subject: string;
  date: string;
  author: string;
};
export type GitRef = {
  name: string;
  hash: string;
  date?: string;
  subject?: string;
};
export type GitRemote = {
  name: string;
  fetchUrl?: string;
  pushUrl?: string;
  head?: GitRef;
};
export type GitStash = { name: string; hash: string; subject: string };
export type GitWorktree = {
  path: string;
  head: string;
  branch?: string;
  detached: boolean;
  main: boolean;
  available: boolean;
};
export type GitRepositoryChoice = { root: string; label: string };
export type GitActivitySnapshot = {
  root: string;
  current: string;
  worktrees: GitWorktree[];
  remotes: GitRemote[];
  branches: { local: GitRef[]; remote: GitRef[] };
  tags: GitRef[];
  stashes: GitStash[];
  commits: GitCommit[];
  graphFocus?: string;
  graphMode: "worktree" | "reference";
};
export type GitActivityWorkspace = {
  repositories: GitRepositoryChoice[];
  message?: string;
};
export type GitActivityViewState = {
  repositories: GitRepositoryChoice[];
  selectedRepository?: string;
  snapshot?: GitActivitySnapshot;
  message?: string;
  error?: string;
  loading?: boolean;
};
export type GitActivityViewAction =
  | { type: "ready" | "refresh" }
  | { type: "select-repository"; path: string }
  | { type: "select-worktree"; path: string }
  | { type: "focus-commit"; hash: string };
export type GitActivityViewMessage =
  | { type: "state"; state: GitActivityViewState }
  | GitActivityViewAction;

const git = (args: string[], cwd: string, timeout = 10_000) =>
  run("git", args, cwd, timeout);

function cleanText(value: string, maximum = 240): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maximum);
}

function remoteUrl(value: string): string {
  return value
    .replace(/^([a-z][a-z\d+.-]*:\/\/)[^/@\s]*@/i, "$1[redacted]@")
    .replace(/^([^/@\s]+)@([^:\s/]+):/i, "[redacted]@$2:")
    .replace(
      /([?&](?:access[_-]?token|token|password|passwd|secret|client[_-]?secret|api[_-]?key|key|auth|signature|sig|credential)=)[^&#\s]*/gi,
      "$1[redacted]",
    );
}

function parseCommit(line: string): GitCommit | undefined {
  const [hash, parents = "", refs = "", subject = "", date = "", author = ""] =
    line.split(fieldSeparator);
  if (!/^[0-9a-f]{40,64}$/i.test(hash)) return;
  return {
    hash,
    parents: parents ? parents.split(" ").filter(Boolean) : [],
    refs: refs
      .split(",")
      .map((value) => cleanText(value))
      .filter(Boolean),
    subject: cleanText(subject, 300) || "(no commit message)",
    date: cleanText(date, 80),
    author: cleanText(author, 120),
  };
}

function parseWorktrees(output: string): GitWorktree[] {
  const worktrees: GitWorktree[] = [];
  const mainRoot = output
    .split("\0")
    .find((item) => item.startsWith("worktree "))
    ?.slice("worktree ".length);
  let record: string[] = [];
  const finish = () => {
    if (!record.length) return;
    const value = (name: string) =>
      record
        .find((item) => item.startsWith(name + " "))
        ?.slice(name.length + 1);
    const root = value("worktree");
    const rawHead = value("HEAD") ?? "";
    const head =
      /^[0-9a-f]{40,64}$/i.test(rawHead) && !/^0+$/.test(rawHead)
        ? rawHead
        : "";
    if (!root) {
      record = [];
      return;
    }
    const branch = value("branch");
    worktrees.push({
      path: path.resolve(root),
      head,
      branch: branch?.replace(/^refs\/heads\//, ""),
      detached: record.includes("detached"),
      main: Boolean(mainRoot && pathKey(root) === pathKey(mainRoot)),
      available: true,
    });
    record = [];
  };
  for (const field of output.split("\0")) {
    if (!field) finish();
    else record.push(field);
  }
  finish();
  worktrees.sort(
    (left, right) =>
      Number(right.main) - Number(left.main) ||
      left.path.localeCompare(right.path),
  );
  return worktrees;
}

function refs(output: string): GitRef[] {
  return output.split("\n").flatMap((line) => {
    const [name = "", hash = "", peeled = "", subject = "", date = ""] =
      line.split("\0");
    const target = peeled || hash;
    if (!name || !/^[0-9a-f]{40,64}$/i.test(target)) return [];
    return [
      {
        name,
        hash: target,
        subject: cleanText(subject, 200),
        date: cleanText(date, 80),
      },
    ];
  });
}

async function repositoryRoot(folder: string): Promise<string | undefined> {
  const resolved = await realpath(folder).catch(() => undefined);
  if (!resolved) return;
  const top = await git(["rev-parse", "--show-toplevel"], resolved).catch(
    () => undefined,
  );
  if (!top) return;
  return realpath(top).catch(() => undefined);
}

export async function discoverGitActivity(
  target: Target,
): Promise<GitActivityWorkspace> {
  const locations = await projectStorageLocations(
    target,
    new AbortController().signal,
  );
  const roots = new Map<string, GitRepositoryChoice>();
  for (const location of locations) {
    if (!location.root) continue;
    const root = await repositoryRoot(location.root);
    if (!root) continue;
    const worktreesOutput = await git(
      ["worktree", "list", "--porcelain", "-z"],
      root,
    );
    const mainRoot =
      parseWorktrees(worktreesOutput).find((item) => item.main)?.path ?? root;
    const commonDir = await git(["rev-parse", "--git-common-dir"], root).then(
      (value) => path.resolve(root, value),
    );
    const key = pathKey(await realpath(commonDir).catch(() => commonDir));
    if (!roots.has(key))
      roots.set(key, {
        root: mainRoot,
        label: path.basename(mainRoot) || mainRoot,
      });
  }
  const repositories = [...roots.values()];
  if (!repositories.length)
    return {
      repositories,
      message: t("This project has no accessible local Git repository."),
    };
  return { repositories };
}

export async function readGitActivity(
  repository: string,
  worktreePath?: string,
  focusHash?: string,
): Promise<GitActivitySnapshot> {
  const root = await repositoryRoot(repository);
  if (!root)
    throw new Error(t("The selected Git repository is no longer available."));
  const worktreesOutput = await git(
    ["worktree", "list", "--porcelain", "-z"],
    root,
  );
  const parsedWorktrees = parseWorktrees(worktreesOutput);
  const worktrees: GitWorktree[] = [];
  for (const item of parsedWorktrees) {
    const resolved = await realpath(item.path).catch(() => undefined);
    worktrees.push({ ...item, available: Boolean(resolved) });
  }
  const selectedPath = worktreePath
    ? await realpath(worktreePath).catch(() => undefined)
    : undefined;
  const selected = selectedPath
    ? worktrees.find(
        (item) =>
          item.available && pathKey(item.path) === pathKey(selectedPath),
      )
    : worktrees.find((item) => item.available && item.main);
  if (!selected)
    throw new Error(
      t(
        "That worktree is no longer available. Refresh Git Activity and try again.",
      ),
    );

  const remoteOutput = await git(["remote", "-v"], root).catch(() => "");
  const remoteMap = new Map<string, GitRemote>();
  for (const line of remoteOutput.split("\n")) {
    const match = /^([^\t]+)\t(.+) \((fetch|push)\)$/.exec(line);
    if (!match) continue;
    const remote = remoteMap.get(match[1]) ?? {
      name: cleanText(match[1], 120),
    };
    if (match[3] === "fetch")
      remote.fetchUrl = remoteUrl(cleanText(match[2], 500));
    else remote.pushUrl = remoteUrl(cleanText(match[2], 500));
    remoteMap.set(match[1], remote);
  }

  const refsOutput = await git(
    [
      "for-each-ref",
      "--format=%(refname)%00%(objectname)%00%(*objectname)%00%(subject)%00%(creatordate:iso-strict)",
      "refs/heads",
      "refs/remotes",
      "refs/tags",
    ],
    root,
  );
  const allRefs = refs(refsOutput);
  const localBranches = allRefs
    .filter((item) => item.name.startsWith("refs/heads/"))
    .map((item) => ({ ...item, name: item.name.slice(11) }));
  const remoteBranches = allRefs
    .filter(
      (item) =>
        item.name.startsWith("refs/remotes/") && !item.name.endsWith("/HEAD"),
    )
    .map((item) => ({ ...item, name: item.name.slice(13) }));
  const tags = allRefs
    .filter((item) => item.name.startsWith("refs/tags/"))
    .map((item) => ({ ...item, name: item.name.slice(10) }));
  for (const remote of remoteMap.values()) {
    const symbolic = await git(
      ["symbolic-ref", "-q", "refs/remotes/" + remote.name + "/HEAD"],
      root,
    ).catch(() => undefined);
    const headName = symbolic?.replace(/^refs\/remotes\//, "");
    remote.head = headName
      ? remoteBranches.find((item) => item.name === headName)
      : undefined;
  }

  const stashOutput = await git(
    ["stash", "list", "--format=%H%x1f%gd%x1f%gs"],
    root,
  ).catch(() => "");
  const stashes = stashOutput.split("\n").flatMap((line) => {
    const [hash = "", name = "", subject = ""] = line.split(fieldSeparator);
    return /^[0-9a-f]{40,64}$/i.test(hash)
      ? [{ name: cleanText(name, 80), hash, subject: cleanText(subject, 240) }]
      : [];
  });

  const graph = (limit: number) => {
    const args = [
      "log",
      "--all",
      "--reflog",
      "--topo-order",
      "--decorate=short",
      "--no-color",
      "--max-count=" + limit,
      "--format=%H%x1f%P%x1f%D%x1f%s%x1f%cI%x1f%an",
    ];
    if (selected.head) args.push(selected.head);
    return git(args, selected.path).catch((error) => {
      if (!selected.head) return "";
      throw error;
    });
  };
  const anchor =
    focusHash && /^[0-9a-f]{40,64}$/i.test(focusHash)
      ? focusHash
      : selected.head;
  let commits = (await graph(maximumGraphCommits))
    .split("\n")
    .map(parseCommit)
    .filter((item): item is GitCommit => Boolean(item));
  let graphMode: GitActivitySnapshot["graphMode"] = "worktree";
  if (focusHash && !commits.some((commit) => commit.hash === anchor)) {
    commits = (
      await git(
        [
          "log",
          "--topo-order",
          "--decorate=short",
          "--no-color",
          "--max-count=600",
          "--format=%H%x1f%P%x1f%D%x1f%s%x1f%cI%x1f%an",
          focusHash,
        ],
        selected.path,
      )
    )
      .split("\n")
      .map(parseCommit)
      .filter((item): item is GitCommit => Boolean(item));
    graphMode = "reference";
  }

  return {
    root,
    current: selected.path,
    worktrees,
    remotes: [...remoteMap.values()],
    branches: { local: localBranches, remote: remoteBranches },
    tags,
    stashes,
    commits,
    graphFocus: focusHash,
    graphMode,
  };
}

export class GitActivityController {
  private repositories: GitRepositoryChoice[] = [];
  private repository?: string;
  private snapshot?: GitActivitySnapshot;
  private message?: string;
  private error?: string;
  private loading = false;
  private sequence = 0;

  constructor(private readonly target: Target) {}

  state(): GitActivityViewState {
    return {
      repositories: this.repositories,
      selectedRepository: this.repository,
      snapshot: this.snapshot,
      message: this.message,
      error: this.error,
      loading: this.loading,
    };
  }

  async handle(action: GitActivityViewAction): Promise<GitActivityViewState> {
    if (action.type === "ready" || action.type === "refresh")
      return this.refresh();
    if (action.type === "select-repository") {
      const repository = this.repositories.find(
        (item) => pathKey(item.root) === pathKey(action.path),
      );
      if (repository) await this.load(repository.root);
      return this.state();
    }
    if (action.type === "select-worktree") {
      const worktree = this.snapshot?.worktrees.find(
        (item) => item.available && pathKey(item.path) === pathKey(action.path),
      );
      if (worktree && this.repository)
        await this.load(this.repository, worktree.path);
      return this.state();
    }
    if (action.type !== "focus-commit") return this.state();
    if (this.repository && this.snapshot)
      await this.load(this.repository, this.snapshot.current, action.hash);
    return this.state();
  }

  private async refresh(): Promise<GitActivityViewState> {
    const sequence = ++this.sequence;
    this.loading = true;
    this.error = undefined;
    this.message = undefined;
    try {
      const result = await discoverGitActivity(this.target);
      if (sequence !== this.sequence) return this.state();
      this.repositories = result.repositories;
      if (!this.repositories.length) {
        this.repository = undefined;
        this.snapshot = undefined;
        this.loading = false;
        this.message = result.message;
        return this.state();
      }
      const selected =
        this.repositories.find(
          (item) => pathKey(item.root) === pathKey(this.repository ?? ""),
        ) ?? this.repositories[0];
      return await this.load(selected.root);
    } catch (error) {
      if (sequence === this.sequence) {
        this.snapshot = undefined;
        this.loading = false;
        this.error = error instanceof Error ? error.message : String(error);
      }
      return this.state();
    }
  }

  private async load(
    repository: string,
    worktree?: string,
    focusHash?: string,
  ): Promise<GitActivityViewState> {
    const sequence = ++this.sequence;
    const changed =
      !this.repository ||
      pathKey(this.repository) !== pathKey(repository) ||
      Boolean(
        worktree &&
          this.snapshot &&
          pathKey(this.snapshot.current) !== pathKey(worktree),
      );
    this.repository = repository;
    if (changed) this.snapshot = undefined;
    this.loading = true;
    this.error = undefined;
    this.message = undefined;
    try {
      const snapshot = await readGitActivity(repository, worktree, focusHash);
      if (sequence !== this.sequence) return this.state();
      this.snapshot = snapshot;
      this.repository = repository;
      this.loading = false;
      return this.state();
    } catch (error) {
      if (sequence === this.sequence) {
        this.snapshot = undefined;
        this.loading = false;
        this.error = error instanceof Error ? error.message : String(error);
      }
      return this.state();
    }
  }
}
