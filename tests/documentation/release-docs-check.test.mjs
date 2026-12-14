import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { validateReleaseDocumentation } from "../../scripts/release-docs-check.mjs";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "contextory-release-docs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, ".documentation"), { recursive: true });
  await mkdir(join(root, "docs", "releases"), { recursive: true });
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ version: "0.19.6" }),
  );
  await writeFile(join(root, "docs", "releases", "v0.19.6.md"), "# Release\n");
  await writeFile(
    join(root, ".documentation", "project.json"),
    JSON.stringify({
      version: "0.19.6",
      pages: [
        {
          id: "release-v0-19-6",
          title: { en: "Release 0.19.6", "pt-BR": "Lançamento 0.19.6" },
          sources: [{ path: "docs/releases/v0.19.6.md" }],
          sections: [
            {
              id: "summary",
              title: { en: "Summary", "pt-BR": "Resumo" },
              blocks: [
                {
                  type: "paragraph",
                  text: {
                    en: "Release notes",
                    "pt-BR": "Notas da versão",
                  },
                },
              ],
            },
          ],
        },
      ],
    }),
  );
  await writeFile(
    join(root, ".documentation", "redirects.json"),
    JSON.stringify({ "docs/releases/v0.19.6.html": "release-v0-19-6" }),
  );
  return root;
}

test("release docs validation accepts the current bilingual page and redirect", async (t) => {
  const root = await fixture(t);
  assert.deepEqual(await validateReleaseDocumentation(root), []);
});

test("release docs validation reports a missing current bilingual page and redirect", async (t) => {
  const root = await fixture(t);
  await writeFile(
    join(root, ".documentation", "project.json"),
    JSON.stringify({ version: "0.19.6", pages: [] }),
  );
  await writeFile(join(root, ".documentation", "redirects.json"), "{}");
  const errors = await validateReleaseDocumentation(root);
  assert.ok(
    errors.some((error) =>
      error.includes("Missing bilingual documentation page"),
    ),
  );
  assert.ok(errors.some((error) => error.includes("redirect must target")));
});

test("release docs validation rejects stale package or corpus versions", async (t) => {
  const root = await fixture(t);
  await writeFile(
    join(root, ".documentation", "project.json"),
    JSON.stringify({ version: "0.19.5", pages: [] }),
  );
  const errors = await validateReleaseDocumentation(root);
  assert.ok(
    errors.some((error) => error.includes("does not match package.json")),
  );
  assert.ok(
    errors.some((error) =>
      error.includes("Missing bilingual documentation page"),
    ),
  );
});

test("release docs validation keeps the source-backed release stream complete", async (t) => {
  const root = await fixture(t);
  await writeFile(join(root, "docs", "releases", "v0.19.5.md"), "# Release\n");
  const corpusPath = join(root, ".documentation", "project.json");
  const corpus = JSON.parse(await readFile(corpusPath, "utf8"));
  corpus.pages.push({
    id: "release-v0-19-5",
    title: { en: "Release 0.19.5", "pt-BR": "Lançamento 0.19.5" },
    sources: [],
    sections: [
      {
        id: "summary",
        title: { en: "Summary", "pt-BR": "Resumo" },
        blocks: [
          {
            type: "paragraph",
            text: { en: "Release notes", "pt-BR": "Notas da versão" },
          },
        ],
      },
    ],
  });
  await writeFile(corpusPath, JSON.stringify(corpus));
  await writeFile(
    join(root, ".documentation", "redirects.json"),
    JSON.stringify({
      "docs/releases/v0.19.6.html": "release-v0-19-6",
      "docs/releases/v0.19.5.html": "release-v0-19-5",
    }),
  );

  const errors = await validateReleaseDocumentation(root);
  assert.ok(
    errors.some((error) =>
      error.includes(
        "source-backed release page must include docs/releases/v0.19.5.md",
      ),
    ),
  );
});

test("release docs validation requires bilingual text and section titles", async (t) => {
  const root = await fixture(t);
  const corpusPath = join(root, ".documentation", "project.json");
  const corpus = JSON.parse(await readFile(corpusPath, "utf8"));
  delete corpus.pages[0].sections[0].blocks[0].text["pt-BR"];
  await writeFile(corpusPath, JSON.stringify(corpus));

  const errors = await validateReleaseDocumentation(root);
  assert.ok(
    errors.some((error) => error.includes("sections[0].blocks[0].text")),
  );
});
