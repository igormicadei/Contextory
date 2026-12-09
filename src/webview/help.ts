import { tx, ui } from "../i18n";
import type { HelpBlock, HelpDirectory, HelpGuide } from "../help/content";
import { button, escape } from "./html";

function blockView(block: HelpBlock, directory: HelpDirectory) {
  const text = escape(block.text);
  switch (block.type) {
    case "code":
      return `<figure><figcaption>${escape(block.caption)}</figcaption><pre tabindex="0"><code>${text}</code></pre></figure>`;
    case "list":
    case "steps": {
      const tag = block.type === "steps" ? "ol" : "ul";
      return `<${tag}>${(block.items ?? []).map((item) => `<li>${escape(item)}</li>`).join("")}</${tag}>`;
    }
    case "notice":
      return `<blockquote>${text}</blockquote>`;
    case "table":
      return `<div class="help-table"><table><thead><tr>${block.headers?.map((value) => `<th scope="col">${escape(value)}</th>`).join("") ?? ""}</tr></thead><tbody>${block.rows?.map((row) => `<tr>${row.map((value) => `<td>${escape(value)}</td>`).join("")}</tr>`).join("") ?? ""}</tbody></table></div>`;
    case "image":
      return block.src
        ? `<figure><img loading="lazy" src="${escape(block.src)}" alt="${text}"><figcaption>${escape(block.caption)}</figcaption></figure>`
        : "";
    case "link": {
      const [page, section] = (block.href ?? "").split("#", 2);
      if (
        directory.guideGroups.some(({ guides }) =>
          guides.some((guide) => guide.id === page),
        )
      )
        return `<p>${button("helpGuide", text, `data-id="${escape(page)}" data-section="${escape(section)}"`, "text-button")}</p>`;
      if (block.href?.startsWith("https://"))
        return `<p><a href="${escape(block.href)}">${text}</a></p>`;
      return `<p>${text}</p>`;
    }
    default:
      return `<p>${text}</p>`;
  }
}

const entries = (items: HelpDirectory["skills"], cards = false) =>
  `<dl class="${cards ? "help-cards" : "help-entries"}">${items.map(({ name, description }) => `<div><dt><code>${escape(name)}</code></dt><dd>${escape(description)}</dd></div>`).join("")}</dl>`;

const referenceSections = (directory: HelpDirectory) => [
  {
    id: "skills",
    title: tx("Portable skills"),
    description: tx("Ask your agent to use a skill by name."),
    items: directory.skills,
  },
  {
    id: "agents",
    title: tx("Supported agents and clients"),
    items: directory.agents.map(({ name, skillPath, hooks }) => ({
      name,
      description: ui`${skillPath} · ${hooks ? tx("MCP and lifecycle hooks") : tx("MCP connection")}`,
    })),
  },
  {
    id: "tools",
    title: tx("Agent commands (MCP)"),
    description: tx("Use these tool names in a connected Contextory session."),
    items: directory.tools,
  },
  {
    id: "editor",
    title: tx("VS Code commands"),
    description: tx("Use the Command Palette to run these commands."),
    items: directory.editor,
  },
  {
    id: "cli",
    title: tx("Contextory CLI commands"),
    description: "node dist/contextory.mjs <command>",
    items: directory.cli,
  },
];

export function helpReferenceResults(directory: HelpDirectory, query: string) {
  const words = query.toLowerCase().trim().split(/\s+/);
  const sections = referenceSections(directory)
    .map((section) => ({
      ...section,
      items: section.items.filter(({ name, description }) => {
        const text = `${name} ${description}`.toLowerCase();
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter(({ items }) => items.length);
  return (
    sections
      .map(
        ({
          id,
          title,
          description,
          items,
        }) => ui`<section class="help-reference-section" id="help-reference-${id}">
    <h2>${escape(title)}</h2>${description ? `<p class="muted">${id === "cli" ? `<code>${escape(description)}</code>` : escape(description)}</p>` : ""}
    ${entries(items, id === "skills" || id === "agents")}
  </section>`,
      )
      .join("") ||
    ui`<p role="status">No matching skills, agents or commands.</p>`
  );
}

function guideNavigation(
  directory: HelpDirectory,
  selection: string,
  expandedGroup: string | undefined,
) {
  const expanded =
    expandedGroup ??
    directory.guideGroups.find(({ guides }) =>
      guides.some(({ id }) => id === selection),
    )?.id;
  return ui`<nav class="tool-rail help-guides" aria-label="Contextory guides"><h2>Guides</h2>${directory.guideGroups
    .map(({ id, title, guides }) => {
      const panel = `help-group-${escape(id)}`;
      const open = expanded === id;
      const topic = `<span class="help-group-chevron" aria-hidden="true">&#8250;</span><span>${escape(title)}</span>`;
      return `<div class="help-guide-group">
      ${button("helpGroup", topic, `data-id="${escape(id)}" aria-expanded="${open}" aria-controls="${panel}"`, "tool-list-item help-group-toggle")}
      <div class="help-group-links" id="${panel}"${open ? "" : " hidden"}>${guides.map(({ id, title }) => button("helpGuide", escape(title), `data-id="${escape(id)}" aria-current="${id === selection ? "page" : "false"}"`, "tool-list-item")).join("")}</div>
    </div>`;
    })
    .join("")}</nav>`;
}

export function helpView(
  directory: HelpDirectory | undefined,
  guide: HelpGuide | undefined,
  selection: string,
  reference: boolean,
  error: string,
  query: string,
  expandedGroup: string | undefined,
) {
  return ui`<main class="help-view" data-screen="help"><header class="section-heading"><h1>Contextory Help</h1></header>
    ${
      error
        ? ui`<p role="alert">${escape(error)}</p>${button("helpReload", tx("Try again"))}`
        : !directory
          ? ui`<p role="status">Loading Contextory Help…</p>`
          : ui`
      <nav class="help-navigation" aria-label="Help sections">
        ${button("helpMode", tx("Guides"), `data-id="guides" aria-pressed="${!reference}"`)}
        ${button("helpMode", tx("Skills, agents and commands"), `data-id="reference" aria-pressed="${reference}"`)}
      </nav>
      ${
        reference
          ? ui`<div class="help-reference">
        <div class="help-reference-search"><label class="sr-only" for="help-search">Search the reference</label><input id="help-search" name="helpSearch" type="search" placeholder="Search skills, agents and commands…" value="${escape(query)}"></div>
        <nav class="tool-rail help-reference-nav" aria-label="Reference categories">${referenceSections(
          directory,
        )
          .map(
            ({ id, title }) =>
              `<a class="tool-list-item" href="#help-reference-${id}">${escape(title)}</a>`,
          )
          .join("")}</nav>
        <div class="help-reference-main" id="help-reference-results">${helpReferenceResults(directory, query)}</div>
      </div>`
          : ui`<div class="help-reading">
        ${guideNavigation(directory, selection, expandedGroup)}
        ${guide ? ui`<article class="help-guide"><h2 tabindex="-1">${escape(guide.title)}</h2>${guide.sections.length > 2 ? ui`<nav class="help-outline" aria-label="On this page">${guide.sections.map(({ id, title }) => `<a href="#help-${escape(id)}">${escape(title)}</a>`).join("")}</nav>` : ""}${guide.sections.map((section) => ui`<section id="help-${escape(section.id)}"><h3 tabindex="-1">${escape(section.title)}</h3>${section.blocks.map((block) => blockView(block, directory)).join("")}</section>`).join("")}</article>` : ui`<p role="status">Loading guide…</p>`}
      </div>`
      }`
    }
  </main>`;
}
