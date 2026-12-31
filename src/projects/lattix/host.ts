import { t } from "./i18n";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { unzipSync } from "fflate";
import { rcompare, valid } from "semver";
import { ZodError } from "zod";
import {
  gitUrl,
  metadataPath,
  metadataSchema,
  slugify,
  slugSchema,
} from "./model";
import type { Candidate, Metadata, Target } from "./model";

const exec = promisify(execFile);
export const metadataMaxBytes = 512 * 1024;
export function errorMessage(error: unknown): string {
  if (error instanceof ZodError)
    return error.issues
      .map((issue) => {
        const message = t(issue.message);
        return issue.path.length
          ? `${issue.path.join(".")}: ${message}`
          : message;
      })
      .join("\n");
  return error instanceof Error ? error.message : String(error);
}

export async function exists(file: string): Promise<boolean> {
  try {
    await stat(file);
    return true;
  } catch (error) {
    if (
      ["ENOENT", "ENOTDIR"].includes(
        (error as NodeJS.ErrnoException).code ?? "",
      )
    )
      return false;
    throw error;
  }
}

export function pathKey(file: string): string {
  const normalized = path.resolve(file);
  return process.platform === "win32" ? normalized.toLowerCase() : normalized;
}

export async function localTarget(
  file: string,
  kind: Target["kind"],
): Promise<Target> {
  const statInfo = await stat(file);
  if (
    kind === "folder"
      ? !statInfo.isDirectory()
      : !statInfo.isFile() || !/\.code-workspace$/i.test(file)
  ) {
    throw new Error(t("Select a folder or a saved .code-workspace file."));
  }
  return {
    id: randomUUID(),
    kind,
    uri: pathToFileURL(path.resolve(file)).href,
    label: path.resolve(file),
    key: pathKey(await realpath(file)),
  };
}

export function targetFile(target: Target): string {
  return fileURLToPath(target.uri);
}

export async function projectRoot(target: Target): Promise<string> {
  const root = await realpath(targetFile(target));
  if (pathKey(root) !== target.key || !(await stat(root)).isDirectory()) {
    throw new Error(t("The selected location changed. Choose it again."));
  }
  return root;
}

export async function inside(root: string, relative: string): Promise<string> {
  const base = await realpath(root);
  const full = await realpath(path.resolve(base, relative));
  const fromRoot = path.relative(base, full);
  if (
    fromRoot === ".." ||
    fromRoot.startsWith(".." + path.sep) ||
    path.isAbsolute(fromRoot)
  ) {
    throw new Error(t("This resource is outside the selected project."));
  }
  return full;
}

export async function smallText(
  file: string,
  maxBytes = 65536,
): Promise<string> {
  const handle = await open(file, "r");
  try {
    if (!(await handle.stat()).isFile())
      throw new Error(t("Select a regular file."));
    const buffer = Buffer.alloc(maxBytes + 1);
    const { bytesRead } = await handle.read(buffer);
    if (bytesRead > maxBytes)
      throw new Error(t("File exceeds the size limit for this operation."));
    return buffer
      .subarray(0, bytesRead)
      .toString("utf8")
      .replace(/^\uFEFF/, "");
  } finally {
    await handle.close();
  }
}

