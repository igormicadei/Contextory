import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, realpath, rename, rm } from "node:fs/promises";
import path from "node:path";
import lockfile from "proper-lockfile";
import { gt, maxSatisfying, rcompare, valid, validRange } from "semver";
import type { Catalog } from "./catalog";
import {
  errorMessage,
  exists,
  inside,
  pathKey,
  run,
  smallText,
  targetFile,
} from "./host";
import { gitRef, localPath, sourceSchema } from "./model";
import type {
  ChangeEvidence,
  Dependency,
  GitRef,
  Project,
  Source,
} from "./model";
import { githubRepository } from "./releases";

type NpmScope = {
  command: string;
  prefix: string[];
  root: string;
  workspace: string[];
  declared?: string;
  save: string[];
};
type Candidate = { value: string; label: string; ref?: GitRef };
export type DependencyInput = {
  providerId: string;
  consumerId?: string;
  root: string;
  source: Source;
  interpreter?: string;
  destination?: string;
};
export type DependencyPlan = {
  input: DependencyInput;
  recordId: string;
  resource: string;
  installed?: string;
  declared?: string;
  chosen: Candidate;
  candidates: Candidate[];
  preserveRange: boolean;
  hasDefault: boolean;
};

async function json(file: string): Promise<Record<string, unknown>> {
  return JSON.parse(await smallText(file, 1024 * 1024));
}

function stringMap(value: unknown): Record<string, string> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, string>)
    : {};
}

async function npmScope(
  directory: string,
  name: string,
  node: string,
): Promise<NpmScope> {
  const manifest = await json(path.join(directory, "package.json"));
  let root = directory;
  for (
    let parent = path.dirname(directory);
    parent !== root && parent !== path.dirname(parent);
    parent = path.dirname(parent)
  ) {
    const ancestor = path.join(parent, "package.json");
    if (!(await exists(ancestor))) continue;
    const config = (await json(ancestor)).workspaces;
    const packages = Array.isArray(config)
      ? config
      : (config as { packages?: unknown } | undefined)?.packages;
    const relative = path.relative(parent, directory).split(path.sep).join("/");
    if (
      Array.isArray(packages) &&
      packages.some(
        (pattern) =>
          typeof pattern === "string" &&
          path.posix.matchesGlob(relative, pattern),
      )
    ) {
      root = parent;
      break;
    }
  }
  const kinds = [
    ["dependencies", ""],
    ["devDependencies", "--save-dev"],
    ["optionalDependencies", "--save-optional"],
    ["peerDependencies", "--save-peer"],
  ] as const;
  const entry = kinds.find(
    ([kind]) => typeof stringMap(manifest[kind])[name] === "string",
  );
  const behavior = {
    root,
    workspace:
      root === directory
        ? []
        : [
            "--workspace",
            "./" + path.relative(root, directory).split(path.sep).join("/"),
          ],
    declared: entry ? stringMap(manifest[entry[0]])[name] : undefined,
    save: entry?.[1] ? [entry[1]] : [],
  };
  if (process.platform !== "win32")
    return { ...behavior, command: "npm", prefix: [] };
  const locations = (process.env.Path ?? process.env.PATH ?? "").split(
    path.delimiter,
  );
  for (const location of locations) {
    const cli = path.join(
      location.replace(/^"|"$/g, ""),
      "node_modules",
      "npm",
      "bin",
      "npm-cli.js",
    );
    if (await exists(cli)) return { ...behavior, command: node, prefix: [cli] };
  }
  throw new Error(
    "Could not find npm’s CLI next to a Windows PATH entry. Install npm with Node.js and restart VS Code.",
  );
}

async function npmInstalled(
  directory: string,
  boundary: string,
  name: string,
): Promise<string | undefined> {
  for (let current = directory; ; current = path.dirname(current)) {
    const manifest = path.join(current, "node_modules", name, "package.json");
    if (await exists(manifest)) {
      const version = (await json(manifest)).version;
      return typeof version === "string" ? version : undefined;
    }
    if (current === boundary || current === path.dirname(current))
      return undefined;
  }
}

