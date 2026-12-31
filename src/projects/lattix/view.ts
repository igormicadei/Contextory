import type { CatalogData, Group, Project } from "./model";
import { orderKey, pinKey, sortCards } from "./collection";
import type { CardDrop } from "./collection";
import type { ProjectMenuItem, ViewAction, ViewState } from "./view-contract";
import { projectMatches, projectText, t, useLocale } from "./i18n";
import { GROUP_THEME_TOKENS, resolveGroupColor } from "./group-colors";
import { projectIconNode } from "./project-icon";

declare function acquireVsCodeApi(): {
  getState(): Partial<Filters> | undefined;
  setState(value: Filters): void;
  postMessage(value: ViewAction): void;
};

type Filters = {
  query: string;
  group: string;
  tag: string;
  kind: string;
  updates: string;
  collapsed: string[];
  selectedRow: string;
  scrollTop: number;
  filterPanelOpen: boolean;
  showEmptyGroups: boolean;
};
const api = acquireVsCodeApi();
useLocale(document.documentElement.lang);
const filters: Filters = {
  query: "",
  group: "",
  tag: "",
  kind: "",
  updates: "",
  collapsed: [],
  selectedRow: "",
  scrollTop: 0,
  filterPanelOpen: false,
  showEmptyGroups: false,
  ...api.getState(),
};
const root = document.querySelector<HTMLElement>("#app")!;
let current: ViewState | undefined;
let snapshot = "";
let dragging: Pick<CardDrop, "kind" | "id" | "from"> | undefined;
let pendingState: ViewState | undefined;
let sequence = 0;
let queuedRender = false;
let filterPanelOpen = filters.filterPanelOpen;
let scrollFrame = 0;
let menu:
  | {
      element: HTMLElement;
      opener: HTMLButtonElement;
      requestId: number;
      projectId: string;
      groupId?: string;
      x: number;
      y: number;
      section?: string;
    }
  | undefined;
let groupMenu:
  | {
      element: HTMLElement;
      opener: HTMLElement;
      groupId: string;
      x: number;
      y: number;
    }
  | undefined;
let toolbarMenu:
  | { element: HTMLElement; opener: HTMLButtonElement }
  | undefined;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function action(
  label: string,
  message: ViewAction,
  style?: string,
): HTMLButtonElement {
  const button = element("button", style, label);
  button.type = "button";
  button.addEventListener("click", () => api.postMessage(message));
  return button;
}

function clear(): void {
  filters.query =
    filters.group =
    filters.tag =
    filters.kind =
    filters.updates =
      "";
  api.setState(filters);
  render();
}

function clearSelectedCard(): void {
  if (!filters.selectedRow) return;
  filters.selectedRow = "";
  api.setState(filters);
  const row = root.querySelector<HTMLElement>(".project-row.selected");
  row?.classList.remove("selected");
  row?.removeAttribute("aria-current");
  const description = row?.querySelector<HTMLElement>(".project-summary");
  if (description) description.hidden = true;
  const tags = row?.querySelector<HTMLElement>(".row-tags");
  if (tags) tags.hidden = true;
  row?.querySelector(".project-name")?.setAttribute("aria-expanded", "false");
}

function groupOptions(
  groups: Group[],
  parent?: string,
  depth = 0,
): [string, string][] {
  return groups
    .filter((group) => group.parent === parent)
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((group) => [
      [group.id, "  ".repeat(depth) + group.name] as [string, string],
      ...groupOptions(groups, group.id, depth + 1),
    ]);
}

function descendants(groups: Group[], id: string): Set<string> {
  const values = new Set([id]);
  for (const group of groupOptions(groups, id)) values.add(group[0]);
  return values;
}

function facet(
  id: "group" | "tag" | "kind" | "updates",
  label: string,
  options: [string, string][],
): HTMLLabelElement {
  const wrapper = element("label", "facet");
  wrapper.append(element("span", "field-label", label));
  const input = element("select");
  input.id = "filter-" + id;
  const all = {
    group: "All groups",
    tag: "All tags",
    kind: "All targets",
    updates: "All updates",
  };
  for (const [value, text] of [["", t(all[id])], ...options]) {
    const option = element("option", "", text);
    option.value = value;
    input.append(option);
  }
  input.value = filters[id];
  input.addEventListener("change", () => {
    filters[id] = input.value;
    api.setState(filters);
    render();
  });
  wrapper.append(input);
  return wrapper;
}

function updateCount(data: CatalogData, project?: Project): number {
  return data.dependencies.filter(
    (item) =>
      item.status === "available" &&
      (!project ||
        item.consumerId === project.id ||
        project.targets.some((target) => target.label === item.root)),
  ).length;
}

function closeToolbarMenu(restore = true): void {
  if (!toolbarMenu) return;
  const active = toolbarMenu;
  toolbarMenu = undefined;
  active.element.remove();
  active.opener.setAttribute("aria-expanded", "false");
  if (restore) active.opener.focus();
}

