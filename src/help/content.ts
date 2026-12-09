import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cliCommands } from "../cli-commands";
import { tools } from "../contracts/tools";
import { localized } from "../documentation/reader";
import type { UiLanguage } from "../i18n";
import { clients } from "../providers/clients";
import { skillFiles } from "../providers/skill-content";

type Localized = Parameters<typeof localized>[0];
interface ProductBlock {
  type: string;
  text?: Localized;
  items?: Localized[];
  code?: string;
  caption?: Localized;
  href?: string;
  src?: string;
  alt?: Localized;
  headers?: Localized[];
  rows?: Localized[][];
}
interface ProductPage {
  id: string;
  title: Localized;
  sections: { id: string; title: Localized; blocks: ProductBlock[] }[];
}
export interface HelpBlock {
  type: string;
  text: string;
  items?: string[];
  caption?: string;
  href?: string;
  src?: string;
  headers?: string[];
  rows?: string[][];
}
export interface HelpGuide {
  id: string;
  title: string;
  sections: { id: string; title: string; blocks: HelpBlock[] }[];
}
type Entry = { name: string; description: string };
export interface HelpDirectory {
  guides: { id: string; title: string }[];
  skills: Entry[];
  agents: { name: string; skillPath: string; hooks: boolean }[];
  tools: Entry[];
  editor: Entry[];
  cli: Entry[];
}

export async function productHelp(root: string, locale: UiLanguage) {
  const [corpus, manifest, labels] = await Promise.all([
    readFile(join(root, ".documentation/project.json"), "utf8").then(
      (text) => JSON.parse(text) as { pages: ProductPage[] },
    ),
    readFile(join(root, "package.json"), "utf8").then(
      (text) =>
        JSON.parse(text) as {
          contributes: { commands: { command: string; title: string }[] };
        },
    ),
    readFile(
      join(
        root,
        locale === "pt-BR" ? "package.nls.pt-br.json" : "package.nls.json",
      ),
      "utf8",
    ).then((text) => JSON.parse(text) as Record<string, string>),
  ]);
  const nameOf = (value: Localized) => localized(value, locale);
  const pages = new Map(corpus.pages.map((page) => [page.id, page]));
  const directory: HelpDirectory = {
    guides: corpus.pages.map((page) => ({
      id: page.id,
      title: nameOf(page.title),
    })),
    skills: Object.entries(skillFiles)
      .filter(([path]) => /^[^/]+\/SKILL\.md$/.test(path))
      .map(([path, body]) => ({
        name: path.split("/")[0],
        description: /^description:\s*(.+)$/m.exec(body)?.[1] ?? "",
      })),
    agents: Object.values(clients).map((client) => ({
      name: client.label,
      skillPath: client.skillsPath,
      hooks: Boolean(client.hooksPath),
    })),
    tools: Object.entries(tools).map(([name, tool]) => ({
      name,
      description: tool.description,
    })),
    editor: manifest.contributes.commands.map(({ command, title }) => ({
      name: command,
      description: labels[title.replace(/^%|%$/g, "")] ?? title,
    })),
    cli: cliCommands.map(([name, description]) => ({ name, description })),
  };
  function guide(
    id: string,
    assetUrl: (path: string) => string,
  ): HelpGuide | undefined {
    const page = pages.get(id);
    if (!page) return undefined;
    return {
      id: page.id,
      title: nameOf(page.title),
      sections: page.sections.map((section) => ({
        id: section.id,
        title: nameOf(section.title),
        blocks: section.blocks.map((block) => ({
          type: block.type,
          text: block.code ?? nameOf(block.alt ?? block.text),
          items: block.items?.map(nameOf),
          caption: nameOf(block.caption),
          href: block.href,
          src:
            block.src &&
            /^assets\/[\w.-]+\.(png|jpe?g|webp|svg)$/i.test(block.src)
              ? assetUrl(block.src)
              : undefined,
          headers: block.headers?.map(nameOf),
          rows: block.rows?.map((row) => row.map(nameOf)),
        })),
      })),
    };
  }
  return { directory, guide };
}
