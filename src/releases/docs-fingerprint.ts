import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { applyEdits, modify, parse, type ParseError } from "jsonc-parser";
import { ContextoryError } from "../contracts/model";
import {
  isProjectDocumentationSchemaVersion,
  supportedProjectDocumentationSchemaVersions,
} from "../documentation/schema";
import { fileText, type PlannedFile } from "./config";

const manifestPath = ".documentation/project.json";
// Keep this list aligned with SKIP in scripts/documentation/vendor/core.py.
const skippedDirectories = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  ".documentation",
  ".custom-agents",
  ".agents",
  ".codex",
  ".claude",
  ".bob",
  "dist",
  "build",
  "coverage",
  ".next",
  ".pytest_cache",
  ".mypy_cache",
  "vendor",
]);

interface DocumentationManifest extends Record<string, unknown> {
  schemaVersion?: unknown;
  sourceRoots?: unknown;
  exclude?: unknown;
  audit?: unknown;
  pages?: unknown;
  features?: unknown;
}

function fail(code: string, message: string): never {
  throw new ContextoryError(code, message);
}

function safeSourcePath(root: string, path: string) {
  if (!path || path.includes("\\") || path.includes(":") || isAbsolute(path))
    fail(
      "DOCUMENTATION_AUDIT_INVALID",
      `Unsafe documentation source path: ${path}`,
    );
  const parts = path.split("/");
  if (parts.some((part) => part === ".." || part === ""))
    fail(
      "DOCUMENTATION_AUDIT_INVALID",
      `Unsafe documentation source path: ${path}`,
    );
  const base = resolve(root);
  const absolute = resolve(base, ...parts);
  const rel = relative(base, absolute);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel))
    fail(
      "DOCUMENTATION_AUDIT_INVALID",
      `Documentation source escapes the project: ${path}`,
    );
  return absolute;
}

async function sourceStats(root: string, path: string) {
  const absolute = safeSourcePath(root, path);
  const base = resolve(root);
  const rel = relative(base, absolute);
  let current = base;
  let stats;
  for (const part of rel ? rel.split(sep) : []) {
    current = join(current, part);
    try {
      stats = await lstat(current);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
    if (stats.isSymbolicLink())
      fail(
        "DOCUMENTATION_AUDIT_INVALID",
        `Documentation source uses a link: ${path}`,
      );
  }
  if (!rel) stats = await lstat(base);
  return stats;
}

function matchesPattern(path: string, pattern: string) {
  let expression = "^";
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === "*") expression += ".*";
    else if (char === "?") expression += ".";
    else if (char === "[") {
      const end = pattern.indexOf("]", i + 1);
      if (end < 0) expression += "\\[";
      else {
        let set = pattern.slice(i + 1, end);
        if (set.startsWith("!")) set = `^${set.slice(1)}`;
        expression += `[${set.replaceAll("\\", "\\\\")}]`;
        i = end;
      }
    } else expression += char.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  }
  return new RegExp(`${expression}$`).test(path);
}