function openToolbarMenu(opener: HTMLButtonElement, data: CatalogData): void {
  closeGroupMenu(false);
  closeToolbarMenu(false);
  const popup = element("div", "project-menu toolbar-menu");
  popup.setAttribute("role", "menu");
  popup.setAttribute("aria-label", t("More actions"));
  popup.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      closeToolbarMenu();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...popup.querySelectorAll<HTMLButtonElement>("button")];
    if (!items.length) return;
    const currentIndex = items.findIndex((item) =>
      item.hasAttribute("data-active"),
    );
    const index =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : event.key === "ArrowDown"
            ? (currentIndex + 1) % items.length
            : currentIndex < 0
              ? items.length - 1
              : (currentIndex - 1 + items.length) % items.length;
    highlightMenuItem(popup, items[index]);
  });
  const choices: { label: string; message: ViewAction }[] = [
    { label: t("New group"), message: { type: "group" } },
    data.layout?.sort === "custom"
      ? {
          label: t("Sort Alphabetically"),
          message: { type: "sort", sort: "alphabetical" },
        }
      : {
          label: t("Use Custom Order"),
          message: { type: "sort", sort: "custom" },
        },
    {
      label: t(
        data.discovery.folder
          ? "Change projects folder"
          : "Set projects folder",
      ),
      message: { type: "default" },
    },
    {
      label: t("Import projects from folder"),
      message: { type: "import-projects" },
    },
  ];
  if (data.dependencies.length)
    choices.push({
      label: t(current?.busy ? "Checking…" : "Check updates"),
      message: { type: "refresh" },
    });
  for (const choice of choices) {
    const item = element("button", "menu-item", choice.label);
    item.type = "button";
    item.disabled = choice.message.type === "refresh" && Boolean(current?.busy);
    item.tabIndex = -1;
    item.setAttribute("role", "menuitem");
    item.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "touch" && !item.hasAttribute("data-active"))
        highlightMenuItem(popup, item);
    });
    item.addEventListener("click", () => {
      closeToolbarMenu(false);
      api.postMessage(choice.message);
    });
    popup.append(item);
  }
  opener.setAttribute("aria-expanded", "true");
  opener.parentElement?.append(popup);
  toolbarMenu = { element: popup, opener };
  const first = popup.querySelector("button");
  if (first) highlightMenuItem(popup, first);
}

function render(): void {
  if (!current) return;
  const focus = document.activeElement?.id;
  const existingResults = root.querySelector<HTMLElement>(".results");
  if (existingResults) {
    filters.scrollTop = existingResults.scrollTop;
    api.setState(filters);
  }
  const scrollTop = filters.scrollTop;
  const data = current.data;
  closeToolbarMenu(false);
  const header = element("header", "toolbar");
  const top = element("div", "toolbar-top");
  top.append(element("span", "toolbar-title", t("Lattix: Projects")));
  const toolbarActions = element("div", "toolbar-actions");
  const addProject = action("+", { type: "add-project" }, "icon-button");
  addProject.id = "add-project";
  addProject.title = t("Add Project");
  addProject.setAttribute("aria-label", t("Add Project"));
  const more = element("button", "icon-button", "⋯");
  more.type = "button";
  more.id = "more-actions";
  more.title = t("More actions");
  more.setAttribute("aria-label", t("More actions"));
  more.setAttribute("aria-haspopup", "menu");
  more.setAttribute("aria-expanded", "false");
  more.addEventListener("click", () => {
    if (toolbarMenu?.opener === more) closeToolbarMenu();
    else openToolbarMenu(more, data);
  });
  toolbarActions.append(addProject, more);
  top.append(toolbarActions);

  const searchRow = element("div", "search-row");
  const label = element("label", "search");
  label.append(element("span", "visually-hidden", t("Search projects")));
  const search = element("input");
  search.id = "search";
  search.type = "search";
  search.placeholder = t("Search projects");
  search.value = filters.query;
  search.addEventListener("input", () => {
    filters.query = search.value;
    api.setState(filters);
    const allChip = document.getElementById("filter-all");
    const active = Boolean(
      filters.query ||
        filters.group ||
        filters.tag ||
        filters.kind ||
        filters.updates,
    );
    allChip?.classList.toggle("on", !active);
    allChip?.setAttribute("aria-pressed", String(!active));
    renderResults();
  });
  label.append(search);
  searchRow.append(label);
  const filterButton = element("button", "icon-button filter-button");
  filterButton.type = "button";
  filterButton.id = "toggle-filters";
  filterButton.title = t("Filters");
  filterButton.setAttribute("aria-label", t("Filters"));
  filterButton.setAttribute("aria-controls", "filter-panel");
  filterButton.setAttribute("aria-expanded", String(filterPanelOpen));
  filterButton.classList.toggle(
    "active-filter",
    Boolean(
      filters.group ||
        filters.tag ||
        filters.kind ||
        filters.updates ||
        filters.showEmptyGroups,
    ),
  );
  filterButton.addEventListener("click", () => {
    filterPanelOpen = !filterPanelOpen;
    filters.filterPanelOpen = filterPanelOpen;
    api.setState(filters);
    render();
    document.getElementById("toggle-filters")?.focus();
  });
  searchRow.append(filterButton);

  const tags = [
    ...new Map(
      data.projects
        .flatMap((project) => project.metadata.tags ?? [])
        .map((tag) => [tag.toLowerCase(), tag]),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  const facets = element("div", "facets");
  facets.append(
    facet("group", t("Groups"), groupOptions(data.groups)),
    facet("tag", t("Tags"), tags),
    facet("kind", t("Targets"), [
      ["folder", t("Folders")],
      ["workspace", t("Workspaces")],
      ["package", t("Packages")],
    ]),
    facet("updates", t("Updates"), [
      ["available", t("Updates available")],
      ["unknown", t("Status unknown")],
    ]),
  );
  const emptyGroups = element("label", "facet-toggle");
  const emptyGroupsInput = element("input");
  emptyGroupsInput.type = "checkbox";
  emptyGroupsInput.checked = Boolean(filters.showEmptyGroups);
  emptyGroupsInput.addEventListener("change", () => {
    filters.showEmptyGroups = emptyGroupsInput.checked;
    api.setState(filters);
    renderResults();
  });
  emptyGroups.append(
    emptyGroupsInput,
    element("span", "", t("Show empty groups")),
  );
  facets.append(emptyGroups);
  facets.id = "filter-panel";
  facets.hidden = !filterPanelOpen;
  const chips = element("div", "filter-chips");
  const filtering = Boolean(
    filters.query ||
      filters.group ||
      filters.tag ||
      filters.kind ||
      filters.updates,
  );
  const chip = (
    id: string,
    labelText: string,
    active: boolean,
    onClick: () => void,
  ) => {
    const button = element("button", "chip" + (active ? " on" : ""), labelText);
    button.type = "button";
    button.id = id;
    button.setAttribute("aria-pressed", String(active));
    button.addEventListener("click", onClick);
    chips.append(button);
  };
  chip("filter-all", t("All"), !filtering, () => {
    filterPanelOpen = false;
    filters.filterPanelOpen = false;
    clear();
  });
  const updates = updateCount(data);
  chip(
    "filter-updates",
    t(updates ? "Updates {0}" : "Updates", ...(updates ? [updates] : [])),
    filters.updates === "available",
    () => {
      filters.updates = filters.updates === "available" ? "" : "available";
      api.setState(filters);
      render();
    },
  );
  chip("filter-targets", t("Targets"), Boolean(filters.kind), () => {
    filterPanelOpen = true;
    filters.filterPanelOpen = true;
    api.setState(filters);
    render();
    document.getElementById("filter-kind")?.focus();
  });
  chip("filter-tags", t("Tags"), Boolean(filters.tag), () => {
    filterPanelOpen = true;
    filters.filterPanelOpen = true;
    api.setState(filters);
    render();
    document.getElementById("filter-tag")?.focus();
  });

  header.append(top, searchRow, chips, facets);
  if (current.discoveryCount) {
    const review = element("div", "review");
    review.append(
      element("span", "", t("{0} new projects found", current.discoveryCount)),
      action(t("Review"), { type: "review" }, "button highlight"),
    );
    header.append(review);
  }

  const results = element("section", "results");
  results.setAttribute("aria-label", t("Project collection"));
  const footer = element("footer", "view-footer");
  footer.append(
    element(
      "span",
      "",
      t(
        data.projects.length === 1 ? "{0} project" : "{0} projects",
        data.projects.length,
      ),
    ),
  );
  if (updates) {
    footer.append(
      element(
        "span",
        "footer-updates",
        t(
          updates === 1 ? "{0} update available" : "{0} updates available",
          updates,
        ),
      ),
    );
  }
  root.replaceChildren(header, results, footer);
  results.addEventListener(
    "scroll",
    () => {
      filters.scrollTop = results.scrollTop;
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        api.setState(filters);
      });
    },
    { passive: true },
  );
  renderResults();
  results.scrollTop = scrollTop;
  filters.scrollTop = results.scrollTop;
  api.setState(filters);
  if (focus) document.getElementById(focus)?.focus();
}

