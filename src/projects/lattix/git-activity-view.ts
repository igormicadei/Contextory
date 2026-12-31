import type {
  GitActivitySnapshot,
  GitActivityViewAction,
  GitActivityViewState,
  GitCommit,
  GitWorktree,
} from "./git-activity";
import { locale, t } from "./i18n";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text = "",
): HTMLElementTagNameMap[K] {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text) item.textContent = text;
  return item;
}

function button(
  label: string,
  className: string,
  onClick: () => void,
): HTMLButtonElement {
  const item = el("button", className, label);
  item.type = "button";
  item.addEventListener("click", onClick);
  return item;
}

function shortHash(hash: string): string {
  return hash.slice(0, 8);
}

function commitByHash(
  snapshot: GitActivitySnapshot,
  hash: string,
): GitCommit | undefined {
  return snapshot.commits.find(
    (commit) => commit.hash === hash || commit.hash.startsWith(hash),
  );
}

export function createGitActivityRenderer(
  container: HTMLElement,
  post: (message: GitActivityViewAction) => void,
) {
  const dateFormat = new Intl.DateTimeFormat(locale(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  let state: GitActivityViewState | undefined;
  let selectedHash = "";
  let selectedLabel = "";

  function selectReference(hash: string | undefined, label: string): void {
    selectedLabel = label;
    selectedHash = hash ?? "";
    const snapshot = state?.snapshot;
    if (hash && snapshot && !commitByHash(snapshot, hash)) {
      post({ type: "focus-commit", hash });
      return;
    }
    render();
    if (hash)
      container
        .querySelector<HTMLElement>('[data-commit=\"' + hash + '\"]')
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function date(value?: string): string {
    if (!value || !Number.isFinite(Date.parse(value)))
      return t("Date unavailable");
    return dateFormat.format(new Date(value));
  }

  function referenceList<T extends { hash: string; name: string }>(
    title: string,
    values: T[],
    icon: string,
    action: (value: T) => void,
    detail?: (value: T) => string,
  ): HTMLElement {
    const section = el("details", "git-ref-section");
    section.open = true;
    const heading = el("summary", "git-section-heading");
    heading.append(
      el("span", "git-section-icon", icon),
      el("span", "", title),
      el("span", "git-section-count", String(values.length)),
    );
    section.append(heading);
    const list = el("div", "git-ref-list");
    if (!values.length)
      list.append(
        el("p", "git-muted", t("No {0} found.", title.toLowerCase())),
      );
    for (const value of values) {
      const item = button("", "git-ref", () => action(value));
      if (value.hash === selectedHash) item.classList.add("active");
      item.setAttribute("aria-pressed", String(value.hash === selectedHash));
      const main = el("span", "git-ref-main");
      main.append(
        el("span", "git-ref-name", value.name),
        el("span", "git-hash", shortHash(value.hash)),
      );
      item.append(main);
      if (detail) item.append(el("span", "git-ref-detail", detail(value)));
      list.append(item);
    }
    section.append(list);
    return section;
  }

  function worktreeItem(
    worktree: GitWorktree,
    snapshot: GitActivitySnapshot,
  ): HTMLElement {
    const item = button(
      "",
      "git-worktree" + (worktree.path === snapshot.current ? " selected" : ""),
      () => post({ type: "select-worktree", path: worktree.path }),
    );
    item.classList.toggle("main-worktree", worktree.main);
    item.disabled = !worktree.available;
    item.setAttribute(
      "aria-pressed",
      String(worktree.path === snapshot.current),
    );
    const heading = el("span", "git-worktree-heading");
    heading.append(
      el("span", "git-worktree-branch", worktree.branch ?? t("Detached HEAD")),
    );
    if (worktree.main) heading.append(el("span", "git-main-pin", t("Main")));
    if (!worktree.available)
      heading.append(el("span", "git-worktree-missing", t("Unavailable")));
    const metadata = el("span", "git-worktree-path", worktree.path);
    const commit = commitByHash(snapshot, worktree.head);
    item.append(
      heading,
      metadata,
      el(
        "span",
        "git-ref-detail",
        worktree.head
          ? shortHash(worktree.head) + (commit ? "  " + commit.subject : "")
          : t("No commits yet."),
      ),
    );
    return item;
  }

  function sidebar(snapshot: GitActivitySnapshot): HTMLElement {
    const aside = el("aside", "git-sidebar");
    aside.setAttribute("aria-label", t("Git references"));

    if (state!.repositories.length > 1) {
      const repositorySection = el("section", "git-repository-picker");
      repositorySection.append(
        el("h2", "git-sidebar-title", t("Repositories")),
      );
      for (const repository of state!.repositories) {
        const item = button(
          repository.label,
          "git-repository-option" +
            (repository.root === state!.selectedRepository ? " active" : ""),
          () => post({ type: "select-repository", path: repository.root }),
        );
        item.title = repository.root;
        item.append(el("span", "git-ref-detail", repository.root));
        repositorySection.append(item);
      }
      aside.append(repositorySection);
    }

    const worktrees = el("details", "git-ref-section git-worktree-section");
    worktrees.open = true;
    const worktreeHeading = el("summary", "git-section-heading");
    worktreeHeading.append(
      el("span", "git-section-icon", "▣"),
      el("span", "", t("Worktrees")),
      el("span", "git-section-count", String(snapshot.worktrees.length)),
    );
    worktrees.append(worktreeHeading);
    const worktreeList = el("div", "git-worktree-list");
    if (!snapshot.worktrees.length)
      worktreeList.append(el("p", "git-muted", t("No worktrees found.")));
    for (const item of snapshot.worktrees)
      worktreeList.append(worktreeItem(item, snapshot));
    worktrees.append(worktreeList);
    aside.append(worktrees);

    const remoteValues = snapshot.remotes.map((remote) => ({
      name: remote.name,
      hash: remote.head?.hash ?? "",
      remote,
    }));
    const remoteSection = el("details", "git-ref-section");
    remoteSection.open = true;
    const remoteHeading = el("summary", "git-section-heading");
    remoteHeading.append(
      el("span", "git-section-icon", "⇄"),
      el("span", "", t("Remotes")),
      el("span", "git-section-count", String(remoteValues.length)),
    );
    remoteSection.append(remoteHeading);
    const remoteList = el("div", "git-ref-list");
    if (!remoteValues.length)
      remoteList.append(el("p", "git-muted", t("No remotes found.")));
    for (const value of remoteValues) {
      const item = button("", "git-ref", () =>
        selectReference(value.hash || undefined, value.remote.name),
      );
      if (value.hash && value.hash === selectedHash)
        item.classList.add("active");
      item.setAttribute(
        "aria-pressed",
        String(Boolean(value.hash && value.hash === selectedHash)),
      );
      item.append(el("span", "git-ref-name", value.remote.name));
      if (value.remote.head)
        item.append(
          el(
            "span",
            "git-ref-detail",
            t("Default branch: {0}", value.remote.head.name),
          ),
        );
      if (value.remote.fetchUrl)
        item.append(el("span", "git-ref-detail", value.remote.fetchUrl));
      if (
        value.remote.pushUrl &&
        value.remote.pushUrl !== value.remote.fetchUrl
      ) {
        item.append(
          el("span", "git-ref-detail", t("Push: {0}", value.remote.pushUrl)),
        );
      }
      remoteList.append(item);
    }
    remoteSection.append(remoteList);
    aside.append(remoteSection);

    aside.append(
      referenceList(
        "Branches",
        [
          ...snapshot.branches.local.map((item) => ({
            ...item,
            scope: t("Local"),
          })),
          ...snapshot.branches.remote.map((item) => ({
            ...item,
            scope: t("Remote"),
          })),
        ],
        "⑂",
        (item) => selectReference(item.hash, item.name),
        (item) => item.scope,
      ),
    );
    aside.append(
      referenceList(
        "Tags",
        snapshot.tags,
        "⌑",
        (item) => selectReference(item.hash, item.name),
        (item) => (item.date ? date(item.date) : shortHash(item.hash)),
      ),
    );
    aside.append(
      referenceList(
        "Stashes",
        snapshot.stashes,
        "▱",
        (item) => selectReference(item.hash, item.name),
        (item) => item.subject,
      ),
    );
    return aside;
  }

  function graph(snapshot: GitActivitySnapshot): HTMLElement {
    const section = el("section", "git-graph-card");
    const commit =
      commitByHash(snapshot, selectedHash) ??
      (!selectedLabel
        ? snapshot.commits.find(
            (item) =>
              item.hash ===
              snapshot.worktrees.find(
                (worktree) => worktree.path === snapshot.current,
              )?.head,
          )
        : undefined);
    const selection = el("header", "git-selection");
    const selectedReference =
      selectedLabel ||
      t(
        snapshot.graphMode === "reference"
          ? "Selected reference"
          : "Current worktree",
      );
    selection.append(
      el("span", "git-selection-label", selectedReference),
      el(
        "span",
        "git-selection-hash",
        commit ? shortHash(commit.hash) : t("No commit selected"),
      ),
    );
    if (commit) {
      selection.append(
        el("strong", "git-selection-subject", commit.subject),
        el(
          "span",
          "git-selection-meta",
          t("{0} · {1}", commit.author, date(commit.date)),
        ),
      );
    } else
      selection.append(
        el("p", "git-muted", t("This worktree has no commits yet.")),
      );
    section.append(selection);

    const frame = el("div", "git-graph-frame");
    const list = el("div", "git-commit-list");
    if (!snapshot.commits.length) {
      frame.append(
        el("p", "git-empty", t("This worktree has no commit history yet.")),
      );
      section.append(frame);
      return section;
    }

    const lanes: string[] = [];
    let maximumLaneCount = 1;
    const positions = new Map<string, { lane: number; row: number }>();
    for (const [row, item] of snapshot.commits.entries()) {
      let lane = lanes.indexOf(item.hash);
      if (lane < 0) {
        lane = lanes.length;
        lanes.push(item.hash);
      }
      positions.set(item.hash, { lane, row });
      if (item.parents.length) {
        const first = item.parents[0];
        const existing = lanes.indexOf(first);
        if (existing >= 0) lanes.splice(lane, 1);
        else lanes[lane] = first;
        for (const parent of item.parents.slice(1)) {
          if (!lanes.includes(parent))
            lanes.splice(Math.min(lane + 1, lanes.length), 0, parent);
        }
      } else lanes.splice(lane, 1);
      maximumLaneCount = Math.max(maximumLaneCount, lanes.length);
    }

    const rowHeight = 36;
    const gutter = Math.max(48, maximumLaneCount * 19 + 16);
    const width = gutter + 100;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "git-graph-lines");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(snapshot.commits.length * rowHeight));
    svg.setAttribute(
      "viewBox",
      "0 0 " + width + " " + snapshot.commits.length * rowHeight,
    );
    for (const item of snapshot.commits) {
      const from = positions.get(item.hash);
      if (!from) continue;
      for (const parent of item.parents) {
        const to = positions.get(parent);
        if (!to || to.row <= from.row) continue;
        const path = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "path",
        );
        const x1 = 10 + from.lane * 19;
        const x2 = 10 + to.lane * 19;
        const y1 = from.row * rowHeight + rowHeight / 2;
        const y2 = to.row * rowHeight + rowHeight / 2;
        const middle = y1 + (y2 - y1) / 2;
        path.setAttribute(
          "d",
          "M " +
            x1 +
            " " +
            y1 +
            " C " +
            x1 +
            " " +
            middle +
            ", " +
            x2 +
            " " +
            middle +
            ", " +
            x2 +
            " " +
            y2,
        );
        path.setAttribute(
          "class",
          item.parents.length > 1 ? "git-edge merge-edge" : "git-edge",
        );
        svg.append(path);
      }
    }
    for (const item of snapshot.commits) {
      const position = positions.get(item.hash)!;
      const row = button("", "git-commit-row", () =>
        selectReference(
          item.hash,
          item.refs[0] ?? t("Commit {0}", shortHash(item.hash)),
        ),
      );
      row.dataset.commit = item.hash;
      row.style.paddingInlineStart = gutter + "px";
      row.classList.toggle(
        "selected",
        item.hash === selectedHash ||
          (!selectedHash && item.hash === commit?.hash),
      );
      row.setAttribute(
        "aria-pressed",
        String(
          item.hash === selectedHash ||
            (!selectedHash && item.hash === commit?.hash),
        ),
      );
      row.title = item.hash + " · " + item.subject;
      const labels = el("span", "git-commit-labels");
      labels.append(el("span", "git-commit-dot"));
      labels.append(el("code", "git-commit-hash", shortHash(item.hash)));
      for (const ref of item.refs.slice(0, 3))
        labels.append(el("span", "git-commit-ref", ref));
      row.append(
        labels,
        el("span", "git-commit-subject", item.subject),
        el("time", "git-commit-date", date(item.date)),
      );
      const circle = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "circle",
      );
      circle.setAttribute("cx", String(10 + position.lane * 19));
      circle.setAttribute(
        "cy",
        String(position.row * rowHeight + rowHeight / 2),
      );
      circle.setAttribute(
        "r",
        item.hash === selectedHash ||
          (!selectedHash && item.hash === commit?.hash)
          ? "6"
          : "4",
      );
      circle.setAttribute(
        "class",
        "git-node" +
          (item.hash === selectedHash ||
          (!selectedHash && item.hash === commit?.hash)
            ? " selected"
            : ""),
      );
      circle.setAttribute("aria-hidden", "true");
      svg.append(circle);
      list.append(row);
    }
    list.style.setProperty("--git-gutter", gutter + "px");
    list.append(svg);
    frame.append(list);
    section.append(frame);
    return section;
  }

  function render(): void {
    if (!state) return;
    const page = el("div", "git-page");
    const header = el("header", "git-header");
    const heading = el("div", "git-header-title");
    heading.append(
      el("p", "git-eyebrow", t("PROJECT GIT ACTIVITY")),
      el("h1", "", t("Git Activity")),
      el(
        "p",
        "git-repository-path",
        state.snapshot?.root ??
          state.selectedRepository ??
          t("Choose a repository"),
      ),
    );
    const refresh = button(t("Refresh"), "git-refresh", () =>
      post({ type: "refresh" }),
    );
    refresh.disabled = Boolean(state.loading);
    refresh.setAttribute("aria-label", t("Refresh Git activity"));
    refresh.title = t("Refresh Git activity");
    header.append(heading, refresh);
    page.append(header);

    if (state.loading)
      page.append(el("div", "git-status", t("Loading Git history…")));
    if (state.error)
      page.append(el("div", "git-status git-error", state.error));
    if (state.message) page.append(el("div", "git-empty-state", state.message));
    const snapshot = state.snapshot;
    if (snapshot) {
      const layout = el("div", "git-layout");
      layout.append(sidebar(snapshot), graph(snapshot));
      page.append(layout);
    }
    container.replaceChildren(page);
  }

  function setState(next: GitActivityViewState): void {
    state = next;
    if (next.snapshot?.graphFocus) selectedHash = next.snapshot.graphFocus;
    else if (!next.loading && next.snapshot) {
      const current = next.snapshot.worktrees.find(
        (item) => item.path === next.snapshot?.current,
      );
      selectedHash = current?.head ?? "";
      if (next.snapshot.graphMode === "worktree") selectedLabel = "";
    }
    render();
  }

  return { setState };
}
