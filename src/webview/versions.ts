import MarkdownIt from "markdown-it";
import { language, ui, tx } from "../i18n";
import type { Entity } from "../contracts/model";
import type { VersionStatus } from "../releases/manager";
import type { GitCommit } from "../releases/git";
import type { ReleaseNotes } from "../releases/notes";
import type { LocalReleaseFile } from "../releases/files";
import { escape, button, badge } from "./html";
import { releaseFilesView } from "./releases";

interface Page<T> {
  items: T[];
  total: number;
  nextOffset: number | null;
}
export type VersionsPage = Omit<VersionStatus, "releases"> & {
  releases: Page<VersionStatus["releases"][number]>;
  unreleased: Page<GitCommit>;
};
export interface VersionDetail {
  release: Entity;
  commits: Page<GitCommit>;
  semantic: Page<{ id: string; revision: number; title: string }>;
  notes?: ReleaseNotes;
}
const markdown = new MarkdownIt({ html: true });
markdown.disable("image");
// Parse documentation comments and anchors as HTML tokens, then emit only text.
markdown.renderer.rules.html_block = (tokens, index) => {
  const content = tokens[index].content.trim();
  return /^(?:<!--[\s\S]*?-->|<a id="[\w.-]+"><\/a>)$/.test(content)
    ? ""
    : `<p>${escape(content)}</p>`;
};
markdown.renderer.rules.html_inline = (tokens, index) =>
  escape(tokens[index].content);
markdown.core.ruler.push("release_link_labels", (state) => {
  for (const [index, inline] of state.tokens.entries()) {
    if (
      inline.type === "inline" &&
      /^<a id="[\w.-]+"><\/a>$/.test(inline.content) &&
      state.tokens[index - 1]?.type === "paragraph_open"
    ) {
      state.tokens[index - 1].hidden = true;
      state.tokens[index + 1].hidden = true;
      inline.children = [];
    }
    let inertLink = false;
    for (const token of inline.children ?? []) {
      if (token.type === "link_open") {
        inertLink = !/^https?:\/\//i.test(String(token.attrGet("href") ?? ""));
        if (inertLink) {
          token.tag = "span";
          token.attrs = null;
        }
      } else if (token.type === "link_close" && inertLink) {
        token.tag = "span";
        inertLink = false;
      }
    }
  }
});
const commits = (items: GitCommit[]) =>
  `<ul class="release-commits">${items.map((c) => `<li><span>${escape(c.subject)}</span><code title="${escape(c.hash)}">${escape(c.hash.slice(0, 10))}</code></li>`).join("")}</ul>`;

