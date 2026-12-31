import { readdir } from "node:fs/promises";
import path from "node:path";
import { inside, smallText } from "./host";
import { httpsUrl, localPackageSchema, versionValue } from "./model";
import type { Metadata } from "./model";
import { readProjectSources } from "./project-sources";
import type { ProjectSources } from "./project-sources";

type LocalPackage = NonNullable<Metadata["localPackages"]>[number];
type Document = NonNullable<Metadata["documentation"]>[number];
type Link = NonNullable<Metadata["links"]>[number];
type Manifest = {
  file: string;
  manager: "npm" | "pip" | "cargo" | "go";
  language: string;
  name: unknown;
  version: unknown;
  links: Record<string, unknown>;
  private?: boolean;
};
type SourceText = { path: string; text: string };
export type ProjectFacts = {
  version?: string;
  localPackages: LocalPackage[];
  documentation: Document[];
  links: Link[];
  changelog?: string;
  sources: SourceText[];
};

const standardFolders = [".", "typescript", "javascript", "python", "js"];
const sourcePaths = [
  "README.md",
  "README",
  "docs/index.md",
  "docs/README.md",
  "CHANGELOG.md",
  "Cargo.toml",
  "go.mod",
  "src/index.ts",
  "src/extension.ts",
  "src/main.py",
  "main.py",
  "AGENTS.md",
];
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const version = (value: unknown) => versionValue.safeParse(value).data;
const relative = (folder: string, file: string) =>
  folder === "." ? file : folder + "/" + file;

async function read(root: string, file: string): Promise<string | undefined> {
  return inside(root, file)
    .then((safe) => smallText(safe, 64_000))
    .catch(() => undefined);
}

async function manifests(
  root: string,
  folders: string[],
  cache?: Map<string, string>,
): Promise<Manifest[]> {
  const formats = [
    ["npm", "package.json", "JavaScript / TypeScript"],
    ["pip", "pyproject.toml", "Python"],
    ["cargo", "Cargo.toml", "Rust"],
    ["go", "go.mod", "Go"],
  ] as const;
  const results = await Promise.all(
    folders.flatMap((folder) =>
      formats.map(async ([manager, manifest, language]) => {
        const file = relative(folder, manifest);
        const text = await read(root, file);
        if (!text) return;
        cache?.set(file, text);
        try {
          if (manager === "npm") {
            const data = object(JSON.parse(text));
            return {
              file,
              manager,
              language,
              name: data.name,
              version: data.version,
              private: data.private === true,
              links: {
                Documentation: data.homepage,
                Issues: object(data.bugs).url ?? data.bugs,
              },
            };
          }
          if (manager === "go")
            return {
              file,
              manager,
              language,
              name: /^module\s+([^\s]+)\s*$/m.exec(text)?.[1],
              version: undefined,
              links: {},
            };
          const { parse } = await import("smol-toml");
          const data = object(
            parse(text)[manager === "pip" ? "project" : "package"],
          );
          return {
            file,
            manager,
            language,
            name: data.name,
            version: data.version,
            links:
              manager === "pip"
                ? object(data.urls)
                : { Documentation: data.documentation ?? data.homepage },
          };
        } catch {
          return undefined;
        }
      }),
    ),
  );
  return results.filter((item) => item !== undefined);
}

function observedVersion(entries: Manifest[]): string | undefined {
  const unique = (items: Manifest[]) => [
    ...new Set(items.map((item) => version(item.version)).filter(Boolean)),
  ];
  const root = unique(entries.filter((item) => !item.file.includes("/")));
  const candidates = root.length ? root : unique(entries);
  return candidates.length === 1 ? candidates[0] : undefined;
}

export async function projectVersion(
  root: string,
): Promise<string | undefined> {
  const [main, plain, text] = await Promise.all([
    manifests(root, ["."]),
    read(root, "VERSION"),
    read(root, "VERSION.txt"),
  ]);
  return main.some((entry) => version(entry.version))
    ? observedVersion(main)
    : (declaredVersion(plain, text) ??
        observedVersion(await manifests(root, standardFolders.slice(1))));
}

function declaredVersion(...files: (string | undefined)[]): string | undefined {
  const versions = new Set(
    files
      .map((file) => file?.trim())
      .filter(
        (value): value is string =>
          !!value && /^v?\d/i.test(value) && !!version(value),
      ),
  );
  return versions.size === 1 ? [...versions][0] : undefined;
}

function verifiedArtifact(
  entries: string[],
  item: LocalPackage,
): string | undefined {
  if (!item.version) return;
  const npm =
    item.name.replace(/^@/, "").replace("/", "-") + "-" + item.version + ".tgz";
  const wheel = item.name.replace(/[-.]/g, "_") + "-" + item.version + "-";
  const file =
    item.manager === "npm"
      ? entries.find((name) => name === npm)
      : item.manager === "pip"
        ? entries.find(
            (name) => name.startsWith(wheel) && name.endsWith(".whl"),
          )
        : undefined;
  return file ? "dist/" + file : undefined;
}