function finishDrag(): void {
  dragging = undefined;
  root.classList.remove("dragging-project");
  root
    .querySelectorAll(".drop-target, .drop-before, .drop-after")
    .forEach((target) =>
      target.classList.remove("drop-target", "drop-before", "drop-after"),
    );
  if (pendingState) {
    const state = pendingState;
    pendingState = undefined;
    acceptState(state);
  }
}

function draggableCard(
  node: HTMLElement,
  source: NonNullable<typeof dragging>,
): void {
  node.draggable = true;
  node.addEventListener("dragstart", (event) => {
    dragging = source;
    event.dataTransfer?.setData("text/plain", source.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
    root.classList.toggle("dragging-project", source.kind === "project");
  });
  node.addEventListener("dragend", finishDrag);
}

function dropArea(
  area: HTMLElement,
  target: (source: NonNullable<typeof dragging>) => CardDrop | undefined,
): void {
  const clear = () =>
    area.classList.remove("drop-target", "drop-before", "drop-after");
  const before = (event: DragEvent) => {
    const bounds = area.getBoundingClientRect();
    return event.clientY < bounds.top + bounds.height / 2;
  };
  area.addEventListener("dragover", (event) => {
    const drop = dragging && target(dragging);
    if (!drop) return;
    event.stopPropagation();
    if (!drop.anchor && drop.from === drop.parent) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    clear();
    area.classList.add(
      drop.anchor
        ? before(event)
          ? "drop-before"
          : "drop-after"
        : "drop-target",
    );
  });
  area.addEventListener("dragleave", (event) => {
    if (!area.contains(event.relatedTarget as Node | null)) clear();
  });
  area.addEventListener("drop", (event) => {
    const drop = dragging && target(dragging);
    if (!drop) return;
    event.preventDefault();
    event.stopPropagation();
    api.postMessage({ type: "drop", drop: { ...drop, before: before(event) } });
    finishDrag();
  });
}

function card(
  data: CatalogData,
  project: Project,
  groupId?: string,
  pinned = false,
): HTMLElement {
  const title = projectText(project.metadata, "title");
  const cardId = project.id + "-" + (groupId ?? "ungrouped");
  const selected = filters.selectedRow === cardId;
  const node = element(
    "article",
    "project-row" + (selected ? " selected" : ""),
  );
  const inWorkspace = current?.activeProjectIds.includes(project.id);
  if (inWorkspace) {
    node.classList.add("workspace-project");
    node.title = t("Open in the current workspace");
    node.setAttribute(
      "aria-label",
      t("{0} · Open in the current workspace", title),
    );
  }
  node.dataset.cardId = cardId;
  const hasInstallActions = Boolean(
    project.metadata.install?.length ||
      project.metadata.localPackages?.length ||
      project.metadata.extension?.vsix?.length,
  );
  if (hasInstallActions) node.dataset.install = "true";
  if (selected) node.setAttribute("aria-current", "true");
  const drag = pinned
    ? ({ kind: "pinned", id: pinKey("project", project.id) } as const)
    : ({ kind: "project", id: project.id, from: groupId } as const);
  draggableCard(node, drag);
  dropArea(node, (source) =>
    source.kind === drag.kind && source.id !== drag.id
      ? { ...source, anchor: drag.id, parent: groupId }
      : undefined,
  );
  const selectCard = () => {
    filters.selectedRow = filters.selectedRow === cardId ? "" : cardId;
    api.setState(filters);
    renderResults();
  };
  node.addEventListener("click", (event) => {
    if (event.target instanceof Element && !event.target.closest("button, a"))
      selectCard();
  });
  const avatar = element(
    "span",
    "project-avatar",
    [...title.trim()][0]?.toLocaleUpperCase() ?? "?",
  );
  avatar.setAttribute("aria-hidden", "true");
  const icon = projectIconNode(project.metadata.icon);
  if (icon) avatar.replaceChildren(icon);
  const group = groupId
    ? data.groups.find((item) => item.id === groupId)
    : undefined;
  const color = group ? resolveGroupColor(group, data.groups) : undefined;
  if (color)
    avatar.style.setProperty(
      "--project-accent",
      `var(--group-level-accent, var(--vscode-${GROUP_THEME_TOKENS[color]}, var(--vscode-focusBorder)))`,
    );

  const content = element("div", "project-info");
  const line = element("div", "project-heading");
  const details = element("button", "project-name", title);
  details.type = "button";
  details.title = t("Select project {0}", title);
  details.setAttribute("aria-label", details.title);
  details.setAttribute("aria-expanded", String(selected));
  details.addEventListener("click", selectCard);
  line.append(details);
  const observedVersion = current?.versions[project.id];
  const version = project.metadata.version ?? observedVersion;
  if (version) {
    const pill = element("span", "project-version", version);
    pill.title =
      observedVersion && observedVersion !== version
        ? t(
            "Project version {0} · Detected version {1}",
            version,
            observedVersion,
          )
        : t("Project version {0}", version);
    line.append(pill);
  }
  const updates = updateCount(data, project);
  if (updates)
    line.append(
      action(
        t(updates === 1 ? "{0} update" : "{0} updates", updates),
        { type: "updates", projectId: project.id },
        "badge update",
      ),
    );
  content.append(line);

  const description = projectText(project.metadata, "description");
  let tags: HTMLDivElement | undefined;
  if (description) {
    const text = element("p", "project-summary", description);
    text.id = "description-" + cardId;
    text.hidden = !selected;
    details.setAttribute("aria-controls", text.id);
    content.append(text);
  }

  tags = element("div", "row-tags");
  for (const tag of project.metadata.tags ?? []) {
    const button = element("button", "badge tag", tag);
    button.type = "button";
    const hash = [...tag.normalize("NFKC").toLowerCase()].reduce(
      (value, letter) => Math.imul(value ^ letter.codePointAt(0)!, 16777619),
      2166136261,
    );
    button.dataset.tone = String((hash >>> 0) % 7);
    button.setAttribute("aria-label", t("Filter by tag {0}", tag));
    button.addEventListener("click", () => {
      filters.tag = tag.toLowerCase();
      api.setState(filters);
      render();
    });
    tags.append(button);
  }
  if (project.targets.some((target) => target.kind === "workspace"))
    tags.append(element("span", "badge", t("Workspace")));
  if (tags.childElementCount) {
    tags.hidden = !selected;
    content.append(tags);
  }

  const actions = element("div", "project-row-actions");
  const detailsAction = element("button", "row-action", t("Details"));
  detailsAction.type = "button";
  detailsAction.title = t("View details for {0}", title);
  detailsAction.addEventListener("click", () =>
    api.postMessage({ type: "details", projectId: project.id, groupId }),
  );
  actions.append(detailsAction);
  if (hasInstallActions) {
    const install = element("button", "row-action", t("Install"));
    install.type = "button";
    install.setAttribute(
      "aria-label",
      t("Install and downloads for {0}", title),
    );
    install.addEventListener("click", () => {
      const bounds = install.getBoundingClientRect();
      openMenu(
        install,
        project,
        groupId,
        bounds.left,
        bounds.bottom + 2,
        "install",
      );
    });
    actions.append(install);
  }
  const more = element("button", "icon-button more", "⋯");
  more.type = "button";
  more.id = "more-" + cardId;
  more.setAttribute("aria-label", t("Actions for {0}", title));
  more.setAttribute("aria-haspopup", "menu");
  more.setAttribute("aria-expanded", "false");
  more.title = t("Project actions");
  const openAtButton = () => {
    const bounds = more.getBoundingClientRect();
    openMenu(more, project, groupId, bounds.left, bounds.bottom + 2);
  };
  more.addEventListener("click", () => {
    if (menu?.opener === more) closeMenu();
    else openAtButton();
  });
  node.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (!event.clientX && !event.clientY) openAtButton();
    else openMenu(more, project, groupId, event.clientX, event.clientY);
  });
  more.addEventListener("keydown", (event) => {
    if (
      event.key === "ArrowDown" ||
      (event.shiftKey && event.key === "F10") ||
      event.key === "ContextMenu"
    ) {
      event.preventDefault();
      openAtButton();
    }
  });
  actions.append(more);
  node.append(avatar, content, actions);
  return node;
}