function formatTimestamp(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat(language(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function detailView(detail?: VersionDetail) {
  if (!detail) return "";
  return ui`<section class="record release-changes">
    <h3>Commits in this version</h3>
    ${detail.commits.total ? commits(detail.commits.items) : ui`<p class="muted">No commits in this interval.</p>`}
    ${detail.semantic.total ? ui`<details><summary>Ledger entries recorded in this interval</summary><p>These are recording-time associations; they do not prove shipped inclusion.</p><ul>${detail.semantic.items.map((e) => `<li>${escape(e.id)}@${e.revision}: ${escape(e.title)}</li>`).join("")}</ul></details>` : ""}
    ${detail.commits.nextOffset !== null || detail.semantic.nextOffset !== null ? button("versionMore", tx("Load more changes")) : ""}
  </section>`;
}

function planView(plan: Entity) {
  const files =
    (plan.data.files as {
      path: string;
      before: string | null;
      after: string;
    }[]) ?? [];
  const attrs = `data-id="${escape(plan.id)}" data-revision="${plan.revision}"`;
  return ui`<article class="record" id="release-plan">
    <h2 tabindex="-1">Release plan ${escape(plan.data.version)}</h2>
    <p>${escape(plan.id)} &middot; revision ${plan.revision} &middot; ${badge(plan.state)}</p>
    <p>Base HEAD: <code>${escape(plan.data.head)}</code>. Tag: ${escape(plan.data.tag)}. Remote: ${escape(plan.data.remote)}.</p>
    ${files.map((f) => ui`<details><summary>${escape(f.path)}</summary><h3>Before</h3><pre>${escape(f.before ?? tx("(new file)"))}</pre><h3>After</h3><pre>${escape(f.after)}</pre></details>`).join("")}
    <div class="detail-actions">
      ${plan.state === "prepared" ? button("releaseChange", tx("Create version commit and tag"), `${attrs} data-release="apply"`, "primary") : ""}
      ${plan.state === "tagged" ? button("releaseChange", ui`Publish tag to ${escape(plan.data.remote)}`, `${attrs} data-release="publish"`, "primary") : ""}
      ${plan.state === "prepared" || (plan.state === "failed" && !plan.data.localStarted) ? button("releaseChange", tx("Cancel plan"), `${attrs} data-release="cancel"`) : ""}
      ${["applying", "failed", "publishing"].includes(plan.state) ? button("releaseChange", tx("Recover interrupted release"), `${attrs} data-release="recover"`) : ""}
    </div>
  </article>`;
}

interface VersionsViewState {
  page?: VersionsPage;
  detail?: VersionDetail;
  detailError: string;
  plan?: Entity;
  drafts: Record<string, string>;
  offset: number;
  selection?: string;
  files?: LocalReleaseFile[];
  menuPath: string;
  windowsTerminal: boolean;
}

export function versionsView({
  page,
  detail,
  detailError,
  plan,
  drafts,
  offset,
  selection,
  files,
  menuPath,
  windowsTerminal,
}: VersionsViewState) {
  const heading = `<div class="section-heading"><h1>${escape(tx("Versions & Releases"))}</h1><div class="detail-actions">${button("agentRelease", tx("Prepare release with agent"))}${button("versionsRefresh", tx("Refresh"), "", "small")}</div></div>`;
  if (!page)
    return ui`<section class="versions-view">${heading}<p role="status">Loading versions...</p></section>`;
  const selected = page.releases.items.find(
    (release) => release.id === selection,
  );
  const release =
    selected ??
    (detail && {
      id: detail.release.id,
      version: String(detail.release.data.version),
      tag: String(detail.release.data.tag),
      state: detail.release.state,
    });
  const notes = detail?.notes;
  const releaseData = detail?.release.data as
    | {
        branch?: string;
        base?: string;
        head?: string;
        releaseCommit?: string;
        tagObject?: string;
        taggedAt?: string;
        publishedAt?: string;
      }
    | undefined;
  const taggedAt = formatTimestamp(releaseData?.taggedAt ?? selected?.taggedAt);
  const publishedAt = formatTimestamp(
    releaseData?.publishedAt ?? selected?.publishedAt,
  );
  const releaseHead = releaseData?.releaseCommit ?? releaseData?.head ?? selected?.head;
  return ui`<section class="versions-view">${heading}
    ${page.available ? ui`<div class="tool-toolbar version-status"><strong>Current version ${escape(page.currentVersion)}</strong><span>${escape(page.branch ?? tx("detached HEAD"))} · ${page.dirty ? tx("uncommitted work") : tx("clean worktree")}</span><code title="${escape(page.head)}">${escape(page.head?.slice(0, 10))}</code></div>` : `<p>${escape(page.reason)}</p>`}
    ${page.gaps.map((g) => ui`<p class="notice">${escape(g)}</p>`).join("")}
    <div class="version-layout">
      <nav class="version-history tool-rail" aria-label="Version history">
        <h2>Version history</h2>
        ${button("versionSelect", ui`<strong>Unreleased</strong><small>${page.unreleasedCount ?? 0} commits</small>`, `data-id="" aria-current="${selection === ""}"`, "tool-list-item")}
        ${
          page.releases.items
            .map((r) => {
              const attrs = `data-id="${escape(r.id)}"`;
              return button(
                "versionSelect",
                ui`<strong>${escape(r.tag)}</strong>${badge(r.state)}${r.publishedAt ? ui`<small>${tx("Published")} ${escape(formatTimestamp(r.publishedAt) ?? "")}</small>` : r.taggedAt ? ui`<small>${tx("Tagged")} ${escape(formatTimestamp(r.taggedAt) ?? "")}</small>` : ""}`,
                `${attrs} aria-current="${selection === r.id}"`,
                "tool-list-item",
              );
            })
            .join("") || ui("<p>No version tags or release plans yet.</p>")
        }
        <div class="detail-actions">${offset ? button("versionsPrevious", tx("Previous page")) : ""}${page.releases.nextOffset !== null || page.unreleased.nextOffset !== null ? button("versionsNext", tx("Next page")) : ""}</div>
      </nav>
      <div class="version-inspector">
        ${plan ? planView(plan) : ""}
        ${
          selection
            ? ui`<article id="version-details" class="version-detail" aria-busy="${!detail && !detailError}">
          ${release ? ui`<header class="section-heading"><div><h2 tabindex="-1">${escape(release.tag)}</h2>${badge(release.state)}</div>${selected?.files.length ? button("versionPlan", tx("Review release plan"), `data-id="${escape(release.id)}"`) : ""}</header>
            <div class="release-metadata">
              ${publishedAt ? ui`<p>${tx("Published at")} <time datetime="${escape(releaseData?.publishedAt ?? selected?.publishedAt)}">${escape(publishedAt)}</time></p>` : taggedAt ? ui`<p>${tx("Tagged at")} <time datetime="${escape(releaseData?.taggedAt ?? selected?.taggedAt)}">${escape(taggedAt)}</time></p>` : ui`<p class="muted">${tx("Release time unavailable")}</p>`}
              ${taggedAt && publishedAt ? ui`<p>${tx("Tagged at")} <time datetime="${escape(releaseData?.taggedAt ?? selected?.taggedAt)}">${escape(taggedAt)}</time></p>` : ""}
              ${releaseData?.branch ?? selected?.branch ? ui`<p>Branch <code>${escape(releaseData?.branch ?? selected?.branch)}</code></p>` : ""}
              ${releaseData?.base ? ui`<p>Base <code title="${escape(releaseData.base)}">${escape(releaseData.base.slice(0, 12))}</code></p>` : ""}
              ${releaseHead ? ui`<p>Release commit <code title="${escape(releaseHead)}">${escape(releaseHead.slice(0, 12))}</code></p>` : ""}
              ${releaseData?.tagObject ? ui`<p>Tag object <code title="${escape(releaseData.tagObject)}">${escape(releaseData.tagObject.slice(0, 12))}</code></p>` : ""}
            </div>` : ""}
          ${selected?.error ? `<p class="notice">${escape(selected.error)}</p>` : ""}
          ${release && ["tagged", "published", "observed"].includes(release.state) ? button("releaseDownload", tx("Download from GitHub"), `data-id="${escape(release.id)}"`) : ""}
          ${detailError ? `<p class="notice" role="alert">${escape(detailError)}</p>` : !detail ? ui`<p role="status">Loading release changes…</p>` : ""}
          <div class="release-content">
          ${
            release
              ? releaseFilesView(
                  files?.filter((file) => file.version === release.version),
                  menuPath,
                  windowsTerminal,
                )
              : ""
          }
          <div class="release-summary">
            ${notes ? ui`<section class="record release-notes"><h3>Release notes</h3><div class="release-markdown">${markdown.render(notes.markdown)}</div><p class="muted">Source <code>${escape(notes.path)}</code>${notes.truncated ? ui` · Notes shortened` : ""}</p></section>` : ""}
            ${detailView(detail)}
          </div></div>
        </article>`
            : ui`<section id="version-details" class="record"><h2 tabindex="-1">Unreleased commits</h2><p class="muted">${page.unreleasedCount ?? 0} unreleased commits${page.recommendedBump ? ui` · suggested ${tx(page.recommendedBump)} bump (Conventional Commits heuristic)` : ""}</p>${page.unreleased.total ? commits(page.unreleased.items) : ui`<p>No unreleased changes.</p>`}</section>`
        }
        <section class="record version-prepare"><h3>Plan a release</h3>
          <form id="release-form">
            <label>${tx("Natural-language release notes")}<textarea name="releaseNotes" rows="7" minlength="40" maxlength="12000" required>${escape(drafts.releaseNotes ?? "")}</textarea></label>
            <p class="muted">${tx("Start with the user-visible outcome from the exact included commits. Group meaningful additions, improvements and fixes; note breaking changes and upgrade steps; omit internal work unless it affects users. Keep commit IDs, hashes and branch names in release metadata.")}</p>
            <label>Version bump<select name="releaseBump">${["auto", "patch", "minor", "major"].map((v) => ui`<option value="${v}" ${drafts.releaseBump === v ? "selected" : ""}>${tx(v)}</option>`).join("")}</select></label>
            <label>Exact version (optional)<input name="releaseVersion" value="${escape(drafts.releaseVersion ?? "")}" placeholder="1.2.3"></label>
            <button type="submit" ${!page.available || page.dirty ? "disabled" : ""}>Prepare release plan</button>
          </form>
        </section>
      </div>
    </div>
  </section>`;
}
