import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { projectMatches, projectText } from "../../src/projects/lattix/i18n";
import {
  fillImportMetadata,
  intakeMetadata,
  requireBilingualMetadata,
  validateProjectDraft,
} from "../../src/projects/lattix/intake";
import { metadataSchema } from "../../src/projects/lattix/model";
import {
  enrichMetadata,
  projectVersion,
  readProjectFacts,
} from "../../src/projects/lattix/project-facts";

const baseline = {
  schemaVersion: 1 as const,
  slug: "atlas",
  title: "Atlas",
  description: "Address checks",
};

test("legacy and single-language manual metadata remain readable and match localized searches", () => {
  assert.equal(
    projectText(metadataSchema.parse(baseline), "description", "pt-BR"),
    "Address checks",
  );
  const edited = intakeMetadata(baseline, {
    title: "",
    titlePt: "Atlas Brasil",
    description: "",
    descriptionPt: "Validação de endereços",
    slug: "atlas",
    summary: "",
    summaryPt: "",
    tags: "cep",
    repository: "",
    details: "{}",
  });
  assert.equal(edited.title, "Atlas Brasil");
  assert.equal(edited.translations?.en, undefined);
  assert.equal(
    projectText(edited, "description", "en"),
    "Validação de endereços",
  );
  assert.ok(projectMatches(edited, "endereços"));
});

test("agent drafts and tool-written metadata require both locales", () => {
  assert.throws(
    () => requireBilingualMetadata(baseline),
    /English and Brazilian Portuguese/,
  );
  const metadata = {
    ...baseline,
    translations: {
      en: { title: "Atlas EN", description: "Address checks" },
      "pt-BR": { title: "Atlas BR", description: "Validação de endereços" },
    },
  };
  assert.throws(
    () =>
      validateProjectDraft(
        { metadata, summary: { en: "English only" } },
        baseline,
      ),
    /summary in English and Brazilian Portuguese/,
  );
  const verified = validateProjectDraft(
    {
      metadata,
      summary: { en: "Full summary", "pt-BR": "Resumo completo" },
      evidence: ["README.md"],
    },
    baseline,
  );
  assert.equal(verified.metadata.title, "Atlas EN");
  assert.deepEqual(verified.summary, {
    en: "Full summary",
    "pt-BR": "Resumo completo",
  });
});

test("batch analysis preserves manifest identity, explicit metadata and legacy text while filling missing fields", () => {
  const current = {
    ...baseline,
    projectId: "78688264-ffab-41f3-9936-a9302037a97f",
    translations: { en: { title: "Atlas" } },
    tags: [],
    custom: { verified: true },
    links: [{ label: "Project home", url: "https://example.test/atlas" }],
  };
  const draft = validateProjectDraft(
    {
      metadata: {
        ...baseline,
        slug: "renamed",
        projectId: "164c6fec-a5c0-4f35-9097-a39c675789cf",
        version: "3.0.0",
        translations: {
          en: { title: "New title", description: "New description" },
          "pt-BR": { title: "Atlas BR", description: "Valida endereços" },
        },
        tags: ["suggested"],
        custom: { verified: false },
        links: [
          { label: "Different home", url: "https://example.test/different" },
        ],
        documentation: [
          { label: "Manual", path: "README.md", format: "markdown" },
        ],
      },
      summary: { en: "Address tooling", "pt-BR": "Ferramentas de endereço" },
      evidence: ["README.md"],
    },
    current,
  );
  const { metadata, summary } = fillImportMetadata(
    {
      target: {
        id: "target",
        uri: "file:///atlas",
        kind: "folder",
        key: "/atlas",
        label: "/atlas",
      },
      origin: "manifest",
      metadata: current,
      alreadyAdded: false,
      observedVersion: "2.0.1",
    },
    draft,
  );
  assert.equal(metadata.projectId, current.projectId);
  assert.equal(metadata.slug, baseline.slug);
  assert.equal(metadata.title, baseline.title);
  assert.equal(metadata.description, baseline.description);
  assert.deepEqual(metadata.translations, {
    en: { title: "Atlas", description: "Address checks" },
    "pt-BR": { title: "Atlas BR", description: "Valida endereços" },
  });
  assert.deepEqual(metadata.tags, []);
  assert.deepEqual(metadata.custom, current.custom);
  assert.deepEqual(metadata.links, current.links);
  assert.equal(
    metadata.version,
    undefined,
    "The detected version remains live without a catalog override.",
  );
  assert.equal(metadata.documentation?.[0].path, "README.md");
  assert.deepEqual(summary.translations, {
    en: "Address tooling",
    "pt-BR": "Ferramentas de endereço",
  });
  assert.deepEqual(summary.sources, ["README.md"]);
});

