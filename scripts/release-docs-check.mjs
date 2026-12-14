import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const readJson = async (path, errors) => {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    errors.push(`${path}: ${error instanceof Error ? error.message : error}`);
    return undefined;
  }
};

const localized = (value) =>
  Boolean(
    value &&
      typeof value.en === "string" &&
      value.en.trim() &&
      typeof value["pt-BR"] === "string" &&
      value["pt-BR"].trim(),
  );

function validateLocalizedContent(pageId, value, errors, location = "page") {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      validateLocalizedContent(pageId, item, errors, `${location}[${index}]`),
    );
    return;
  }
  if (!value || typeof value !== "object") return;

  for (const [key, child] of Object.entries(value)) {
    const childLocation = `${location}.${key}`;
    if (["title", "text", "caption"].includes(key) && !localized(child))
      errors.push(`${pageId}: ${childLocation} must include English and pt-BR`);
    if (key === "items" && Array.isArray(child)) {
      child.forEach((item, index) => {
        if (!localized(item))
          errors.push(
            `${pageId}: ${childLocation}[${index}] must include English and pt-BR`,
          );
      });
      continue;
    }
    validateLocalizedContent(pageId, child, errors, childLocation);
  }
}

function compareVersions(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let index = 0; index < 3; index++)
    if (a[index] !== b[index]) return a[index] - b[index];
  return 0;
}

export async function validateReleaseDocumentation(root) {
  const errors = [];
  const packageJson = await readJson(join(root, "package.json"), errors);
  const corpus = await readJson(
    join(root, ".documentation", "project.json"),
    errors,
  );
  const redirects = await readJson(
    join(root, ".documentation", "redirects.json"),
    errors,
  );
  if (!packageJson || !corpus || !redirects) return errors;

  const version = packageJson.version;
  if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
    errors.push("package.json must declare a stable x.y.z version");
    return errors;
  }
  if (corpus.version !== version)
    errors.push(
      `Documentation version ${corpus.version} does not match package.json version ${version}`,
    );

  const releaseDirectory = join(root, "docs", "releases");
  const noteNames = await readdir(releaseDirectory).catch(() => []);
  const versions = new Set(
    noteNames
      .filter((name) => /^v\d+\.\d+\.\d+\.md$/.test(name))
      .map((name) => name.slice(1, -3)),
  );
  versions.add(version);

  const pages = new Map(
    (Array.isArray(corpus.pages) ? corpus.pages : []).map((page) => [
      page.id,
      page,
    ]),
  );
  for (const releaseVersion of versions) {
    const fileName = `v${releaseVersion}.md`;
    const sourcePath = `docs/releases/${fileName}`;
    const pageId = `release-v${releaseVersion.replaceAll(".", "-")}`;
    const page = pages.get(pageId);
    const notesExist = noteNames.includes(fileName);
    if (releaseVersion === version && !notesExist)
      errors.push(`Missing release notes source: ${sourcePath}`);
    if (notesExist && !page)
      errors.push(`Missing bilingual documentation page: ${pageId}`);
    if (page) {
      if (!localized(page.title))
        errors.push(`${pageId}: English and pt-BR titles are required`);
      const sourceRequired =
        releaseVersion === version ||
        compareVersions(releaseVersion, "0.19.4") >= 0;
      if (
        sourceRequired &&
        (!Array.isArray(page.sources) ||
          !page.sources.some((source) => source?.path === sourcePath))
      )
        errors.push(
          `${pageId}: source-backed release page must include ${sourcePath}`,
        );
      if (!Array.isArray(page.sections) || page.sections.length === 0)
        errors.push(`${pageId}: at least one bilingual section is required`);
      else validateLocalizedContent(pageId, page.sections, errors, "sections");
    }
    const redirectPath = `docs/releases/${fileName.slice(0, -3)}.html`;
    if (notesExist && redirects[redirectPath] !== pageId)
      errors.push(`${redirectPath}: redirect must target ${pageId}`);
  }
  return errors;
}