async function npmLocked(
  directory: string,
  boundary: string,
  name: string,
): Promise<string | undefined> {
  try {
    const lock = JSON.parse(
      await smallText(
        path.join(boundary, "package-lock.json"),
        8 * 1024 * 1024,
      ),
    );
    const prefix = path.relative(boundary, directory).split(path.sep).join("/");
    const scoped = lock.packages?.[prefix + "/node_modules/" + name];
    const version =
      scoped?.version ??
      lock.packages?.["node_modules/" + name]?.version ??
      lock.dependencies?.[name]?.version;
    return typeof version === "string" ? version : undefined;
  } catch {
    return undefined;
  }
}

async function pipInstalled(
  python: string,
  name: string,
  root: string,
): Promise<string | undefined> {
  const output = await run(
    python,
    ["-m", "pip", "list", "--format=json", "--disable-pip-version-check"],
    root,
    30_000,
  );
  const key = name.toLowerCase().replace(/[-_.]+/g, "-");
  const installed = JSON.parse(output) as { name: string; version: string }[];
  return installed.find(
    (item) => item.name.toLowerCase().replace(/[-_.]+/g, "-") === key,
  )?.version;
}

function sameSource(source: Source, recorded: Source): boolean {
  if (source.manager === "git")
    return recorded.manager === "git" && source.url === recorded.url;
  if (source.manager === "npm")
    return (
      recorded.manager === "npm" &&
      source.name === recorded.name &&
      source.registry === recorded.registry
    );
  return (
    recorded.manager === "pip" &&
    source.name.toLowerCase().replace(/[-_.]+/g, "-") ===
      recorded.name.toLowerCase().replace(/[-_.]+/g, "-") &&
    source.index === recorded.index
  );
}

function remoteRef(ref: GitRef): string {
  if (ref.kind === "commit") return ref.value;
  return (ref.kind === "branch" ? "refs/heads/" : "refs/tags/") + ref.value;
}

