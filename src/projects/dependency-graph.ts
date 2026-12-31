import { lstat, readFile, realpath } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { isAbsolute, join, relative } from "node:path";
import { parse } from "smol-toml";
import type { CatalogData, Project } from "./lattix/model";

export interface DependencyGraph {
  nodes: { id: string; title: string }[];
  edges: {
    consumerId: string;
    providerId: string;
    evidence: { kind: "recorded" | "declared"; path: string; detail: string }[];
  }[];
  gaps: { projectId: string; detail: string }[];
  observedAt: string;
}
const pipKey = (s: string) => s.toLowerCase().replace(/[-_.]+/g, "-");
const repoKey = (s: string) =>
  s
    .replace(/^git\+/, "")
    .replace(/^git@([^:]+):/, "https://$1/")
    .replace(/^ssh:\/\/git@/, "https://")
    .replace(/[#?].*$/, "")
    .replace(/\.git\/?$/, "")
    .replace(/\/$/, "");
const key = (kind: string, name: string) =>
  kind +
  ":" +
  (kind === "pip" ? pipKey(name) : kind === "git" ? repoKey(name) : name);
const object = (value: unknown): Record<string, any> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};

/** Read only mapped locations; never run package managers or trust a matching display name. */
export async function dependencyGraph(
  data: CatalogData,
): Promise<DependencyGraph> {
  const graph: DependencyGraph = {
    nodes: data.projects.map((p) => ({ id: p.id, title: p.metadata.title })),
    edges: [],
    gaps: [],
    observedAt: new Date().toISOString(),
  };
  const providers = new Map<string, Set<string>>(),
    uses: {
      consumerId: string;
      kind: string;
      name: string;
      path: string;
      detail: string;
    }[] = [];
  const addProvider = (p: Project, kind: string, name: string) => {
    const k = key(kind, name),
      ids = providers.get(k) ?? new Set();
    ids.add(p.id);
    providers.set(k, ids);
  };
  const addUse = (
    p: Project,
    kind: string,
    name: string,
    path: string,
    detail: string,
  ) => uses.push({ consumerId: p.id, kind, name, path, detail });
  const edge = (
    consumerId: string,
    providerId: string,
    evidence: DependencyGraph["edges"][number]["evidence"][number],
  ) => {
    if (
      !graph.nodes.some((n) => n.id === consumerId) ||
      !graph.nodes.some((n) => n.id === providerId)
    )
      return;
    let found = graph.edges.find(
      (e) => e.consumerId === consumerId && e.providerId === providerId,
    );
    if (!found)
      graph.edges.push((found = { consumerId, providerId, evidence: [] }));
    if (
      !found.evidence.some(
        (e) =>
          e.path === evidence.path &&
          e.detail === evidence.detail &&
          e.kind === evidence.kind,
      )
    )
      found.evidence.push(evidence);
  };
  for (const d of data.dependencies)
    if (d.consumerId)
      edge(d.consumerId, d.providerId, {
        kind: "recorded",
        path: d.root,
        detail: d.id + (d.checkedAt ? " · " + d.checkedAt : ""),
      });
  for (const project of data.projects) {
    if (project.metadata.repository)
      addProvider(project, "git", project.metadata.repository.url);
    for (const s of project.metadata.install ?? [])
      addProvider(project, s.manager, s.manager === "git" ? s.url : s.name);
    for (const p of project.metadata.localPackages ?? [])
      if (["npm", "pip"].includes(p.manager))
        addProvider(project, p.manager, p.name);
    const targets = project.targets.filter(
      (t) => t.kind === "folder" && t.uri.startsWith("file:"),
    );
    if (!targets.length)
      graph.gaps.push({
        projectId: project.id,
        detail:
          "No mapped local folder; only retained relationships are available.",
      });
    for (const target of targets) {
      let root: string;
      try {
        root = await realpath(fileURLToPath(target.uri));
      } catch {
        graph.gaps.push({
          projectId: project.id,
          detail: "Mapped folder is unavailable: " + target.label,
        });
        continue;
      }
      const text = async (path: string) => {
        const full = join(root, path);
        let info;
        try {
          info = await lstat(full);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
          throw e;
        }
        const canonical = await realpath(full),
          rel = relative(root, canonical);
        if (
          info.isSymbolicLink() ||
          !info.isFile() ||
          info.size > 1024 * 1024 ||
          rel.startsWith("..") ||
          isAbsolute(rel)
        )
          throw Error(
            "Manifest is linked, outside its mapped root or larger than 1 MiB: " +
              path,
          );
        return readFile(full, "utf8");
      };
      // Local package declarations are bounded, explicit monorepo locations.
      const folders = [
        "",
        ...new Set(
          (project.metadata.localPackages ?? [])
            .map((p) => p.path)
            .filter((p) => p !== "."),
        ),
      ];
      let observed = false;
      for (const folder of folders)
        for (const manifest of [
          "package.json",
          "pyproject.toml",
          "requirements.txt",
          "requirements-dev.txt",
          ".gitmodules",
        ]) {
          const path = (folder ? folder + "/" : "") + manifest;
          try {
            const raw = await text(path);
            if (raw === undefined) continue;
            observed = true;
            if (manifest === "package.json") {
              const pkg = JSON.parse(raw);
              if (typeof pkg.name === "string")
                addProvider(project, "npm", pkg.name);
              for (const kind of [
                "dependencies",
                "devDependencies",
                "peerDependencies",
                "optionalDependencies",
              ])
                for (const [name, version] of Object.entries(
                  object(pkg[kind]),
                )) {
                  if (typeof version !== "string") continue;
                  const alias = /^npm:((?:@[^/]+\/)?[^@]+)@/.exec(version)?.[1];
                  addUse(
                    project,
                    "npm",
                    alias ?? name,
                    path,
                    kind + ": " + name + " " + version,
                  );
                  const git = /^(?:git\+)?(?:https:\/\/|ssh:\/\/|git@)/.test(
                    version,
                  )
                    ? version
                    : version.startsWith("github:")
                      ? "https://github.com/" + version.slice(7)
                      : undefined;
                  if (git)
                    addUse(project, "git", git, path, name + ": " + version);
                }
            } else if (manifest === "pyproject.toml") {
              const config = parse(raw) as any,
                pkg = object(config.project),
                poetry = object(object(config.tool).poetry);
              if (typeof (pkg.name ?? poetry.name) === "string")
                addProvider(project, "pip", pkg.name ?? poetry.name);
              const declarations = [
                ...(Array.isArray(pkg.dependencies) ? pkg.dependencies : []),
                ...Object.values(object(pkg["optional-dependencies"])).flatMap(
                  (v) => (Array.isArray(v) ? v : []),
                ),
              ];
              for (const declaration of declarations)
                if (typeof declaration === "string") {
                  const name = /^\s*([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(
                    declaration,
                  )?.[1];
                  if (name) addUse(project, "pip", name, path, declaration);
                }
              for (const [name, version] of Object.entries(
                object(poetry.dependencies),
              ))
                if (name !== "python")
                  addUse(
                    project,
                    "pip",
                    name,
                    path,
                    name + " " + JSON.stringify(version),
                  );
            } else if (manifest === ".gitmodules") {
              for (const match of raw.matchAll(/^\s*url\s*=\s*(\S+)\s*$/gm))
                addUse(project, "git", match[1], path, match[1]);
            } else
              for (const line of raw.split(/\r?\n/)) {
                const name =
                  /^\s*([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[|\s|[<>=!~;]|$)/.exec(
                    line,
                  )?.[1];
                if (name) addUse(project, "pip", name, path, line.trim());
                else if (line.trim() && !line.trim().startsWith("#"))
                  graph.gaps.push({
                    projectId: project.id,
                    detail:
                      path +
                      ": indirect or unsupported requirement: " +
                      line.slice(0, 160),
                  });
              }
          } catch (e) {
            graph.gaps.push({
              projectId: project.id,
              detail: path + ": " + (e as Error).message,
            });
          }
        }
      if (!observed)
        graph.gaps.push({
          projectId: project.id,
          detail:
            "No supported root or explicitly declared local-package manifests: " +
            target.label,
        });
    }
  }
  for (const use of uses) {
    const ids = [...(providers.get(key(use.kind, use.name)) ?? [])].filter(
      (id) => id !== use.consumerId,
    );
    if (ids.length === 1)
      edge(use.consumerId, ids[0], {
        kind: "declared",
        path: use.path,
        detail: use.detail,
      });
    else if (ids.length > 1)
      graph.gaps.push({
        projectId: use.consumerId,
        detail: "Ambiguous mapped provider for " + use.kind + ":" + use.name,
      });
  }
  graph.edges.sort((a, b) =>
    (a.consumerId + a.providerId).localeCompare(b.consumerId + b.providerId),
  );
  return graph;
}