function hash(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

function sourceHash(path: string, original: Buffer) {
  let payload = original;
  if (path.split("/").at(-1)?.toLowerCase() === "readme.md") {
    const start = Buffer.from("<!-- software-documentation:start -->");
    const end = Buffer.from("<!-- software-documentation:end -->");
    const whitespace = (byte: number) =>
      byte === 0x20 || (byte >= 0x09 && byte <= 0x0d);
    const chunks: Buffer[] = [];
    let cursor = 0;
    while (cursor < payload.length) {
      const marker = payload.indexOf(start, cursor);
      if (marker < 0) break;
      let left = marker;
      while (left > cursor && whitespace(payload[left - 1])) left--;
      const close = payload.indexOf(end, marker + start.length);
      if (close < 0) break;
      let right = close + end.length;
      while (right < payload.length && whitespace(payload[right])) right++;
      chunks.push(payload.subarray(cursor, left));
      cursor = right;
    }
    chunks.push(payload.subarray(cursor));
    payload = Buffer.concat(chunks);
    let length = payload.length;
    while (length > 0 && whitespace(payload[length - 1])) length--;
    payload = payload.subarray(0, length);
  }
  return hash(payload);
}

function pythonJsonDigest(state: Record<string, string>) {
  // Match json.dumps(sort_keys=True) and its default comma/colon spacing.
  const value = `{${Object.keys(state)
    .sort()
    .map((key) => `${JSON.stringify(key)}: ${JSON.stringify(state[key])}`)
    .join(", ")}}`;
  return hash(Buffer.from(value, "utf8"));
}

/** Mirrors the bundled mapper's sourceState fingerprint for planned file contents. */
export async function documentationSourceFingerprint(
  root: string,
  manifest: DocumentationManifest,
  plannedContents: ReadonlyMap<string, string> = new Map(),
) {
  if (!Array.isArray(manifest.sourceRoots) || manifest.sourceRoots.length === 0)
    fail(
      "DOCUMENTATION_AUDIT_INVALID",
      "Documentation sourceRoots must be a nonempty array.",
    );
  const roots = manifest.sourceRoots as unknown[];
  const excludes = Array.isArray(manifest.exclude) ? manifest.exclude : [];
  if (
    excludes.some(
      (item) =>
        !item ||
        typeof item !== "object" ||
        typeof (item as { pattern?: unknown }).pattern !== "string" ||
        typeof (item as { reason?: unknown }).reason !== "string",
    )
  )
    fail(
      "DOCUMENTATION_AUDIT_INVALID",
      "Documentation exclusions need a pattern and reason.",
    );
  const patterns = excludes.map(
    (item) => (item as { pattern: string }).pattern,
  );
  const planned = new Map(
    [...plannedContents].map(([path, text]) => [
      path.replaceAll("\\", "/"),
      text,
    ]),
  );
  const state: Record<string, string> = {};
  const seen = new Set<string>();
  const addSource = async (path: string) => {
    const text = planned.get(path);
    const bytes =
      text === undefined
        ? await (async () => {
            const stats = await sourceStats(root, path);
            if (!stats?.isFile())
              fail(
                "DOCUMENTATION_AUDIT_INVALID",
                `Documentation source is missing: ${path}`,
              );
            return readFile(safeSourcePath(root, path));
          })()
        : Buffer.from(text, "utf8");
    state[path] = sourceHash(path, bytes);
  };
  const walk = async (directory: string, parent: string) => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = parent === "." ? entry.name : `${parent}/${entry.name}`;
      seen.add(path);
      if (entry.isSymbolicLink()) continue;
      const child = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!skippedDirectories.has(entry.name)) await walk(child, path);
      } else if (
        entry.isFile() &&
        !patterns.some((pattern) => matchesPattern(path, pattern))
      ) {
        await addSource(path);
      }
    }
  };
  for (const item of roots) {
    if (typeof item !== "string")
      fail(
        "DOCUMENTATION_AUDIT_INVALID",
        "Documentation sourceRoots must contain paths.",
      );
    const absolute = safeSourcePath(root, item);
    const stats = await sourceStats(root, item);
    if (!stats?.isDirectory())
      fail(
        "DOCUMENTATION_AUDIT_INVALID",
        `Documentation source root is missing: ${item}`,
      );
    const normalized =
      relative(resolve(root), absolute).split(sep).join("/") || ".";
    await walk(absolute, normalized);
  }

  const citations: unknown[] = [];
  for (const group of [manifest.pages, manifest.features]) {
    if (!Array.isArray(group)) continue;
    for (const item of group) {
      if (!item || typeof item !== "object") continue;
      const sources = (item as { sources?: unknown }).sources;
      if (Array.isArray(sources)) citations.push(...sources);
    }
  }
  for (const citation of citations) {
    if (!citation || typeof citation !== "object") continue;
    const path = (citation as { path?: unknown }).path;
    if (typeof path !== "string" || seen.has(path)) continue;
    seen.add(path);
    await addSource(path);
  }
  return pythonJsonDigest(state);
}

function readManifest(text: string) {
  const errors: ParseError[] = [];
  const value = parse(text, errors) as DocumentationManifest;
  if (
    errors.length ||
    !value ||
    !isProjectDocumentationSchemaVersion(value.schemaVersion)
  )
    fail(
      "DOCUMENTATION_AUDIT_INVALID",
      `The documentation manifest must use a supported schema version (${supportedProjectDocumentationSchemaVersions.join(", ")}).`,
    );
  return value;
}

export async function prepareDocumentationAudit(
  root: string,
  files: PlannedFile[],
) {
  let before: string | null;
  try {
    before = await fileText(root, manifestPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  if (before === null) return;
  const manifest = readManifest(before);
  const audit = manifest.audit as
    | { featuresReviewed?: unknown; reviewedSourceFingerprint?: unknown }
    | undefined;
  if (audit?.featuresReviewed !== true) return;
  if (typeof audit.reviewedSourceFingerprint !== "string")
    fail(
      "DOCUMENTATION_AUDIT_INVALID",
      "The reviewed documentation fingerprint is missing.",
    );
  const current = await documentationSourceFingerprint(root, manifest);
  if (audit.reviewedSourceFingerprint !== current)
    fail(
      "DOCUMENTATION_AUDIT_STALE",
      "Review the current documentation source map before preparing a release.",
    );

  const projectFile = files.find(
    (file) => file.path.replaceAll("\\", "/") === manifestPath,
  );
  const plannedManifest = projectFile?.after ?? before;
  const plannedData = readManifest(plannedManifest);
  const plannedContents = new Map(files.map((file) => [file.path, file.after]));
  const nextFingerprint = await documentationSourceFingerprint(
    root,
    plannedData,
    plannedContents,
  );
  const updated = applyEdits(
    plannedManifest,
    modify(
      plannedManifest,
      ["audit", "reviewedSourceFingerprint"],
      nextFingerprint,
      {
        formattingOptions: {
          insertSpaces: true,
          tabSize: 2,
          eol: plannedManifest.includes("\r\n") ? "\r\n" : "\n",
        },
      },
    ),
  );
  if (projectFile) projectFile.after = updated;
  else if (updated !== before)
    files.push({ path: manifestPath, before, after: updated });
}
