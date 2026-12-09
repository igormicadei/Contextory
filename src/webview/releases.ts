import { tx, ui } from "../i18n";
import type { LocalReleaseFile } from "../releases/files";
import { button, escape } from "./html";

export function releaseFilesView(
  files: LocalReleaseFile[] | undefined,
  menuPath: string,
  windowsTerminal: boolean,
) {
  const groups = [
    [
      ["side", tx("Open to the Side")],
      ["with", tx("Open With…")],
    ],
    [
      ["reveal", tx("Reveal in File Explorer")],
      ...(windowsTerminal
        ? [["terminal", tx("Open in Windows Terminal")]]
        : []),
    ],
    [
      ["copy", tx("Copy")],
      ["path", tx("Copy Path")],
      ["relative", tx("Copy Relative Path")],
    ],
  ];
  return ui`<section class="record release-assets" aria-labelledby="release-assets-title">
    <h3 id="release-assets-title">Local release files</h3>
    ${
      !files
        ? ui`<p role="status">Loading release files…</p>`
        : !files.length
          ? ui`<p class="muted">No local files for this version in artifacts or dist.</p>`
          : `
    <ul class="release-files">${files
      .map(({ path }) => {
        const name = path.split("/").at(-1);
        const attrs = `data-id="${escape(path)}"`;
        const showMenu = path === menuPath;
        return ui`<li data-release-path="${escape(path)}">
        ${button("releaseFile", `<span class="release-file-name">${escape(name)}</span><small>${escape(path)}</small>`, `${attrs} data-file-action="open" aria-label="${escape(name)}" title="${escape(path)}"`, "release-file")}
        ${button("releaseMenu", "&#8943;", `${attrs} aria-haspopup="menu" aria-expanded="${showMenu}" aria-label="${escape(ui`File actions for ${name}`)}"`, "icon-button release-menu-trigger")}
        ${showMenu ? ui`<div class="release-file-menu" role="menu" aria-label="Release file actions">${groups.map((group) => `<div role="group">${group.map(([action, label]) => button("releaseFile", label, `${attrs} data-file-action="${action}" role="menuitem" tabindex="-1"`)).join("")}</div>`).join("")}</div>` : ""}
      </li>`;
      })
      .join("")}</ul>`
    }
  </section>`;
}
