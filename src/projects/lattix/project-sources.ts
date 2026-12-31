import { createHash } from "node:crypto";
import { open, readdir } from "node:fs/promises";
import path from "node:path";
import { inside } from "./host";
import { metadataPath } from "./model";
import type { Metadata } from "./model";

const document = /\.(?:md|mdx|rst|adoc|asciidoc|html?|txt)$/i;
const rootDocument =
  /^(?:readme|changelog|history|changes|install|release[-_ ]?notes|llms)(?:\.txt)?$/i;
const documentFolder = /^(?:docs?|documentation|\.documentation|website)$/i;
const deployFolder =
  /^(?:deploy(?:ment)?s?|infra(?:structure)?|k8s|kubernetes|helm|charts|packag(?:es|ing)|releases?|\.circleci|\.github\/workflows)$/i;
const ignored =
  /^(?:node_modules|vendor|dist|out|build|target|site|_site|_build|coverage|artifacts?|fixtures|__pycache__|\.git|\.venv|\.lattix|\.artifacts?|\.contextory-local)$/i;
const manifest =
  /^(?:package(?:-lock)?\.json|npm-shrinkwrap\.json|(?:pnpm-lock|pnpm-workspace)\.yaml|yarn\.lock|bun\.lock|pyproject\.toml|setup\.(?:py|cfg)|requirements[\w.-]*\.txt|(?:uv|poetry|pipfile)\.lock|pipfile|cargo\.(?:toml|lock)|go\.(?:mod|sum|work)|gemfile(?:\.lock)?|composer\.(?:json|lock)|pom\.xml|(?:build|settings)\.gradle(?:\.kts)?|.+\.(?:csproj|fsproj|nuspec)|directory\.build\.props|version(?:\.txt)?)$/i;
const deployment =
  /^(?:[\w.-]*dockerfile(?:[.][\w.-]+)?|(?:docker-)?compose(?:[.][\w-]+)*\.ya?ml|makefile|cmakelists\.txt|jenkinsfile|procfile|(?:azure-pipelines|\.gitlab-ci|app|render)\.ya?ml|(?:vercel|firebase)\.json|(?:fly|netlify)\.toml|\.goreleaser(?:\.[\w-]+)?\.ya?ml|mkdocs\.ya?ml|docusaurus\.config\.[\w]+|(?:build|deploy|publish|package|release)(?:[-.][\w-]+)*\.(?:m?js|cjs|ts|py|ps1|sh|ya?ml))$/i;
const deploymentText = /\.(?:ya?ml|json|toml|xml|tf|sh|ps1)$/i;
const privateName = /(?:^\.|\b)(?:env|secrets?|credentials?|id_rsa)(?:\b|_)/i;
const fileLimit = 128;
const byteLimit = 8 * 1024 * 1024;
const fileByteLimit = 2 * 1024 * 1024;

type Source = { path: string; text: string; modifiedAt: number; hash: string };
export type ProjectSources = {
  fingerprint: string;
  files: Source[];
  modifiedAt: number;
  complete: boolean;
};

export async function readProjectSources(
  root: string,
  metadata: Pick<Metadata, "documentation" | "changelog">,
  signal?: AbortSignal,
): Promise<ProjectSources> {
  const candidates = new Set(
    metadata.documentation?.flatMap((entry) => entry.path ?? []) ?? [],
  );
  if (metadata.changelog && !/^https:/i.test(metadata.changelog))
    candidates.add(metadata.changelog);
  const queue = [""];
  let complete = true;
  for (
    let index = 0;
    index < queue.length && index < 160 && candidates.size < fileLimit;
    index++
  ) {
    signal?.throwIfAborted();
    const folder = queue[index];
    const entries = await readdir(path.join(root, folder), {
      withFileTypes: true,
    }).catch(() => {
      complete = false;
      return [];
    });
    const base = folder.split("/")[0];
    const docs = documentFolder.test(base);
    const deploy =
      deployFolder.test(folder) ||
      deployFolder.test(base) ||
      folder.startsWith(".github/workflows/");
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const name = entry.name;
      const relative = folder ? folder + "/" + name : name;
      if (ignored.test(name) || privateName.test(name)) continue;
      if (entry.isDirectory()) {
        if (
          !folder ||
          (folder === ".github" && name === "workflows") ||
          ((docs || deploy) && folder.split("/").length < 5)
        )
          queue.push(relative);
      } else if (entry.isFile() && isSource(name, folder, docs, deploy)) {
        candidates.add(relative);
        if (candidates.size >= fileLimit) break;
      }
    }
  }

  const files: Source[] = [];
  let bytesLeft = byteLimit;
  for (const file of candidates) {
    signal?.throwIfAborted();
    if (
      file === metadataPath ||
      file.toLowerCase().startsWith(".lattix/") ||
      privateName.test(path.posix.basename(file))
    )
      continue;
    if (!isSource(path.posix.basename(file), "", true, true)) continue;
    try {
      const handle = await open(await inside(root, file), "r");
      try {
        const info = await handle.stat();
        if (
          !info.isFile() ||
          info.size > fileByteLimit ||
          info.size > bytesLeft
        )
          continue;
        const buffer = Buffer.alloc(info.size);
        const { bytesRead } = await handle.read(buffer, 0, info.size, 0);
        const after = await handle.stat();
        if (
          bytesRead !== info.size ||
          info.mtimeMs !== after.mtimeMs ||
          info.size !== after.size
        ) {
          complete = false;
          continue;
        }
        bytesLeft -= bytesRead;
        files.push({
          path: file,
          text: buffer
            .subarray(0, 3500)
            .toString("utf8")
            .replace(/^\uFEFF/, ""),
          hash: createHash("sha256").update(buffer).digest("hex"),
          modifiedAt: info.mtimeMs,
        });
      } finally {
        await handle.close();
      }
    } catch (error) {
      if (
        !["ENOENT", "ENOTDIR"].includes(
          (error as NodeJS.ErrnoException).code ?? "",
        )
      )
        complete = false;
    }
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  return {
    files,
    fingerprint: createHash("sha256")
      .update(JSON.stringify(files.map((file) => [file.path, file.hash])))
      .digest("hex"),
    modifiedAt: Math.max(0, ...files.map((file) => file.modifiedAt)),
    complete,
  };
}

function isSource(
  name: string,
  folder: string,
  docs: boolean,
  deploy: boolean,
): boolean {
  if (
    manifest.test(name) ||
    deployment.test(name) ||
    (deploy && deploymentText.test(name))
  )
    return true;
  if (
    rootDocument.test(name) &&
    (!folder || docs || deploy || /^readme/i.test(name))
  )
    return true;
  return (
    document.test(name) &&
    (docs ||
      deploy ||
      /^readme\./i.test(name) ||
      (!folder && !/\.txt$/i.test(name)))
  );
}
