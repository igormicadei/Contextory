import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

type LocalizedText = { en: string; "pt-BR": string };
type DocumentationBlock = {
  type: string;
  href?: string;
  text?: LocalizedText;
  code?: string;
};
type DocumentationSection = { id: string; blocks: DocumentationBlock[] };
type DocumentationPage = { id: string; sections: DocumentationSection[] };
type DocumentationCorpus = { pages: DocumentationPage[] };

const readSources = async (): Promise<[string, DocumentationCorpus, string]> => {
  const [readme, rawCorpus, releaseGuide] = await Promise.all([
    readFile("README.md", "utf8"),
    readFile(".documentation/project.json", "utf8"),
    readFile("docs/PROJECT-RELEASES.md", "utf8"),
  ]);
  return [readme, JSON.parse(rawCorpus) as DocumentationCorpus, releaseGuide];
};

const latestReleaseUrl =
  "https://github.com/igormicadei/Contextory/releases/latest";

test("README uses the latest stable release and a version-independent guide", async () => {
  const [readme, , releaseGuide] = await readSources();
  assert.match(
    readme,
    /Download the latest \[VSIX and checksum\]\([^)]*releases\/latest\)/,
  );
  assert.match(
    readme,
    /Baixe a \[versão estável mais recente do VSIX e seu checksum\]\([^)]*releases\/latest\)/,
  );
  assert.match(readme, /docs\/PROJECT-RELEASES\.md#prepare-apply-publish/);
  assert.match(releaseGuide, /<a id="prepare-apply-publish"><\/a>/);
  assert.doesNotMatch(readme, /contextory-workspace-\d+\.\d+\.\d+\.vsix/);
  assert.doesNotMatch(readme, /releases\/tag\/v\d+\.\d+\.\d+/);
});

test("bilingual installation source uses a version-neutral VSIX example", async () => {
  const [, corpus] = await readSources();
  const page = corpus.pages.find((item) => item.id === "install");
  const section = page?.sections.find((item) => item.id === "install-the-vsix");
  assert.ok(section, "installation section exists");

  const latestLink = section.blocks.find(
    (block) => block.type === "link" && block.href === latestReleaseUrl,
  );
  assert.ok(latestLink, "installation section links to the latest release");
  const latestLinkText = latestLink.text;
  assert.ok(latestLinkText, "installation link has localized labels");
  assert.match(latestLinkText.en, /latest stable release/i);
  assert.match(latestLinkText["pt-BR"], /estável mais recente/i);

  const code = section.blocks.find((block) => block.type === "code")?.code;
  assert.ok(code, "installation example exists");
  assert.match(code, /contextory-workspace-\*\.vsix/);
  assert.match(code, /\.sha256/);
  assert.match(code, /Get-FileHash -Algorithm SHA256/);
  assert.doesNotMatch(code, /contextory-workspace-\d+\.\d+\.\d+\.vsix/);
});

test("published release pages link to their own versioned GitHub tags", async () => {
  const [, corpus] = await readSources();
  const pages = corpus.pages.filter((page) => page.id.startsWith("release-v"));
  assert.ok(pages.length > 0, "historical release pages exist");
  const requiredPublishedPages = ["release-v0-19-2", "release-v0-19-3"];

  for (const page of pages) {
    const version = page.id.match(/^release-v(\d+)-(\d+)-(\d+)$/);
    assert.ok(version, `recognized release page ID: ${page.id}`);
    const expected = `https://github.com/igormicadei/Contextory/releases/tag/v${version[1]}.${version[2]}.${version[3]}`;
    const install = page.sections.find((section) => section.id === "install");
    const publishedLinks = (install?.blocks || []).filter(
      (block) => block.type === "link" && block.href?.includes("/releases/tag/"),
    );
    for (const link of publishedLinks)
      assert.equal(link.href, expected, `${page.id} links to its own tag`);

    if (requiredPublishedPages.includes(page.id))
      assert.ok(publishedLinks.some((link) => link.href === expected));
  }
});