function positionMenu(): void {
  if (!menu) return;
  const box = menu.element.getBoundingClientRect();
  menu.element.style.left =
    Math.max(4, Math.min(menu.x, window.innerWidth - box.width - 4)) + "px";
  menu.element.style.top =
    Math.max(4, Math.min(menu.y, window.innerHeight - box.height - 4)) + "px";
}

function closeMenu(restore = true): void {
  if (!menu) return;
  const { opener, element: popup } = menu;
  menu = undefined;
  popup.remove();
  opener.setAttribute("aria-expanded", "false");
  if (queuedRender) {
    queuedRender = false;
    render();
  }
  if (restore) document.getElementById(opener.id)?.focus();
}

function highlightMenuItem(popup: HTMLElement, item: HTMLButtonElement): void {
  const previous = popup.querySelector<HTMLButtonElement>(
    ".menu-item[data-active]",
  );
  if (previous && previous !== item) {
    previous.removeAttribute("data-active");
    previous.tabIndex = -1;
  }
  item.setAttribute("data-active", "");
  item.tabIndex = 0;
  item.focus({ preventScroll: true });
}

function positionGroupMenu(): void {
  if (!groupMenu) return;
  const box = groupMenu.element.getBoundingClientRect();
  groupMenu.element.style.left =
    Math.max(4, Math.min(groupMenu.x, window.innerWidth - box.width - 4)) +
    "px";
  groupMenu.element.style.top =
    Math.max(4, Math.min(groupMenu.y, window.innerHeight - box.height - 4)) +
    "px";
}