export async function readProjectFacts(
  root: string,
  projectSources?: ProjectSources,
): Promise<ProjectFacts> {
  projectSources ??= await readProjectSources(root, {});
  const directories = await readdir(root, { withFileTypes: true });
  const reserved = new Set([
    "node_modules",
    "dist",
    "build",
    "vendor",
    "test",
    "tests",
    "docs",
    "examples",
  ]);
  const subprojects = directories
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith(".") &&
        !reserved.has(entry.name),
    )
    .map((entry) => entry.name)
    .sort();
  const folders = [
    ...new Set([...standardFolders, ...subprojects.slice(0, 12)]),
  ];
  const cache = new Map<string, string>();
  const packages = await manifests(root, folders, cache);
  const dist = await inside(root, "dist")
    .then((dir) => readdir(dir, { withFileTypes: true }))
    .catch(() => []);
  const artifacts = dist
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
  const localPackages = packages.flatMap((entry) => {
    if (entry.private) return [];
    const folder = path.posix.dirname(entry.file);
    const item = localPackageSchema.safeParse({
      manager: entry.manager,
      language: entry.language,
      name: entry.name,
      path: folder,
      version: version(entry.version),
    }).data;
    return item
      ? [{ ...item, artifact: verifiedArtifact(artifacts, item) }]
      : [];
  });
  const filenames = [
    ...new Set([
      ...sourcePaths,
      ...packages.map((item) =>
        relative(path.posix.dirname(item.file), "README.md"),
      ),
    ]),
  ];
  const fileTexts = await Promise.all(
    filenames.map(async (file) => [file, await read(root, file)] as const),
  );
  for (const [file, text] of fileTexts) if (text) cache.set(file, text);
  const links = new Map<string, Link>();
  const docs = new Map<string, Document>();
  const docRoots = new Set<string>();
  for (const item of packages)
    for (const [label, candidate] of Object.entries(item.links)) {
      const url = httpsUrl.safeParse(candidate).data;
      if (!url || label.toLowerCase() === "repository") continue;
      if (/^documentation$|^docs$|^homepage$/i.test(label)) {
        docRoots.add(url.replace(/\/$/, "") + "/");
        docs.set(url, { label: "Documentation", format: "text", url });
      } else if (!links.has(url)) links.set(url, { label, url });
    }
  for (const [file, text] of cache) {
    if (!/(^|\/)README\.md$/i.test(file)) continue;
    for (const match of text.matchAll(
      /\[([^\]\n]{1,180})\]\((https:\/\/[^\s)]+)\)/g,
    )) {
      const [, , url] = match;
      if (
        !httpsUrl.safeParse(url).success ||
        ![...docRoots].some((base) => url.startsWith(base))
      )
        continue;
      const language = /\/(en|pt-br)\/(?:index|overview)\.html(?:[?#]|$)/i
        .exec(url)?.[1]
        .toLowerCase();
      if (language)
        docs.set(url, {
          label: language === "en" ? "English guide" : "Guia em português",
          format: "text",
          url,
          locale: language === "en" ? "en" : "pt-BR",
        });
      else if (/\/llms\.txt(?:[?#]|$)/i.test(url))
        links.set(url, { label: "Agent documentation index", url });
    }
  }
  if (cache.has("README.md"))
    docs.set("README.md", {
      label: "README",
      format: "markdown",
      path: "README.md",
    });
  const changelog = cache.has("CHANGELOG.md") ? "CHANGELOG.md" : undefined;
  const preferred = [...cache].filter(([file]) => !file.includes("/"));
  const recent = [...projectSources.files].sort(
    (a, b) => b.modifiedAt - a.modifiedAt,
  );
  const evidence = new Map([
    ...preferred,
    ...recent.map((file) => [file.path, file.text] as const),
  ]);
  for (const [file, text] of cache)
    if (!evidence.has(file)) evidence.set(file, text);
  const rootPackages = packages.filter((item) => !item.file.includes("/"));
  const currentVersion = rootPackages.some((item) => version(item.version))
    ? observedVersion(rootPackages)
    : (declaredVersion(
        ...projectSources.files
          .filter((file) => /^version(?:\.txt)?$/i.test(file.path))
          .map((file) => file.text),
      ) ?? observedVersion(packages));
  return {
    version: currentVersion,
    localPackages,
    documentation: [...docs.values()],
    links: [...links.values()],
    changelog,
    sources: [...evidence]
      .slice(0, 32)
      .map(([file, text]) => ({ path: file, text: text.slice(0, 3500) })),
  };
}

export function enrichMetadata(
  metadata: Metadata,
  facts: ProjectFacts,
): Metadata {
  const combined = <T>(
    existing: T[] | undefined,
    detected: T[],
    key: (entry: T) => string,
  ): T[] | undefined => {
    if (!detected.length) return existing;
    return [
      ...new Map(
        [...detected, ...(existing ?? [])].map((entry) => [key(entry), entry]),
      ).values(),
    ].slice(0, 30);
  };
  return {
    ...metadata,
    localPackages: combined(
      metadata.localPackages,
      facts.localPackages,
      (entry) => entry.manager + ":" + entry.path + ":" + entry.name,
    ),
    documentation: combined(
      metadata.documentation,
      facts.documentation,
      (entry) => `${entry.locale ?? ""}:${entry.path ?? entry.url}`,
    ),
    links: combined(
      metadata.links,
      facts.links,
      (entry) => `${entry.locale ?? ""}:${entry.url}`,
    ),
    changelog: metadata.changelog ?? facts.changelog,
  };
}