export async function readMetadata(
  root: string,
): Promise<Metadata | undefined> {
  try {
    await lstat(path.join(root, metadataPath));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  return metadataSchema.parse(
    JSON.parse(
      await smallText(await inside(root, metadataPath), metadataMaxBytes),
    ),
  );
}

export async function saveNewMetadata(
  root: string,
  metadata: Metadata,
): Promise<void> {
  const validated = metadataSchema.parse(metadata);
  const content = JSON.stringify(validated, null, 2) + "\n";
  if (Buffer.byteLength(content) > metadataMaxBytes)
    throw new Error(t("File exceeds the size limit for this operation."));
  const folder = path.join(root, ".lattix");
  await mkdir(folder, { recursive: true });
  const destination = await inside(root, ".lattix");
  await writeFile(path.join(destination, "project.json"), content, {
    flag: "wx",
  });
}

export async function initialMetadata(target: Target): Promise<Metadata> {
  const root = targetFile(target);
  const title = path.basename(root).replace(/\.code-workspace$/i, "");
  if (target.kind === "workspace")
    return { schemaVersion: 1, title, slug: slugify(title), description: "" };
  try {
    const info = JSON.parse(
      await smallText(await inside(root, "package.json")),
    );
    return {
      schemaVersion: 1,
      title: typeof info.displayName === "string" ? info.displayName : title,
      slug: slugify(title),
      description:
        typeof info.description === "string"
          ? info.description.trim().slice(0, 12000)
          : "",
    };
  } catch {
    return { schemaVersion: 1, title, slug: slugify(title), description: "" };
  }
}

export async function run(
  command: string,
  args: string[],
  cwd: string,
  timeout = 120_000,
): Promise<string> {
  try {
    const result = await exec(command, args, {
      cwd,
      timeout,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
      env: { ...process.env, NO_COLOR: "1", GIT_TERMINAL_PROMPT: "0" },
    });
    return result.stdout.trim();
  } catch (error) {
    const err = error as Error & {
      code?: string | number;
      stderr?: string;
      stdout?: string;
    };
    const detail = (err.stderr || err.stdout || "")
      .trim()
      .replace(/(https?:\/\/)[^@\s/]+@/gi, "$1[redacted]@")
      .replace(/((?:token|password|key)=)[^&\s]+/gi, "$1[redacted]");
    throw new Error(
      command +
        (err.code !== undefined ? " (" + err.code + ")" : "") +
        " failed" +
        (detail ? " — " + detail.slice(0, 1800) : "."),
    );
  }
}

export function repositoryFolderName(value: string): string {
  const url = gitUrl.parse(value.trim());
  let name: string;
  if (/^git@/i.test(url)) {
    name =
      url
        .slice(url.indexOf(":") + 1)
        .split("/")
        .pop() ?? "";
  } else {
    const pathname = new URL(url).pathname;
    name = pathname.split("/").filter(Boolean).pop() ?? "";
    try {
      name = decodeURIComponent(name);
    } catch {
      /* Keep a malformed escape for slugify to normalize. */
    }
  }
  return slugify(name.replace(/\.git$/i, ""));
}

export async function cloneRepository(
  value: string,
  parent: string,
  folderName: string,
): Promise<Target> {
  const url = gitUrl.parse(value.trim());
  const name = slugSchema.parse(folderName.trim());
  const base = await realpath(parent);
  if (!(await stat(base)).isDirectory())
    throw new Error(t("Select a folder or a saved .code-workspace file."));
  const destination = path.join(base, name);
  if (await exists(destination))
    throw new Error(t("The selected project folder already exists."));
  await run("git", ["--version"], base, 10_000);
  const temporary = await mkdtemp(path.join(base, ".lattix-import-"));
  const checkout = path.join(temporary, "repository");
  try {
    await run("git", ["clone", "--", url, checkout], base, 10 * 60_000);
    const gitRoot = await run(
      "git",
      ["rev-parse", "--show-toplevel"],
      checkout,
      10_000,
    );
    if (
      pathKey(await realpath(gitRoot)) !== pathKey(await realpath(checkout))
    ) {
      throw new Error(t("Git did not create the selected checkout."));
    }
    if (await exists(destination))
      throw new Error(t("The selected project folder already exists."));
    try {
      await rename(checkout, destination);
    } catch (error) {
      if (
        ["EEXIST", "ENOTEMPTY"].includes(
          (error as NodeJS.ErrnoException).code ?? "",
        )
      ) {
        throw new Error(t("The selected project folder already exists."));
      }
      throw error;
    }
    return await localTarget(destination, "folder");
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

export async function projectRepository(
  root: string,
): Promise<{ url: string; matchesFolder: boolean } | undefined> {
  try {
    const top = await run("git", ["rev-parse", "--show-toplevel"], root, 5000);
    if (pathKey(await realpath(top)) !== pathKey(await realpath(root))) return;
    const normalize = (name: string) =>
      name
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
    const folder = normalize(path.basename(root));
    const candidates = (await run("git", ["remote", "-v"], root, 5000))
      .split(/\r?\n/)
      .flatMap((line) => {
        const [, remote, url] = /^(\S+)\s+(\S+)\s+\(fetch\)$/.exec(line) ?? [];
        if (
          !url ||
          !gitUrl.safeParse(url).success ||
          /^file:/i.test(url) ||
          /[?#]/.test(url)
        )
          return [];
        const name = url
          .replace(/\/+$/, "")
          .split(/[/:]/)
          .pop()!
          .replace(/\.git$/i, "");
        let decoded = name;
        try {
          decoded = decodeURIComponent(name);
        } catch {
          /* Leave a malformed escape as written. */
        }
        return [
          {
            remote,
            url,
            matchesFolder: Boolean(folder && folder === normalize(decoded)),
          },
        ];
      });
    return (
      candidates.find(
        (item) => item.matchesFolder && item.remote === "origin",
      ) ??
      candidates.find((item) => item.matchesFolder) ??
      candidates.find((item) => item.remote === "origin") ??
      candidates[0]
    );
  } catch {
    return undefined;
  }
}

export async function createProjectFolder(
  parent: string,
  input: Metadata,
  resume = false,
): Promise<Target> {
  const metadata = metadataSchema.parse(input);
  const root = path.join(await realpath(parent), metadata.slug);
  await run("git", ["--version"], parent, 10_000);
  if (resume) {
    if (!(await lstat(root)).isDirectory())
      throw new Error(t("The pending project path is unavailable."));
    const saved = await readMetadata(root);
    if (
      !saved ||
      saved.slug !== metadata.slug ||
      saved.projectId !== metadata.projectId
    ) {
      throw new Error(
        t("The pending project metadata differs from the reviewed project."),
      );
    }
  } else {
    await mkdir(root);
    await saveNewMetadata(root, {
      ...metadata,
      projectId: metadata.projectId ?? randomUUID(),
    });
  }
  await run("git", ["init", "--quiet"], root, 30_000);
  const gitRoot = await run(
    "git",
    ["rev-parse", "--show-toplevel"],
    root,
    10_000,
  );
  if (pathKey(await realpath(gitRoot)) !== pathKey(await realpath(root)))
    throw new Error(t("Git did not initialize the selected folder."));
  return localTarget(root, "folder");
}

const markers = [
  [".lattix/project.json", t("Lattix metadata")],
  [".git", t("Git repository")],
  ["package.json", t("npm manifest")],
  ["pyproject.toml", t("Python manifest")],
  ["Cargo.toml", t("Rust manifest")],
  ["go.mod", t("Go module")],
];
const excluded = new Set([
  "node_modules",
  ".git",
  ".lattix",
  "dist",
  "build",
  "target",
  ".venv",
  "venv",
  "__pycache__",
  "vendor",
]);

export async function discover(
  root: string,
  depth: number,
): Promise<Candidate[]> {
  const found: Candidate[] = [];
  const dirs = [{ folder: root, depth: 0 }];
  for (
    let index = 0;
    index < dirs.length && index < 2500 && found.length < 500;
    index++
  ) {
    const current = dirs[index];
    const entries = await readdir(current.folder, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".") || excluded.has(entry.name)) continue;
      const file = path.join(current.folder, entry.name);
      if (entry.isFile() && /\.code-workspace$/i.test(entry.name)) {
        found.push({
          target: await localTarget(file, "workspace"),
          marker: t("VS Code workspace"),
        });
      } else if (entry.isDirectory() && current.depth < depth) {
        for (const [name, label] of markers) {
          if (await exists(path.join(file, name))) {
            found.push({
              target: await localTarget(file, "folder"),
              marker: t(label),
            });
            break;
          }
        }
        if (current.depth + 1 < depth)
          dirs.push({ folder: file, depth: current.depth + 1 });
      }
      if (found.length >= 500) break;
    }
  }
  return found.sort((a, b) => a.target.label.localeCompare(b.target.label));
}

export type Vsix = {
  path: string;
  id: string;
  version: string;
  label: string;
  digest: string;
};
export async function readVsix(file: string): Promise<Vsix> {
  if (!/\.vsix$/i.test(file)) throw new Error(t("Choose a .vsix artifact."));
  const info = await stat(file);
  if (!info.isFile() || info.size > 512 * 1024 * 1024)
    throw new Error("VSIX artifact is unavailable or too large to inspect.");
  const wanted = new Set(["extension/package.json", "extension.vsixmanifest"]);
  const archive = await readFile(file);
  const files = unzipSync(archive, {
    filter: (entry) =>
      wanted.has(entry.name) && entry.originalSize <= 256 * 1024,
  });
  if (!files["extension/package.json"] || !files["extension.vsixmanifest"])
    throw new Error(t("Missing VSIX manifests."));
  const pkg = JSON.parse(
    Buffer.from(files["extension/package.json"]).toString("utf8"),
  );
  if (
    typeof pkg.publisher !== "string" ||
    typeof pkg.name !== "string" ||
    !/^[a-z0-9][a-z0-9-]*$/i.test(pkg.publisher) ||
    !/^[a-z0-9][a-z0-9-]*$/i.test(pkg.name) ||
    typeof pkg.version !== "string" ||
    !valid(pkg.version) ||
    typeof pkg.engines?.vscode !== "string"
  ) {
    throw new Error(
      t("The file does not contain a valid VS Code extension manifest."),
    );
  }
  return {
    path: file,
    id: pkg.publisher + "." + pkg.name,
    version: pkg.version,
    digest: createHash("sha256").update(archive).digest("hex"),
    label: typeof pkg.displayName === "string" ? pkg.displayName : pkg.name,
  };
}

export async function vsixArtifacts(
  root: string,
  metadata: Metadata,
): Promise<Vsix[]> {
  const configured = metadata.extension?.vsix ?? [];
  const locations = new Set(configured);
  const visited = new Set<string>();
  const search = async (folder: string, maxDepth: number) => {
    const pending = [{ folder, depth: 0 }];
    let examined = 0;
    while (pending.length && examined < 5000) {
      const current = pending.pop()!;
      try {
        const physical = await inside(root, current.folder);
        if (visited.has(physical)) continue;
        visited.add(physical);
        const entries = await readdir(physical, { withFileTypes: true });
        for (const entry of entries) {
          if (++examined >= 5000) break;
          const relative =
            current.folder === "."
              ? entry.name
              : current.folder + "/" + entry.name;
          if (entry.isFile() && /\.vsix$/i.test(entry.name))
            locations.add(relative);
          else if (
            entry.isDirectory() &&
            current.depth < maxDepth &&
            !entry.name.startsWith(".") &&
            !["node_modules", ".git"].includes(entry.name)
          )
            pending.push({ folder: relative, depth: current.depth + 1 });
        }
      } catch {
        /* A conventional artifact directory may be absent. */
      }
    }
  };
  await search(".", 0);
  for (const folder of [
    "dist",
    "build",
    "releases",
    "release",
    "artifacts",
    "out",
  ])
    await search(folder, 5);
  const files = new Map<string, Vsix>();
  for (const relative of locations) {
    try {
      const file = await inside(root, relative);
      if (!files.has(file)) files.set(file, await readVsix(file));
    } catch {
      /* Invalid or disappeared files are excluded from the picker. */
    }
  }
  return [...files.values()].sort(
    (a, b) =>
      rcompare(a.version, b.version) ||
      a.id.localeCompare(b.id) ||
      a.path.localeCompare(b.path),
  );
}