function closeGroupMenu(restore = true): void {
  if (!groupMenu) return;
  const active = groupMenu;
  groupMenu = undefined;
  active.element.remove();
  active.opener.setAttribute("aria-expanded", "false");
  if (queuedRender) {
    queuedRender = false;
    render();
  }
  if (restore) active.opener.focus();
}

function openGroupMenu(
  opener: HTMLElement,
  groupId: string,
  name: string,
  x: number,
  y: number,
): void {
  closeGroupMenu(false);
  closeMenu(false);
  closeToolbarMenu(false);
  const popup = element("div", "project-menu");
  popup.setAttribute("role", "menu");
  popup.setAttribute("aria-label", t("Group actions for {0}", name));
  popup.tabIndex = -1;
  popup.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      closeGroupMenu();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...popup.querySelectorAll<HTMLButtonElement>("button")];
    if (!items.length) return;
    const current = items.findIndex((item) => item.hasAttribute("data-active"));
    const index =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : event.key === "ArrowDown"
            ? (current + 1) % items.length
            : current < 0
              ? items.length - 1
              : (current - 1 + items.length) % items.length;
    highlightMenuItem(popup, items[index]);
  });
  const addItem = (label: string, message: ViewAction) => {
    const item = element("button", "menu-item", label);
    item.type = "button";
    item.tabIndex = -1;
    item.setAttribute("role", "menuitem");
    item.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "touch" && !item.hasAttribute("data-active"))
        highlightMenuItem(popup, item);
    });
    item.addEventListener("click", () => {
      closeGroupMenu(false);
      api.postMessage(message);
    });
    popup.append(item);
  };
  addItem(t("Add subgroup"), { type: "group", groupId });
  const pinned =
    current?.data.layout?.pins.includes(pinKey("group", groupId)) ?? false;
  addItem(t(pinned ? "Unpin from Top" : "Pin to Top"), {
    type: "group-pin",
    groupId,
    pinned: !pinned,
  });
  addItem(t("Remove group"), { type: "group-remove", groupId });
  document.body.append(popup);
  groupMenu = { element: popup, opener, groupId, x, y };
  opener.setAttribute("aria-expanded", "true");
  positionGroupMenu();
  const first = popup.querySelector("button");
  if (first) highlightMenuItem(popup, first);
}

