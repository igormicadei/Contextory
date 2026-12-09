import { tx, ui } from "../i18n";
import type { LocalReleaseFile } from "../releases/files";
import { button, escape } from "./html";

export function releasesView(
  files: LocalReleaseFile[] | undefined,
  menuPath: string,
) {
  const groups = new Map<string, LocalReleaseFile[]>();
  for (const file of files ?? []) {
    const group = groups.get(file.version) ?? [];
    group.push(file);
    groups.set(file.version, group);
  }
  return ui`<section class="releases-view">
    <h1>Releases</h1>
    ${!files ? ui`<p role="status">Loading release files…</p>` : !files.length ? ui`<p>No local release files were found in artifacts or dist.</p>` : ""}
    ${[...groups]
      .map(
        ([version, entries]) => ui`<article class="record">
      <h2>${escape(version)}</h2>
      <ul class="release-files">${entries
        .map(({ path }) => {
          const attrs = `data-id="${escape(path)}"`;
          return ui`<li>
          ${button("openReleaseFile", escape(path.split("/").at(-1)), `${attrs} title="${escape(path)}" aria-haspopup="menu" aria-expanded="${path === menuPath}"`, "release-file")}
          ${path === menuPath ? ui`<div class="release-file-menu" role="menu">${button("revealReleaseFile", tx("Open containing folder"), `${attrs} role="menuitem"`)}</div>` : ""}
        </li>`;
        })
        .join("")}</ul>
    </article>`,
      )
      .join("")}
  </section>`;
}