test("local methods accept any provider and language with a safe project path", () => {
  const candidate = {
    ...baseline,
    localPackages: [
      {
        manager: "dotnet",
        language: "F# / .NET",
        name: "Atlas CLI",
        path: "apps/Atlas",
        artifact: "dist/Atlas.dll",
        instructions: "dotnet publish",
      },
    ],
    custom: { reviewed: true },
  };
  assert.deepEqual(metadataSchema.parse(candidate), candidate);
  assert.equal(
    metadataSchema.safeParse({
      ...candidate,
      localPackages: [
        { ...candidate.localPackages[0], path: "../other/project" },
      ],
    }).success,
    false,
  );
});

test("optional project icons accept Material ligatures and inline SVG while legacy metadata stays valid", () => {
  const material = {
    ...baseline,
    icon: { type: "material" as const, name: "account_balance" },
  };
  const svg = {
    ...baseline,
    icon: {
      type: "svg" as const,
      markup:
        '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1L2 2"/></svg>',
    },
  };
  assert.deepEqual(metadataSchema.parse(material), material);
  assert.deepEqual(metadataSchema.parse(svg), svg);
  assert.deepEqual(metadataSchema.parse(baseline), baseline);
  assert.equal(
    metadataSchema.safeParse({
      ...baseline,
      icon: { type: "material", name: "Account-Balance" },
    }).success,
    false,
  );
  assert.equal(
    metadataSchema.safeParse({
      ...baseline,
      icon: { type: "svg", markup: "<div></div>" },
    }).success,
    false,
  );
});

test("mixed local package sources provide versions, installed artifact locations, and localized links without guessing a registry", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lattix-facts-"));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
  for (const name of ["typescript", "dist"]) await mkdir(path.join(root, name));
  await writeFile(
    path.join(root, "pyproject.toml"),
    '[project]\nname = "atlas"\nversion = "0.2.0"\n[project.urls]\nDocumentation = "https://example.test/atlas/"\nIssues = "https://example.test/issues"\n',
  );
  await writeFile(
    path.join(root, "typescript", "package.json"),
    JSON.stringify({ name: "atlas", version: "0.2.0" }),
  );
  await writeFile(
    path.join(root, "README.md"),
    "[Português](https://example.test/atlas/pt-BR/overview.html) and [English](https://example.test/atlas/en/overview.html)",
  );
  await writeFile(path.join(root, "CHANGELOG.md"), "# Changes");
  for (const name of [
    "atlas-0.2.0.tgz",
    "atlas-0.2.0-py3-none-any.whl",
    "atlas-0.1.0.tgz",
  ])
    await writeFile(path.join(root, "dist", name), "fixture");
  const facts = await readProjectFacts(root);
  const metadata = enrichMetadata(baseline, facts);
  assert.equal(facts.version, "0.2.0");
  assert.equal(await projectVersion(root), "0.2.0");
  assert.deepEqual(
    metadata.localPackages?.map((item) => [
      item.manager,
      item.path,
      item.artifact,
    ]),
    [
      ["pip", ".", "dist/atlas-0.2.0-py3-none-any.whl"],
      ["npm", "typescript", "dist/atlas-0.2.0.tgz"],
    ],
  );
  assert.equal(metadata.install, undefined);
  assert.deepEqual(
    metadata.documentation?.flatMap((item) =>
      item.locale ? [item.locale] : [],
    ),
    ["pt-BR", "en"],
  );
  assert.equal(metadata.changelog, "CHANGELOG.md");
  assert.deepEqual(metadata.links, [
    { label: "Issues", url: "https://example.test/issues" },
  ]);
  await writeFile(
    path.join(root, "package.json"),
    '{"name":"different-root-app","version":"1.0.0"}',
  );
  assert.equal(await projectVersion(root), undefined);
});
