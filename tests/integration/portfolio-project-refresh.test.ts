import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { saveNewMetadata } from "../../src/projects/lattix/host";
import type { Project } from "../../src/projects/lattix/model";
import {
  projectVersion,
  readProjectFacts,
} from "../../src/projects/lattix/project-facts";
import {
  claimDocumentationRefresh,
  finishDocumentationRefresh,
  initiallyStale,
  refreshedDocumentation,
} from "../../src/projects/lattix/project-refresh";
import { readProjectSources } from "../../src/projects/lattix/project-sources";

test("deployment and documentation changes can claim one automatic draft after the per-folder cooldown", async (t) => {
  const home = await mkdtemp(path.join(os.tmpdir(), "lattix-refresh-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const root = path.join(home, "project");
  const storage = path.join(home, "storage");
  const project: Project = {
    id: "test",
    targets: [],
    metadata: {
      schemaVersion: 1,
      slug: "sample",
      title: "Sample",
      description: "",
      version: "1.0.0",
    },
  };
  await mkdir(path.join(root, ".github", "workflows"), { recursive: true });
  await mkdir(path.join(root, "docs", "guides"), { recursive: true });
  await mkdir(path.join(root, "node_modules", "dependency"), {
    recursive: true,
  });
  const workflow = path.join(root, ".github", "workflows", "release.yml");
  const guide = path.join(root, "docs", "guides", "release.md");
  await writeFile(workflow, "name: Release\n");
  await writeFile(guide, "# Release guide\n");
  await writeFile(path.join(root, "VERSION"), "1.0.0\n");
  await writeFile(
    path.join(root, "node_modules", "dependency", "package.json"),
    '{"version":"8.0.0"}',
  );
  await saveNewMetadata(root, project.metadata);
  const before = await readProjectSources(root, project.metadata);
  assert.equal(await projectVersion(root), "1.0.0");
  assert.deepEqual(
    new Set(before.files.map((file) => file.path)),
    new Set([
      "VERSION",
      ".github/workflows/release.yml",
      "docs/guides/release.md",
    ]),
  );
  const now = Date.now() + 15_000;
  const fresh = () => initiallyStale(root, project, before, "1.0.0");
  assert.equal(
    await claimDocumentationRefresh(storage, root, before, fresh, now),
    false,
  );

  await writeFile(workflow, "name: Publish\n");
  const deployed = await readProjectSources(root, project.metadata);
  assert.notEqual(deployed.fingerprint, before.fingerprint);
  const firstAttempt = now + 1;
  const unexpectedFirstScan = async () => {
    throw new Error("The initial snapshot should already be stored");
  };
  const attempts = await Promise.all(
    [0, 1].map(() =>
      claimDocumentationRefresh(
        storage,
        root,
        deployed,
        unexpectedFirstScan,
        firstAttempt,
      ),
    ),
  );
  assert.deepEqual(attempts.sort(), [false, true]);
  await finishDocumentationRefresh(storage, root, deployed.fingerprint, true);

  const later = firstAttempt + 5 * 60_000;
  await utimes(workflow, new Date(), new Date());
  const touched = await readProjectSources(root, project.metadata);
  assert.equal(touched.fingerprint, deployed.fingerprint);
  assert.equal(
    await claimDocumentationRefresh(
      storage,
      root,
      touched,
      unexpectedFirstScan,
      later,
    ),
    false,
  );
  await writeFile(guide, "# New release guide\n");
  const documented = await readProjectSources(root, project.metadata);
  assert.equal(
    await claimDocumentationRefresh(
      storage,
      root,
      documented,
      unexpectedFirstScan,
      later - 1,
    ),
    false,
  );
  assert.equal(
    await claimDocumentationRefresh(
      storage,
      root,
      documented,
      unexpectedFirstScan,
      later,
    ),
    true,
  );
  const facts = await readProjectFacts(root, documented);
  assert.equal(facts.version, "1.0.0");
  assert.ok(
    facts.sources.some(
      (file) =>
        file.path === ".github/workflows/release.yml" &&
        file.text.includes("Publish"),
    ),
  );
  assert.ok(
    facts.sources.some(
      (file) =>
        file.path === "docs/guides/release.md" &&
        file.text.includes("New release guide"),
    ),
  );
});

test("the automatic draft saves verified Lattix documentation while preserving metadata and explicit version", async (t) => {
  const root = await mkdtemp(
    path.join(os.tmpdir(), "lattix-refresh-metadata-"),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const metadata = {
    schemaVersion: 1 as const,
    slug: "sample",
    title: "Sample",
    description: "Authored",
    version: "1.0.0",
    tags: ["keep"],
    documentation: [
      { label: "Old page", format: "markdown" as const, path: "old.md" },
      {
        label: "Hand-authored label",
        format: "markdown" as const,
        path: "README.md",
      },
    ],
    changelog: "old-changelog.md",
  };
  const project: Project = { id: "test", targets: [], metadata };
  await writeFile(
    path.join(root, "README.md"),
    "# Sample\n[Docs](https://example.org/guide)\n",
  );
  await writeFile(path.join(root, "CHANGELOG.md"), "# Changes\n");
  await saveNewMetadata(root, metadata);
  const sources = await readProjectSources(root, metadata);
  assert.equal(await initiallyStale(root, project, sources), true);
  const draft = {
    metadata: {
      ...metadata,
      title: "Suggested",
      version: "2.0.0",
      tags: ["replace"],
      changelog: "CHANGELOG.md",
      documentation: [
        { label: "README", format: "markdown" as const, path: "README.md" },
        {
          label: "Guide",
          format: "text" as const,
          url: "https://example.org/guide",
        },
        {
          label: "Invented",
          format: "markdown" as const,
          path: "nonexistent.md",
        },
      ],
    },
    summary: { en: "Summary", "pt-BR": "Resumo" },
    evidence: ["README.md"],
  };
  const refreshed = await refreshedDocumentation(root, project, draft, sources);
  assert.deepEqual(refreshed, {
    ...metadata,
    changelog: "CHANGELOG.md",
    documentation: [metadata.documentation[1], draft.metadata.documentation[1]],
  });
  await writeFile(
    path.join(root, ".lattix", "project.json"),
    JSON.stringify(refreshed),
  );
  assert.equal(
    (await readProjectSources(root, refreshed)).fingerprint,
    sources.fingerprint,
  );
});