function openMenu(
  opener: HTMLButtonElement,
  project: Project,
  groupId: string | undefined,
  x: number,
  y: number,
  section?: string,
): void {
  closeGroupMenu(false);
  closeMenu(false);
  const popup = element("div", "project-menu");
  const requestId = ++sequence;
  popup.setAttribute("role", "menu");
  popup.setAttribute(
    "aria-label",
    section
      ? t(
          "Install and downloads for {0}",
          projectText(project.metadata, "title"),
        )
      : t("Actions for {0}", projectText(project.metadata, "title")),
  );
  popup.tabIndex = -1;
  popup.append(element("div", "menu-status", t("Loading actions…")));
  popup.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      closeMenu();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...popup.querySelectorAll<HTMLButtonElement>("button")];
    if (!items.length) return;
    const current = items.findIndex((item) => item.hasAttribute("data-active"));
    const index =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : event.key === "ArrowDown"
            ? (current + 1) % items.length
            : current < 0
              ? items.length - 1
              : (current - 1 + items.length) % items.length;
    highlightMenuItem(popup, items[index]);
    items[index].scrollIntoView({ block: "nearest" });
  });
  document.body.append(popup);
  menu = {
    element: popup,
    opener,
    requestId,
    projectId: project.id,
    groupId,
    x,
    y,
    section,
  };
  opener.setAttribute("aria-expanded", "true");
  positionMenu();
  popup.focus({ preventScroll: true });
  api.postMessage({ type: "menu", projectId: project.id, groupId, requestId });
}

function populateMenu(requestId: number, items: ProjectMenuItem[]): void {
  const active = menu;
  if (!active || active.requestId !== requestId) return;
  const popup = active.element;
  const content = document.createDocumentFragment();
  let section = "";
  const visible = active.section
    ? items.filter((item) => item.section === active.section)
    : items;
  if (!visible.length) {
    popup.replaceChildren(
      element(
        "div",
        "menu-status",
        t("No install actions are available for this project."),
      ),
    );
    return;
  }
  for (const item of visible) {
    if (section && section !== item.section) {
      const separator = element("div", "menu-divider");
      separator.setAttribute("role", "separator");
      content.append(separator);
    }
    section = item.section;
    const command = element("button", "menu-item", item.label);
    command.type = "button";
    command.tabIndex = -1;
    command.setAttribute("role", "menuitem");
    if (item.description)
      command.append(element("span", "menu-description", item.description));
    command.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "touch" && !command.hasAttribute("data-active"))
        highlightMenuItem(popup, command);
    });
    command.addEventListener("click", () => {
      closeMenu();
      api.postMessage({
        type: "project-action",
        projectId: active.projectId,
        groupId: active.groupId,
        action: item.value,
      });
    });
    content.append(command);
  }
  popup.replaceChildren(content);
  positionMenu();
  const first = popup.querySelector("button");
  if (first) highlightMenuItem(popup, first);
}

document.addEventListener("pointerdown", (event) => {
  if (
    menu &&
    !menu.element.contains(event.target as Node) &&
    !menu.opener.contains(event.target as Node)
  )
    closeMenu(false);
  if (
    groupMenu &&
    !groupMenu.element.contains(event.target as Node) &&
    !groupMenu.opener.contains(event.target as Node)
  )
    closeGroupMenu(false);
  if (
    toolbarMenu &&
    !toolbarMenu.element.contains(event.target as Node) &&
    !toolbarMenu.opener.contains(event.target as Node)
  )
    closeToolbarMenu(false);
  const targetRow =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>(".project-row")
      : null;
  if (!targetRow || targetRow.dataset.cardId !== filters.selectedRow)
    clearSelectedCard();
});
document.addEventListener("focusin", (event) => {
  const targetRow =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>(".project-row")
      : null;
  if (!targetRow || targetRow.dataset.cardId !== filters.selectedRow)
    clearSelectedCard();
});
window.addEventListener("resize", () => {
  positionMenu();
  positionGroupMenu();
});
window.addEventListener("blur", () => {
  closeMenu(false);
  closeGroupMenu(false);
  closeToolbarMenu(false);
  clearSelectedCard();
});

