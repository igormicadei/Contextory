import lockfile from "proper-lockfile";
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { digest } from "../storage/ledger";
import { ContextoryError } from "../contracts/model";
import { writeAtomic } from "./lattix/catalog";
import type { CatalogData } from "./lattix/model";

async function optional(path: string) {
  return readFile(path, "utf8").catch((e) => {
    if (e.code === "ENOENT") return undefined;
    throw e;
  });
}
function catalog(text: string): CatalogData {
  const data = JSON.parse(text) as CatalogData;
  if (
    data.version !== 1 ||
    ![data.projects, data.groups, data.placements, data.dependencies].every(
      Array.isArray,
    ) ||
    !data.discovery
  )
    throw new ContextoryError(
      "CATALOG_FORMAT",
      "The legacy catalog has an unsupported shape.",
    );
  return data;
}
export async function previewPortfolioImport(
  source: string,
  destination: string,
) {
  const raw = await readFile(join(source, "catalog.json"), "utf8"),
    data = catalog(raw);
  const current = await optional(join(destination, "catalog.json"));
  const journal = await optional(join(destination, "legacy-import.json"));
  const imported = journal ? JSON.parse(journal) : undefined;
  const alreadyImported =
    imported?.source === source && imported?.sourceFingerprint === digest(raw);
  return {
    source,
    destination,
    sourceFingerprint: digest(raw),
    destinationFingerprint: digest(current ?? ""),
    projects: data.projects.length,
    groups: data.groups.length,
    placements: data.placements.length,
    dependencies: data.dependencies.length,
    alreadyImported,
    conflict:
      !alreadyImported && !!current && catalog(current).projects.length > 0
        ? "The destination already contains projects. Preserve both catalogs and review a merge instead of replacing either."
        : undefined,
  };
}
export async function applyPortfolioImport(
  plan: Awaited<ReturnType<typeof previewPortfolioImport>>,
) {
  await mkdir(plan.destination, { recursive: true });
  const release = await lockfile.lock(join(plan.destination, "catalog.json"), {
    realpath: false,
    retries: { retries: 12, minTimeout: 35, maxTimeout: 400 },
    stale: 30000,
  });
  try {
    const current = await previewPortfolioImport(plan.source, plan.destination);
    if (
      current.sourceFingerprint !== plan.sourceFingerprint ||
      current.destinationFingerprint !== plan.destinationFingerprint
    )
      throw new ContextoryError(
        "STALE_MIGRATION",
        "The source or destination changed after the import preview.",
      );
    if (current.alreadyImported) return current;
    if (current.conflict)
      throw new ContextoryError("MIGRATION_CONFLICT", current.conflict);
    const raw = await readFile(join(plan.source, "catalog.json"), "utf8"),
      data = catalog(raw);
    if (digest(raw) !== plan.sourceFingerprint)
      throw new ContextoryError(
        "STALE_MIGRATION",
        "The source changed while importing; no destination catalog was replaced.",
      );
    await mkdir(plan.destination, { recursive: true });
    // Keep the original byte input as provenance; the source catalog is never modified.
    await writeAtomic(join(plan.destination, "legacy-input.json"), {
      source: plan.source,
      sourceFingerprint: digest(raw),
      catalog: data,
    });
    await writeAtomic(join(plan.destination, "catalog.json"), data);
    await writeAtomic(join(plan.destination, "legacy-import.json"), {
      schemaVersion: 1,
      source: plan.source,
      sourceFingerprint: digest(raw),
      importedAt: new Date().toISOString(),
    });
    return { ...current, alreadyImported: true };
  } finally {
    await release();
  }
}