async function gitRemote(
  source: Extract<Source, { manager: "git" }>,
  root: string,
): Promise<{ head: GitRef; refs: Candidate[]; hashes: Map<string, string> }> {
  const output = await run(
    "git",
    [
      "ls-remote",
      "--symref",
      "--",
      source.url,
      "HEAD",
      "refs/heads/*",
      "refs/tags/*",
    ],
    root,
    30_000,
  );
  const hashes = new Map<string, string>();
  let defaultBranch: string | undefined;
  for (const line of output.split(/\r?\n/)) {
    const [left, ref] = line.split("\t");
    if (ref === "HEAD" && left?.startsWith("ref: refs/heads/"))
      defaultBranch = left.slice("ref: refs/heads/".length);
    else if (ref && /^[a-f0-9]{40,64}$/i.test(left)) hashes.set(ref, left);
  }
  const head =
    source.ref ??
    gitRef.parse(
      defaultBranch
        ? { kind: "branch", value: defaultBranch }
        : { kind: "commit", value: hashes.get("HEAD") },
    );
  const refs: Candidate[] = [];
  for (const [key, commit] of hashes) {
    if (!/^refs\/(heads|tags)\//.test(key) || key.endsWith("^{}")) continue;
    const kind = key.startsWith("refs/heads/") ? "branch" : "tag";
    const value = key.slice(kind === "branch" ? 11 : 10);
    const parsed = gitRef.safeParse({ kind, value });
    if (parsed.success)
      refs.push({
        value: hashes.get(key + "^{}") ?? commit,
        label: kind + ": " + value,
        ref: parsed.data,
      });
  }
  refs.sort((a, b) => {
    const left = valid(a.ref?.value),
      right = valid(b.ref?.value);
    return left && right
      ? rcompare(left, right)
      : a.label.localeCompare(b.label);
  });
  return { head, refs, hashes };
}

export class Dependencies {
  constructor(
    private readonly catalog: Catalog,
    private readonly node: () => string,
  ) {}

  async plan(
    raw: DependencyInput,
    version?: string,
    policy?: GitRef,
    allowNoDefault = false,
  ): Promise<DependencyPlan> {
    const root = await realpath(raw.root);
    const source = sourceSchema.parse(raw.source);
    const input = { ...raw, root, source };
    let resource: string;
    let installed: string | undefined;
    let declared: string | undefined;
    let candidates: Candidate[];
    let suggested: Candidate | undefined;
    let compatibleNpm: string | null = null;
    if (source.manager === "npm") {
      const npm = await npmScope(root, source.name, this.node());
      resource = "npm:" + pathKey(npm.root);
      installed = await npmInstalled(root, npm.root, source.name);
      declared = npm.declared;
      const registry = source.registry ? ["--registry", source.registry] : [];
      const info = JSON.parse(
        await run(
          npm.command,
          [
            ...npm.prefix,
            "view",
            source.name,
            "versions",
            "dist-tags",
            "--json",
            ...registry,
          ],
          npm.root,
          30_000,
        ),
      );
      const versions = (
        Array.isArray(info?.versions) ? info.versions : [info?.versions]
      )
        .filter(
          (value: unknown): value is string =>
            typeof value === "string" && Boolean(valid(value)),
        )
        .sort(rcompare);
      candidates = versions.map((value: string) => ({ label: value, value }));
      const channel =
        typeof info["dist-tags"]?.latest === "string" &&
        valid(info["dist-tags"].latest)
          ? info["dist-tags"].latest
          : undefined;
      const range = declared && validRange(declared);
      compatibleNpm = range ? maxSatisfying(versions, range) : null;
      const newer = (candidate: string) =>
        !installed || !valid(installed) || gt(candidate, installed);
      const latest =
        compatibleNpm && newer(compatibleNpm)
          ? compatibleNpm
          : channel && newer(channel)
            ? channel
            : (installed ?? compatibleNpm ?? channel);
      suggested = candidates.find((item) => item.value === latest);
      if (declared && !validRange(declared) && installed)
        suggested = candidates.find((item) => item.value === installed);
    } else if (source.manager === "pip") {
      if (!input.interpreter)
        throw new Error("Select the Python interpreter for this dependency.");
      const interpreter = await run(
        input.interpreter,
        ["-c", "import sys; print(sys.executable)"],
        root,
        10_000,
      );
      input.interpreter = interpreter;
      resource = "pip:" + pathKey(interpreter);
      installed = await pipInstalled(interpreter, source.name, root);
      const index = source.index ? ["--index-url", source.index] : [];
      const args = [
        "-m",
        "pip",
        "index",
        "versions",
        source.name,
        "--disable-pip-version-check",
        ...index,
      ];
      let versions: string[];
      try {
        versions = JSON.parse(
          await run(interpreter, [...args, "--json"], root, 30_000),
        ).versions;
      } catch {
        const output = await run(interpreter, args, root, 30_000);
        versions =
          /^Available versions:\s*(.*)$/m.exec(output)?.[1].split(/,\s*/) ?? [];
      }
      candidates = (versions ?? [])
        .filter((value) => /^[a-z0-9.!+_-]+$/i.test(value))
        .map((value) => ({ value, label: value }));
      suggested = candidates[0];
    } else {
      const destination = localPath.parse(input.destination);
      const folder = path.join(root, destination);
      resource = "git:" + pathKey(folder);
      if (await exists(folder)) {
        const checkout = await inside(root, destination);
        const checkoutRoot = await run(
          "git",
          ["rev-parse", "--show-toplevel"],
          checkout,
          15_000,
        );
        if (pathKey(checkout) !== pathKey(await realpath(checkoutRoot)))
          throw new Error("The clone destination is not its own checkout.");
        const remote = await run(
          "git",
          ["remote", "get-url", "origin"],
          checkout,
          15_000,
        );
        if (remote !== source.url)
          throw new Error("The destination has a different Git origin.");
        installed = await run("git", ["rev-parse", "HEAD"], checkout, 15_000);
      }
      const remote = await gitRemote(source, root);
      const ref = policy ? gitRef.parse(policy) : remote.head;
      const key = remoteRef(ref);
      const value =
        ref.kind === "commit"
          ? ref.value
          : (remote.hashes.get(key + "^{}") ?? remote.hashes.get(key));
      candidates = remote.refs;
      suggested = value
        ? { value, label: ref.kind + ": " + ref.value, ref }
        : undefined;
    }
    const current = await this.catalog.read();
    const match = current.dependencies.find(
      (item) =>
        item.providerId === raw.providerId &&
        item.resource === resource &&
        sameSource(item.source, source) &&
        pathKey(item.root) === pathKey(root),
    );
    const chosen = version
      ? candidates.find((item) => item.value === version)
      : (suggested ?? (allowNoDefault ? candidates[0] : undefined));
    if (!chosen)
      throw new Error(
        "No compatible default version is available. Use Versions to choose an explicit version.",
      );
    return {
      input,
      recordId: match?.id ?? randomUUID(),
      resource,
      installed,
      declared,
      chosen,
      candidates,
      preserveRange: chosen.value === compatibleNpm,
      hasDefault: Boolean(suggested),
    };
  }

  async apply(plan: DependencyPlan, provider?: Project): Promise<Dependency> {
    const { input } = plan;
    await mkdir(this.catalog.directory, { recursive: true });
    const key = createHash("sha256").update(plan.resource).digest("hex");
    const release = await lockfile.lock(
      path.join(this.catalog.directory, key),
      { realpath: false, stale: 30000 },
    );
    try {
      const checked = await this.plan(
        input,
        input.source.manager === "git" ? undefined : plan.chosen.value,
        plan.chosen.ref,
      );
      if (
        checked.installed !== plan.installed ||
        checked.declared !== plan.declared ||
        checked.chosen.value !== plan.chosen.value ||
        checked.resource !== plan.resource
      )
        throw new Error(
          "The target or available version changed. Review a new plan.",
        );
      const at = new Date().toISOString();
      const source: Source =
        input.source.manager === "git"
          ? { ...input.source, ref: checked.chosen.ref }
          : input.source;
      const record = await this.catalog.change((data) => {
        const dependency = data.dependencies.find(
          (item) => item.id === checked.recordId,
        );
        const item: Dependency = dependency ?? {
          ...input,
          source,
          id: checked.recordId,
          resource: checked.resource,
          installed: checked.installed,
          declared: checked.declared,
          status: "unknown",
          changes: [],
          operations: [],
        };
        if (!dependency) data.dependencies.push(item);
        for (const previous of item.operations)
          if (previous.result === "running") {
            previous.result = "failed";
            previous.error =
              "Interrupted. Reconciled with the current installed state.";
          }
        item.operations.push({
          at,
          from: checked.installed,
          requested: checked.chosen.value,
          result: "running",
        });
        if (item.operations.length > 50) item.operations.shift();
        return item;
      });
      let failure: string | undefined;
      try {
        await this.execute(checked, record.installed);
      } catch (error) {
        failure = errorMessage(error);
      }
      const observed = await this.observe(input).catch(() => undefined);
      if (!failure && observed?.installed !== checked.chosen.value)
        failure =
          "The target did not report the requested version after execution.";
      const latest = provider
        ? await this.changeEvidence(
            provider,
            input,
            checked.installed,
            observed?.installed,
          )
        : [];
      const result = await this.catalog.change((data) => {
        const item = data.dependencies.find((entry) => entry.id === record.id)!;
        Object.assign(item, {
          source: failure ? item.source : source,
          previous: checked.installed,
          installed: observed?.installed,
          declared: observed?.declared,
          locked: observed?.locked,
          available: failure ? undefined : checked.chosen.value,
          requiresRangeChange: false,
          checkedAt: at,
          status: failure ? "failed" : "current",
          changes: latest,
        });
        const operation = item.operations[item.operations.length - 1];
        Object.assign(operation, {
          to: observed?.installed,
          result: failure ? "failed" : "succeeded",
          error: failure,
        });
        return item;
      });
      if (failure) throw new Error(failure);
      return result;
    } finally {
      await release();
    }
  }

  private async observe(
    input: DependencyInput,
  ): Promise<{ installed?: string; locked?: string; declared?: string }> {
    const { root, source } = input;
    if (source.manager === "npm") {
      const npm = await npmScope(root, source.name, this.node());
      return {
        installed: await npmInstalled(root, npm.root, source.name),
        locked: await npmLocked(root, npm.root, source.name),
        declared: npm.declared,
      };
    }
    if (source.manager === "pip")
      return {
        installed: await pipInstalled(input.interpreter!, source.name, root),
      };
    if (
      !input.destination ||
      !(await exists(path.join(root, input.destination)))
    )
      return {};
    return {
      installed: await run(
        "git",
        ["rev-parse", "HEAD"],
        await inside(root, input.destination),
        15_000,
      ),
    };
  }

  private async execute(
    plan: DependencyPlan,
    lastRecorded?: string,
  ): Promise<void> {
    const { root, source } = plan.input;
    const chosen = plan.chosen.value;
    if (source.manager === "npm") {
      const npm = await npmScope(root, source.name, this.node());
      const registry = source.registry ? ["--registry", source.registry] : [];
      if (plan.preserveRange && plan.installed !== chosen) {
        await run(
          npm.command,
          [
            ...npm.prefix,
            "update",
            source.name,
            "--save=false",
            ...npm.workspace,
            ...registry,
          ],
          npm.root,
        );
      } else if (plan.installed !== chosen) {
        await run(
          npm.command,
          [
            ...npm.prefix,
            "install",
            "--save-exact",
            ...npm.workspace,
            ...registry,
            ...npm.save,
            source.name + "@" + chosen,
          ],
          npm.root,
        );
      }
    } else if (source.manager === "pip") {
      const index = source.index ? ["--index-url", source.index] : [];
      const constraint = (await exists(path.join(root, "constraints.txt")))
        ? ["--constraint", await inside(root, "constraints.txt")]
        : [];
      await run(
        plan.input.interpreter!,
        [
          "-m",
          "pip",
          "install",
          "--disable-pip-version-check",
          ...index,
          ...constraint,
          source.name + "==" + chosen,
        ],
        root,
      );
    } else {
      const destination = localPath.parse(plan.input.destination);
      const ref = gitRef.parse(plan.chosen.ref);
      const parent = await inside(root, path.dirname(destination));
      const checkout = path.join(parent, path.basename(destination));
      const updating = await exists(checkout);
      const temporary = updating
        ? undefined
        : await mkdtemp(path.join(parent, ".lattix-clone-"));
      const working = temporary ? path.join(temporary, "repository") : checkout;
      try {
        if (temporary)
          await run(
            "git",
            ["clone", "--no-checkout", "--", source.url, working],
            parent,
          );
        if (updating && (await run("git", ["status", "--porcelain"], working)))
          throw new Error("The checkout has uncommitted changes.");
        await run("git", ["fetch", "--", "origin", remoteRef(ref)], working);
        const commit = await run(
          "git",
          ["rev-parse", "FETCH_HEAD^{commit}"],
          working,
        );
        if (commit !== chosen)
          throw new Error(
            "The upstream Git reference changed. Refresh the plan.",
          );
        if (ref.kind === "branch") {
          if (updating) {
            const branch = await run(
              "git",
              ["branch", "--show-current"],
              working,
            );
            if (branch !== ref.value)
              throw new Error(
                "The checkout is on a different branch. Switch the checkout before applying this update.",
              );
            await run("git", ["merge", "--ff-only", commit], working);
          } else
            await run(
              "git",
              ["checkout", "-b", ref.value, commit],
              working,
            ).catch(async () => {
              if (
                (await run("git", ["branch", "--show-current"], working)) !==
                ref.value
              )
                throw new Error("The desired branch could not be checked out.");
              await run("git", ["reset", "--hard", commit], working);
            });
        } else {
          if (updating && plan.installed !== lastRecorded) {
            throw new Error(
              "The checkout differs from the last recorded commit. Review the checkout before changing its pin.",
            );
          }
          await run("git", ["checkout", "--detach", commit], working);
        }
        if (temporary) {
          if (await exists(checkout))
            throw new Error(
              "The clone destination appeared during installation.",
            );
          await rename(working, checkout);
        }
      } finally {
        if (temporary) await rm(temporary, { recursive: true, force: true });
      }
    }
  }

  async refresh(
    record: Dependency,
    beforeWrite?: () => Promise<void>,
  ): Promise<void> {
    await beforeWrite?.();
    const checkedAt = new Date().toISOString();
    let status: Dependency["status"] = "unknown";
    let available: string | undefined;
    let requiresRangeChange = false;
    let observed: Awaited<ReturnType<Dependencies["observe"]>> | undefined;
    try {
      observed = await this.observe(record);
      const plan = await this.plan(record);
      available = plan.chosen.value;
      if (observed.installed === available) status = "current";
      else if (
        observed.installed &&
        (record.source.manager === "git" ||
          (record.source.manager === "npm" &&
            valid(observed.installed) &&
            rcompare(available, observed.installed) < 0) ||
          (record.source.manager === "pip" &&
            plan.candidates.findIndex(
              (candidate) => candidate.value === observed!.installed,
            ) > 0))
      ) {
        status = "available";
        requiresRangeChange =
          record.source.manager === "npm" &&
          Boolean(plan.declared && !plan.preserveRange);
      }
    } catch {
      /* An offline or unavailable target keeps a distinct status. */
    }
    await this.catalog.change(async (data) => {
      await beforeWrite?.();
      const item = data.dependencies.find(
        (candidate) => candidate.id === record.id,
      );
      if (
        item &&
        item.operations.at(-1)?.result !== "running" &&
        item.checkedAt === record.checkedAt
      ) {
        if (observed) Object.assign(item, observed);
        Object.assign(item, {
          status,
          available,
          requiresRangeChange,
          checkedAt,
        });
      }
    });
  }

  private async changeEvidence(
    provider: Project,
    input: DependencyInput,
    from?: string,
    to?: string,
  ): Promise<ChangeEvidence[]> {
    const evidence: ChangeEvidence[] = [];
    const repository = githubRepository(
      provider.metadata.repository?.url ??
        (input.source.manager === "git" ? input.source.url : ""),
    );
    if (repository)
      evidence.push({
        label: "Upstream releases",
        url: "https://github.com/" + repository + "/releases",
      });
    const source = input.source;
    if (source.manager === "npm" && to) {
      evidence.push({
        label: "npm " + to,
        url:
          "https://www.npmjs.com/package/" +
          source.name +
          "/v/" +
          encodeURIComponent(to),
      });
      if (repository) {
        try {
          const npm = await npmScope(input.root, source.name, this.node());
          const revision = async (version: string) =>
            await run(
              npm.command,
              [
                ...npm.prefix,
                "view",
                source.name + "@" + version,
                "gitHead",
                ...(source.registry ? ["--registry", source.registry] : []),
              ],
              npm.root,
              10000,
            );
          const [current, previous] = await Promise.all([
            revision(to),
            from && from !== to ? revision(from) : "",
          ]);
          if (/^[a-f0-9]{40}$/i.test(current)) {
            evidence.push({
              label: "Package Git commit",
              url: repository + "/commit/" + current,
            });
            if (/^[a-f0-9]{40}$/i.test(previous))
              evidence.push({
                label: "Compare upstream commits",
                url: repository + "/compare/" + previous + "..." + current,
              });
          }
        } catch {
          /* A package can omit Git provenance. */
        }
      }
    }
    if (source.manager === "pip" && to && !source.index) {
      evidence.push({
        label: "PyPI " + to,
        url:
          "https://pypi.org/project/" +
          source.name +
          "/" +
          encodeURIComponent(to) +
          "/",
      });
    }
    if (source.manager === "git" && to) {
      if (repository)
        evidence.push({
          label: "Source commit",
          url: repository + "/commit/" + to,
        });
      if (from && from !== to) {
        if (repository)
          evidence.push({
            label: "Compare commits",
            url: repository + "/compare/" + from + "..." + to,
          });
        const excerpt = await run(
          "git",
          ["log", "--max-count=30", "--oneline", from + ".." + to],
          path.join(input.root, input.destination!),
          10_000,
        ).catch(() => "");
        if (excerpt) evidence.push({ label: "Git history", excerpt });
      }
    }
    const changelog = provider.metadata.changelog;
    if (changelog?.startsWith("https://"))
      evidence.push({ label: "Changelog", url: changelog });
    const folder = provider.targets.find((item) => item.kind === "folder");
    if (folder && !changelog?.startsWith("https://"))
      for (const name of changelog
        ? [changelog]
        : ["CHANGELOG.md", "CHANGES.md", "HISTORY.md"]) {
        try {
          const notes = await smallText(
            await inside(targetFile(folder), name),
            256_000,
          );
          const sections = notes.split(/(?=^#{1,4}\s)/m);
          const selected =
            to &&
            sections.find((section) => section.split("\n", 1)[0].includes(to));
          evidence.push({
            label: selected ? "Changelog — " + to : "Changelog excerpt",
            excerpt: (selected || notes).slice(0, 4000),
          });
          break;
        } catch {
          /* Changelog is optional and can be larger than the preview limit. */
        }
      }
    return evidence;
  }
}
