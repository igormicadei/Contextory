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
      if (directory.guides.some((guide) => guide.id === page))
        return `<p>${button("helpGuide", text, `data-id="${escape(page)}" data-section="${escape(section)}"`, "text-button")}</p>`;
      if (block.href?.startsWith("https://"))
        return `<p><a href="${escape(block.href)}">${text}</a></p>`;
      return `<p>${text}</p>`;
    }
    default:
      return `<p>${text}</p>`;
  }
}

const entries = (items: HelpDirectory["skills"]) =>
  `<dl>${items.map(({ name, description }) => `<dt><code>${escape(name)}</code></dt><dd>${escape(description)}</dd>`).join("")}</dl>`;

export function helpView(
  directory: HelpDirectory | undefined,
  guide: HelpGuide | undefined,
  selection: string,
  reference: boolean,
  error: string,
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
        <section class="record"><h2>Portable skills</h2><p>Ask your agent to use a skill by name.</p>${entries(directory.skills)}</section>
        <section class="record"><h2>Supported agents and clients</h2><dl>${directory.agents.map((agent) => ui`<dt>${escape(agent.name)}</dt><dd><code>${escape(agent.skillPath)}</code><br>${agent.hooks ? tx("MCP and lifecycle hooks") : tx("MCP connection")}</dd>`).join("")}</dl></section>
        <section class="record"><h2>Agent commands (MCP)</h2><p>Use these tool names in a connected Contextory session.</p>${entries(directory.tools)}</section>
        <section class="record"><h2>VS Code commands</h2><p>Use the Command Palette to run these commands.</p>${entries(directory.editor)}</section>
        <section class="record"><h2>Contextory CLI commands</h2><p><code>node dist/contextory.mjs &lt;command&gt;</code></p>${entries(directory.cli)}</section>
      </div>`
          : ui`<div class="help-reading">
        <aside><label for="help-guide">Contextory guides</label><select id="help-guide" name="helpGuide">${directory.guides.map((page) => `<option value="${escape(page.id)}" ${page.id === selection ? "selected" : ""}>${escape(page.title)}</option>`).join("")}</select></aside>
        ${guide ? ui`<article class="record help-guide"><h2 tabindex="-1">${escape(guide.title)}</h2>${guide.sections.map((section) => ui`<section id="help-${escape(section.id)}"><h3 tabindex="-1">${escape(section.title)}</h3>${section.blocks.map((block) => blockView(block, directory)).join("")}</section>`).join("")}</article>` : ui`<p role="status">Loading guide…</p>`}
      </div>`
      }`
    }
  </main>`;
}