function renderResults(): void {
  if (!current) return;
  const results = root.querySelector<HTMLElement>(".results");
  if (!results) return;
  const { data } = current;
  const { projects, placements, groups } = data;
  const savedOrder =
    data.layout?.sort === "custom" ? data.layout.order : undefined;
  const pins = new Set(data.layout?.pins);
  const grouping = filters.group
    ? descendants(groups, filters.group)
    : undefined;
  const groupsById = new Map(groups.map((group) => [group.id, group]));
  const childrenByParent = new Map<string | undefined, Group[]>();
  for (const group of groups) {
    const children = childrenByParent.get(group.parent) ?? [];
    children.push(group);
    childrenByParent.set(group.parent, children);
  }
  const groupsWithChildren = new Set(groups.map((group) => group.parent));
  const occupiedGroups = new Set(
    placements.map((placement) => placement.groupId),
  );
  const canDropInEmptyGroup = (id: string) =>
    !occupiedGroups.has(id) && !groupsWithChildren.has(id);
  const query = filters.query.trim().toLowerCase();
  const selected = projects.filter(
    (project) =>
      (!query || projectMatches(project.metadata, query)) &&
      (!filters.tag ||
        project.metadata.tags?.some(
          (tag) => tag.toLowerCase() === filters.tag,
        )) &&
      (!filters.kind ||
        (filters.kind === "package"
          ? project.metadata.install?.length ||
            project.metadata.localPackages?.length
          : project.targets.some((item) => item.kind === filters.kind))) &&
      (!filters.updates ||
        (filters.updates === "available"
          ? updateCount(data, project)
          : data.dependencies.some(
              (item) =>
                item.consumerId === project.id &&
                (item.status === "unknown" || item.status === "failed"),
            ))) &&
      (!grouping ||
        placements.some(
          (item) => item.projectId === project.id && grouping.has(item.groupId),
        )),
  );
  const fragment = document.createDocumentFragment();
  const status = element("div", "status");
  const total = element(
    "span",
    "",
    t(selected.length === 1 ? "{0} project" : "{0} projects", selected.length),
  );
  total.setAttribute("aria-live", "polite");
  status.append(total);
  const filtering = Boolean(
    query || filters.group || filters.tag || filters.kind || filters.updates,
  );
  if (filtering) {
    const reset = element("button", "button quiet", t("Clear filters"));
    reset.addEventListener("click", clear);
    status.append(reset);
  }
  if (filtering) fragment.append(status);
  if (
    !selected.length &&
    !(filters.group && canDropInEmptyGroup(filters.group))
  ) {
    const empty = element(
      "p",
      "empty",
      filtering
        ? t("No projects match these filters.")
        : t("Add a folder or workspace to start your collection."),
    );
    fragment.append(empty);
  }

  function section(
    name: string,
    id: string | undefined,
    members: Project[],
    depth: number,
    pinned = false,
  ): HTMLElement {
    const group = element("section", "group depth-" + Math.min(depth, 4));
    const savedGroup = id ? groupsById.get(id) : undefined;
    if (savedGroup) {
      const color = resolveGroupColor(savedGroup, groups);
      group.dataset.color = color;
      group.style.setProperty(
        "--group-accent",
        `var(--vscode-${GROUP_THEME_TOKENS[color]}, var(--vscode-focusBorder))`,
      );
    }
    const key = id ?? "ungrouped";
    const collapsed = filters.collapsed.includes(key) && !filtering;
    const heading = element("div", "group-heading");
    if (savedGroup) {
      const drag = pinned
        ? ({ kind: "pinned", id: pinKey("group", savedGroup.id) } as const)
        : ({
            kind: "group",
            id: savedGroup.id,
            from: savedGroup.parent,
          } as const);
      draggableCard(heading, drag);
      dropArea(heading, (source) =>
        source.kind === drag.kind &&
        source.id !== drag.id &&
        source.from === ("from" in drag ? drag.from : undefined)
          ? { ...source, anchor: drag.id, parent: source.from }
          : undefined,
      );
    }
    const toggle = element("button", "group-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.setAttribute(
      "aria-label",
      t(collapsed ? "Expand {0}" : "Collapse {0}", name),
    );
    toggle.addEventListener("click", () => {
      const nextCollapsed = !collapsed;
      filters.collapsed = nextCollapsed
        ? [...new Set([...filters.collapsed, key])]
        : filters.collapsed.filter((item) => item !== key);
      api.setState(filters);
      if (id)
        api.postMessage({
          type: "group-collapse",
          groupId: id,
          collapsed: nextCollapsed,
        });
      renderResults();
      document.getElementById("group-" + key)?.focus();
    });
    toggle.id = "group-" + key;
    const chevron = element("span", "chevron");
    chevron.setAttribute("aria-hidden", "true");
    toggle.append(chevron);
    heading.append(toggle);
    if (savedGroup && depth === 0) {
      const swatch = element("span", "group-swatch");
      swatch.setAttribute("aria-hidden", "true");
      heading.append(swatch);
    }
    const groupName = savedGroup
      ? element("button", "group-name", name)
      : element("span", "group-name", name);
    if (savedGroup && id) {
      (groupName as HTMLButtonElement).type = "button";
      groupName.setAttribute("aria-haspopup", "menu");
      groupName.setAttribute("aria-expanded", "false");
      groupName.title = t("Group actions for {0}", name);
      groupName.addEventListener("click", () => {
        const bounds = groupName.getBoundingClientRect();
        openGroupMenu(groupName, id, name, bounds.left, bounds.bottom + 2);
      });
      groupName.addEventListener("keydown", (event) => {
        if (
          event.key !== "ContextMenu" &&
          !(event.shiftKey && event.key === "F10")
        )
          return;
        event.preventDefault();
        const bounds = groupName.getBoundingClientRect();
        openGroupMenu(groupName, id, name, bounds.left, bounds.bottom + 2);
      });
    }
    heading.append(groupName);
    if (members.length)
      heading.append(element("span", "group-count", String(members.length)));
    group.append(heading);
    const empty = id && canDropInEmptyGroup(id);
    if (!collapsed && (members.length || empty)) {
      const list = element("div", "group-projects");
      const ordered = sortCards(
        members,
        (project) => projectText(project.metadata, "title"),
        savedOrder?.[orderKey("project", id)],
      );
      for (const project of ordered) list.append(card(data, project, id));
      if (empty)
        list.append(element("p", "drop-placeholder", t("Drop projects here")));
      group.append(list);
    }
    if (
      !collapsed &&
      id &&
      (childrenByParent.get(id) ?? []).some((child) =>
        visibleGroups.has(child.id),
      )
    ) {
      const nested = element("div", "group-children");
      appendGroups(id, depth + 1, nested);
      if (nested.childElementCount) group.append(nested);
    }
    if (savedGroup && id)
      group.addEventListener("contextmenu", (event) => {
        if (
          event.target instanceof Element &&
          event.target.closest(".project-row")
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        const bounds = heading.getBoundingClientRect();
        openGroupMenu(
          groupName,
          id,
          name,
          event.clientX || bounds.left,
          event.clientY || bounds.bottom + 2,
        );
      });
    dropArea(group, (source) =>
      source.kind === "project" ? { ...source, parent: id } : undefined,
    );
    return group;
  }

  const placementGroups = new Map<string, string[]>();
  for (const placement of placements) {
    const ids = placementGroups.get(placement.projectId) ?? [];
    ids.push(placement.groupId);
    placementGroups.set(placement.projectId, ids);
  }
  const ungrouped: Project[] = [];
  const membersByGroup = new Map<string, Project[]>();
  const visibleGroups = new Set(filters.group ? [filters.group] : []);
  for (
    let parent = filters.group
      ? groupsById.get(filters.group)?.parent
      : undefined;
    parent;
    parent = groupsById.get(parent)?.parent
  ) {
    visibleGroups.add(parent);
  }
  for (const project of selected) {
    const pinned = pins.has(pinKey("project", project.id));
    const groupIds = placementGroups.get(project.id);
    if (!groupIds) {
      if (!pinned) ungrouped.push(project);
      continue;
    }
    for (const id of groupIds) {
      if (!pinned) {
        const members = membersByGroup.get(id) ?? [];
        members.push(project);
        membersByGroup.set(id, members);
      }
      for (
        let parent: string | undefined = id;
        parent && !visibleGroups.has(parent);
        parent = groupsById.get(parent)?.parent
      ) {
        visibleGroups.add(parent);
      }
    }
  }
  if (filters.showEmptyGroups) {
    const emptyBranch = filters.group
      ? descendants(groups, filters.group)
      : new Set(groups.map((group) => group.id));
    for (const id of emptyBranch) visibleGroups.add(id);
  }
  function appendGroups(
    parent: string | undefined,
    depth: number,
    container: DocumentFragment | HTMLElement,
  ): void {
    const siblings = sortCards(
      childrenByParent.get(parent) ?? [],
      (group) => group.name,
      savedOrder?.[orderKey("group", parent)],
    );
    for (const group of siblings) {
      if (pins.has(pinKey("group", group.id))) continue;
      if (visibleGroups.has(group.id))
        container.append(
          section(
            group.name,
            group.id,
            membersByGroup.get(group.id) ?? [],
            depth,
          ),
        );
    }
  }
  const pinnedItems = [
    ...selected
      .filter((project) => pins.has(pinKey("project", project.id)))
      .map((project) => ({
        id: pinKey("project", project.id),
        label: projectText(project.metadata, "title"),
        render: () => card(data, project, undefined, true),
      })),
    ...groups
      .filter(
        (group) =>
          pins.has(pinKey("group", group.id)) &&
          (!filtering || visibleGroups.has(group.id)),
      )
      .map((group) => ({
        id: pinKey("group", group.id),
        label: group.name,
        render: () =>
          section(
            group.name,
            group.id,
            membersByGroup.get(group.id) ?? [],
            0,
            true,
          ),
      })),
  ];
  if (pinnedItems.length) {
    const pinned = element("section", "pinned-cards");
    pinned.append(element("h2", "pinned-heading", t("Pinned")));
    for (const item of sortCards(
      pinnedItems,
      (item) => item.label,
      savedOrder ? data.layout?.pins : undefined,
    ))
      pinned.append(item.render());
    fragment.append(pinned);
  }
  if (!filters.group) {
    if (ungrouped.length)
      fragment.append(section(t("Ungrouped"), undefined, ungrouped, 0));
    else if (selected.length) {
      const ungroupedDrop = element(
        "p",
        "drop-placeholder empty-ungrouped-drop",
        t("Drop here to ungroup"),
      );
      dropArea(ungroupedDrop, (source) =>
        source.kind === "project" ? source : undefined,
      );
      fragment.append(ungroupedDrop);
    }
  }
  appendGroups(undefined, 0, fragment);
  const scrollTop = results.scrollTop;
  results.replaceChildren(fragment);
  results.scrollTop = scrollTop;
  filters.scrollTop = results.scrollTop;
  api.setState(filters);
}

function acceptState(state: ViewState): void {
  if (dragging) {
    pendingState = state;
    return;
  }
  const encoded = JSON.stringify(state);
  if (snapshot === encoded) return;
  snapshot = encoded;
  current = state;
  const ungroupedCollapsed = filters.collapsed.includes("ungrouped");
  filters.collapsed = [
    ...new Set([
      ...state.collapsedGroups,
      ...(ungroupedCollapsed ? ["ungrouped"] : []),
    ]),
  ];
  if (
    filters.group &&
    !state.data.groups.some((group) => group.id === filters.group)
  )
    filters.group = "";
  api.setState(filters);
  if (menu || groupMenu) queuedRender = true;
  else render();
}

window.addEventListener("message", (event: MessageEvent) => {
  const message = event.data as
    | { type: "state"; state: ViewState }
    | { type: "error"; message: string }
    | { type: "project-menu"; requestId: number; items: ProjectMenuItem[] };
  if (message.type === "error") {
    closeMenu(false);
    const node = element("p", "empty", message.message);
    node.setAttribute("role", "alert");
    root.replaceChildren(node);
    snapshot = "";
  } else if (message.type === "state") acceptState(message.state);
  else if (message.type === "project-menu")
    populateMenu(message.requestId, message.items);
});

root.append(element("p", "empty", t("Loading projects…")));
api.postMessage({ type: "ready" });
