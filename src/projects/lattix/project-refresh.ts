import { createHash } from "node:crypto";
import { mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import lockfile from "proper-lockfile";
import { writeAtomic } from "./catalog";
import { inside } from "./host";
import { metadataPath } from "./model";
import type { Project } from "./model";
import type { ProjectDraft } from "./intake-contract";
import type { ProjectSources } from "./project-sources";

const cooldown = 5 * 60_000;
const settleTime = 10_000;
type Observation = {
  fingerprint: string;
  attemptedAt?: number;
  status?: "pending" | "complete" | "failed";
};

function observationFile(directory: string, folderKey: string) {
  return path.join(
    directory,
    "documentation-refresh",
    createHash("sha256").update(folderKey).digest("hex") + ".json",
  );
}

async function readObservation(file: string): Promise<Observation | undefined> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as Observation;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
}

export async function claimDocumentationRefresh(
  directory: string,
  folderKey: string,
  sources: ProjectSources,
  staleOnFirstScan: () => Promise<boolean>,
  now = Date.now(),
): Promise<boolean> {
  if (
    !sources.complete ||
    !sources.files.length ||
    sources.modifiedAt > now - settleTime
  )
    return false;
  const file = observationFile(directory, folderKey);
  const canObserve = (previous?: Observation) =>
    (previous?.fingerprint !== sources.fingerprint ||
      previous.status === "failed" ||
      previous.status === "pending") &&
    (previous?.attemptedAt === undefined ||
      now - previous.attemptedAt >= cooldown);
  if (!canObserve(await readObservation(file))) return false;
  await mkdir(path.dirname(file), { recursive: true });
  const release = await lockfile.lock(file, {
    realpath: false,
    retries: { retries: 5, minTimeout: 25, maxTimeout: 200 },
  });
  try {
    const previous = await readObservation(file);
    if (!canObserve(previous)) return false;
    const stale = previous ? true : await staleOnFirstScan();
    // A full-job project owner guards execution; this receipt preserves cooldown
    // across windows and lets a failed or exited owner retry after that cooldown.
    await writeAtomic(file, {
      fingerprint: sources.fingerprint,
      attemptedAt: stale ? now : undefined,
      status: stale ? "pending" : "complete",
    });
    return stale;
  } finally {
    await release();
  }
}

export async function finishDocumentationRefresh(
  directory: string,
  folderKey: string,
  fingerprint: string,
  succeeded: boolean,
) {
  const file = observationFile(directory, folderKey);
  const release = await lockfile.lock(file, {
    realpath: false,
    retries: { retries: 5, minTimeout: 25, maxTimeout: 200 },
  });
  try {
    const current = await readObservation(file);
    if (current?.fingerprint === fingerprint)
      await writeAtomic(file, {
        ...current,
        status: succeeded ? "complete" : "failed",
      });
  } finally {
    await release();
  }
}

async function missingDocumentation(
  root: string,
  project: Project,
): Promise<Set<string>> {
  const paths =
    project.metadata.documentation?.flatMap((doc) => doc.path ?? []) ?? [];
  if (
    project.metadata.changelog &&
    !/^https:/i.test(project.metadata.changelog)
  )
    paths.push(project.metadata.changelog);
  const missing = await Promise.all(
    paths.map(async (file) => {
      try {
        return (await stat(await inside(root, file))).isFile()
          ? undefined
          : file;
      } catch (error) {
        return ["ENOENT", "ENOTDIR"].includes(
          (error as NodeJS.ErrnoException).code ?? "",
        )
          ? file
          : undefined;
      }
    }),
  );
  return new Set(missing.filter((value) => value !== undefined));
}

export async function initiallyStale(
  root: string,
  project: Project,
  sources: ProjectSources,
  observedVersion?: string,
): Promise<boolean> {
  if ((await missingDocumentation(root, project)).size) return true;
  if (
    observedVersion &&
    project.metadata.version &&
    observedVersion !== project.metadata.version
  )
    return true;
  const manifestTime = await inside(root, metadataPath)
    .then((file) => stat(file))
    .then((info) => info.mtimeMs)
    .catch(() => 0);
  const summaryTime = Date.parse(project.summary?.generatedAt ?? "") || 0;
  return sources.modifiedAt > Math.max(manifestTime, summaryTime);
}

export async function refreshedDocumentation(
  root: string,
  project: Project,
  draft: ProjectDraft,
  sources: ProjectSources,
) {
  const missing = await missingDocumentation(root, project);
  const previous = project.metadata.documentation?.filter(
    (doc) => !doc.path || !missing.has(doc.path),
  );
  const files = new Set(sources.files.map((file) => file.path));
  const key = (
    doc: NonNullable<Project["metadata"]["documentation"]>[number],
  ) => `${doc.locale ?? ""}:${doc.path ?? doc.url}`;
  const entries = new Map(previous?.map((doc) => [key(doc), doc]));
  for (const doc of draft.metadata.documentation ?? []) {
    if (entries.size >= 30) break;
    if (entries.has(key(doc))) continue;
    if (
      doc.path
        ? files.has(doc.path)
        : sources.files.some((file) => file.text.includes(doc.url!))
    )
      entries.set(key(doc), doc);
  }
  const currentChangelog = project.metadata.changelog;
  const changelog = draft.metadata.changelog;
  return {
    ...project.metadata,
    documentation: entries.size ? [...entries.values()] : previous,
    changelog:
      currentChangelog && !missing.has(currentChangelog)
        ? currentChangelog
        : changelog && files.has(changelog)
          ? changelog
          : undefined,
  };
}
