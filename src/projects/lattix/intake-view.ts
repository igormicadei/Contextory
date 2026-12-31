import { folderStorageCategories } from "./intake-contract";
import { renderDependencyGraph } from "../../webview/dependency-graph";
import type {
  BatchRow,
  FolderStorageCategory,
  FolderStorageEntry,
  IntakeFields,
  IntakeMessage,
  ProjectDetailsActions,
} from "./intake-contract";
import type { Metadata, ProjectIcon, Summary } from "./model";
import { advancedFields } from "./advanced-fields";
import { locale, projectText, t, useLocale } from "./i18n";
import type { Localized } from "./i18n";
import { createGitActivityRenderer } from "./git-activity-view";
import { projectIconNode } from "./project-icon";
import DOMPurify from "dompurify";
import MarkdownIt from "markdown-it";

declare function acquireVsCodeApi(): { postMessage(value: unknown): void };
const api = acquireVsCodeApi();
useLocale(document.documentElement.lang);
const markdown = new MarkdownIt({ html: false, linkify: true });
const app = document.querySelector<HTMLElement>("#app")!;
app.setAttribute("aria-labelledby", "page-title");

const working = {
  target: false,
  draft: false,
  save: false,
  analysis: false,
  projectAction: false,
};
const checked = new Set<string>();
const folderTableSorts = new Map<
  string,
  { column: number; descending: boolean }
>();
let revision = 0;
let controls: (() => void) | undefined;
let applyDraft:
  | ((message: Extract<IntakeMessage, { type: "draft" }>) => void)
  | undefined;
let startDraft: (() => void) | undefined;
let showProgress:
  | ((message: Extract<IntakeMessage, { type: "batch-progress" }>) => void)
  | undefined;
let showActions: ((actions: ProjectDetailsActions) => void) | undefined;
let showProjectDocumentation:
  | ((
      message: Extract<IntakeMessage, { type: "project-documentation" }>,
    ) => void)
  | undefined;
let showFolderSize:
  | ((message: Extract<IntakeMessage, { type: "project-size" }>) => void)
  | undefined;
let showProjectActivity:
  | ((message: Extract<IntakeMessage, { type: "project-activity" }>) => void)
  | undefined;
let showGitActivity:
  | ((
      message: Extract<IntakeMessage, { type: "project-git-activity" }>,
    ) => void)
  | undefined;
let openProjectDocumentation: (() => void) | undefined;
let openProjectActivity: (() => void) | undefined;
let notice: HTMLElement;
let draftingNotice = false;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  className = "",
): HTMLElementTagNameMap[K] {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function projectSiteHtml(html: string, baseUri: string): string {
  const page = new DOMParser().parseFromString(html, "text/html");
  page.querySelectorAll("base").forEach((base) => base.remove());
  const base = page.createElement("base");
  base.href = baseUri;
  page.head.prepend(base);

  for (const element of page.querySelectorAll(
    "[href], [src], [poster], [xlink\\:href]",
  )) {
    for (const attribute of ["href", "src", "poster", "xlink:href"]) {
      const value = element.getAttribute(attribute)?.trim();
      if (!value?.startsWith("/") || value.startsWith("//")) continue;
      try {
        element.setAttribute(
          attribute,
          new URL(value.slice(1), baseUri).toString(),
        );
      } catch {
        /* Keep an invalid source URL as authored. */
      }
    }
  }

  return (
    (html.match(/<!doctype[^>]*>/i)?.[0] ?? "<!doctype html>") +
    page.documentElement.outerHTML
  );
}

function send(input: Record<string, unknown>): void {
  api.postMessage(input);
}

function button(
  label: string,
  action: () => void,
  className = "",
): HTMLButtonElement {
  const item = el("button", label, className);
  item.type = "button";
  item.addEventListener("click", action);
  return item;
}

function formatBytes(bytes: number): string {
  const units = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"];
  let unit = 0;
  let value = Math.max(0, bytes);
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: unit ? 1 : 0 }).format(value)} ${units[unit]}`;
}

function header(title: string, subtitle?: string): HTMLElement {
  const section = el("header");
  const heading = el("h1", title);
  heading.id = "page-title";
  section.append(heading);
  if (subtitle) section.append(el("p", subtitle, "muted"));
  return section;
}

function checkbox(text: string) {
  const label = el("label", "", "check");
  const input = el("input");
  input.type = "checkbox";
  label.append(input, el("span", text));
  return { label, input };
}

function tabs(
  id: string,
  label: string,
  items: { key: string; label: string; panel: HTMLElement }[],
  initial: string,
  onSelect?: (key: string) => void,
) {
  const bar = el("div", "", "tab-list");
  bar.setAttribute("role", "tablist");
  bar.setAttribute("aria-label", label);
  const buttons = items.map((item) => {
    const control = button(item.label, () => select(item.key), "tab-button");
    control.id = id + "-tab-" + item.key;
    control.setAttribute("role", "tab");
    item.panel.id = id + "-panel-" + item.key;
    item.panel.setAttribute("role", "tabpanel");
    item.panel.setAttribute("aria-labelledby", control.id);
    control.setAttribute("aria-controls", item.panel.id);
    bar.append(control);
    return control;
  });
  function select(key: string, focus = false, notify = true) {
    const index = items.findIndex((item) => item.key === key);
    if (index < 0) return;
    for (const [i, item] of items.entries()) {
      const active = i === index;
      item.panel.hidden = !active;
      buttons[i].tabIndex = active ? 0 : -1;
      buttons[i].setAttribute("aria-selected", String(active));
    }
    if (focus) buttons[index].focus();
    if (notify) onSelect?.(key);
  }
  bar.addEventListener("keydown", (event) => {
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const last = buttons.length - 1;
    const next = {
      ArrowLeft: index ? index - 1 : last,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(items[next].key, true);
  });
  select(initial, false, false);
  return { bar, select };
}

function createNotice(): HTMLElement {
  notice = el("p", "", "notice");
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  notice.hidden = true;
  return notice;
}

function status(message: string, isError = false): void {
  draftingNotice = false;
  notice.hidden = !message;
  notice.textContent = message;
  notice.classList.toggle("error", isError);
}

function values(
  metadata?: Metadata,
  summary?: Localized<string>,
  legacy?: Summary,
): Omit<IntakeFields, "details"> {
  const en = metadata?.translations?.en;
  const pt = metadata?.translations?.["pt-BR"];
  const title = !metadata?.translations ? (metadata?.title ?? "") : "";
  const description = !metadata?.translations
    ? (metadata?.description ?? "")
    : "";
  const legacyText = !legacy?.translations ? (legacy?.text ?? "") : "";
  return {
    title: en?.title ?? (locale() === "en" ? title : ""),
    titlePt: pt?.title ?? (locale() === "pt-BR" ? title : ""),
    slug: metadata?.slug ?? "",
    description: en?.description ?? (locale() === "en" ? description : ""),
    descriptionPt: pt?.description ?? (locale() === "pt-BR" ? description : ""),
    summary: summary?.en ?? (locale() === "en" ? legacyText : ""),
    summaryPt: summary?.["pt-BR"] ?? (locale() === "pt-BR" ? legacyText : ""),
    tags: metadata?.tags?.join(", ") ?? "",
    repository: metadata?.repository?.url ?? "",
  };
}

function showProject(
  message: Extract<IntakeMessage, { type: "project" }>,
): void {
  const { preview, locations, editing } = message;
  const initial = values(
    preview?.metadata,
    message.summary?.translations,
    message.summary,
  );
  const form = el("form");
  form.noValidate = true;
  const content = el("div", "", "body details-content");
  const heading = el("header", "", "project-header");
  const identity = el("div", "", "project-identity");
  const displayTitle =
    editing && preview
      ? projectText(preview.metadata, "title")
      : t("Add Project");
  const avatarInitial =
    displayTitle.trim().slice(0, 1).toLocaleUpperCase() || "L";
  const avatar = el("span", avatarInitial, "project-avatar");
  avatar.setAttribute("aria-hidden", "true");
  const showAvatarIcon = (icon?: ProjectIcon) => {
    const node = projectIconNode(icon);
    avatar.replaceChildren(node ?? document.createTextNode(avatarInitial));
  };
  showAvatarIcon(preview?.metadata.icon);
  const identityText = el("div", "", "project-heading-text");
  const breadcrumb = el(
    "p",
    t("Projects") + " / " + t("Project Details"),
    "breadcrumb",
  );
  const headingTitle = el("h1", displayTitle);
  headingTitle.id = "page-title";
  identityText.append(breadcrumb, headingTitle);
  identity.append(avatar, identityText);
  const headerActions = el("div", "", "project-header-actions");
  heading.append(identity, headerActions);
  const allActions = button(t("Project Actions…"), () =>
    send({ type: "project-action", revision }),
  );
  allActions.classList.add("quiet");
  allActions.title = t("Project Actions…");
  if (editing) {
    for (const [section, label] of [
      ["development", "Development"],
      ["dependencies", "Dependencies"],
      ["storage", "Storage & cleanup"],
      ["worktrees", "Worktrees"],
      ["versions", "Releases"],
    ]) {
      headerActions.append(
        button(
          t(label),
          () => send({ type: "open-workspace", revision, section }),
          "quiet",
        ),
      );
    }
    headerActions.append(allActions);
  }
  const source = el("div", "", "source");
  const path = el(
    "div",
    preview?.target.label ?? t("Choose a project location"),
    "path",
  );
  path.title = preview?.target.label ?? "";
  source.append(el("h2", t("Location")), path);
  const workspace = el("select");
  const placeholder = el("option", t("Select a current workspace folder…"));
  placeholder.value = "";
  workspace.append(placeholder);
  for (const item of locations) {
    const option = el("option", item.name + " · " + item.label);
    option.value = item.uri;
    workspace.append(option);
  }
  workspace.setAttribute("aria-label", t("Current workspace folder"));
  workspace.value = locations.some((item) => item.uri === preview?.target.uri)
    ? preview!.target.uri
    : "";
  workspace.addEventListener("change", () => {
    if (workspace.value) send({ type: "workspace", uri: workspace.value });
  });
  const sourceButtons = el("div", "", "actions");
  const browseFolder = button(t("Browse for Folder…"), () =>
    send({ type: "browse", kind: "folder" }),
  );
  const browseWorkspace = button(t("Browse for Saved Workspace…"), () =>
    send({ type: "browse", kind: "workspace" }),
  );
  if (!editing) {
    if (locations.length) sourceButtons.append(workspace);
    sourceButtons.append(browseFolder, browseWorkspace);
    source.append(sourceButtons);
  }
  if (preview?.origin === "manifest")
    source.append(el("p", t("Loaded from .lattix/project.json"), "muted"));
  if (preview?.alreadyAdded)
    source.append(el("p", t("This location is already in Lattix."), "muted"));
  content.append(createNotice());
  if (preview?.issue) status(preview.issue, true);

  const overview = el("section");
  const detailsGrid = el("div", "", "details-grid");
  const mainColumn = el("section", "", "details-main");
  const sideColumn = el("aside", "", "details-sidebar");
  const folderStoragePanel = el("section", "", "folder-storage-panel");
  const folderStorageCard = el(
    "section",
    "",
    "detail-card folder-storage-card",
  );
  const folderStorageHeader = el("div", "", "folder-storage-header");
  folderStorageHeader.append(el("h2", t("Folder storage")));
  const refreshFolderStorage = button(
    t("Refresh"),
    () => send({ type: "refresh-project-size", revision }),
    "quiet",
  );
  folderStorageHeader.append(
    refreshFolderStorage,
    button(
      t("Analyze cleanup"),
      () => send({ type: "open-workspace", revision, section: "storage" }),
      "quiet",
    ),
  );
  const folderStorageStatus = el("p", "", "folder-storage-status muted");
  folderStorageStatus.setAttribute("role", "status");
  folderStorageStatus.setAttribute("aria-live", "polite");
  const folderStorageContent = el("div", "", "folder-storage-content");
  const folderStorageNote = el(
    "p",
    t("Folder sizes sum file lengths; symbolic links are skipped."),
    "muted folder-storage-note",
  );
  folderStorageCard.append(
    folderStorageHeader,
    folderStorageStatus,
    folderStorageContent,
    folderStorageNote,
  );
  if (editing) folderStoragePanel.append(folderStorageCard);
  const shareText = (bytes: number, total: number) =>
    `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(total > 0 ? (bytes / total) * 100 : 0)}%`;
  const folderTable = (
    title: string,
    entries: FolderStorageEntry[],
    omitted: number,
    total: number,
    rootLabel: string,
  ): HTMLElement | undefined => {
    if (!entries.length) return;
    const section = el("section", "", "folder-storage-list");
    section.append(el("h3", t(title)));
    const table = el("table", "", "folder-storage-table");
    table.setAttribute("aria-label", t(title));
    const head = el("thead");
    const headerRow = el("tr");
    const body = el("tbody");
    const key = JSON.stringify([preview?.target.key, rootLabel, title]);
    const collator = new Intl.Collator(locale(), {
      numeric: true,
      sensitivity: "base",
    });
    const headers = [t("Folder"), t("Size"), t("Share")].map(
      (label, column) => {
        const header = el("th");
        header.scope = "col";
        const arrow = el("span");
        arrow.setAttribute("aria-hidden", "true");
        const control = button(
          label,
          () => {
            const previous = folderTableSorts.get(key);
            folderTableSorts.set(key, {
              column,
              descending:
                previous?.column === column ? !previous.descending : false,
            });
            renderRows();
          },
          "folder-storage-sort",
        );
        control.append(arrow);
        header.append(control);
        headerRow.append(header);
        return { header, arrow };
      },
    );
    const renderRows = () => {
      const sort = folderTableSorts.get(key);
      headers.forEach(({ header, arrow }, column) => {
        const active = sort?.column === column;
        header.setAttribute(
          "aria-sort",
          active ? (sort.descending ? "descending" : "ascending") : "none",
        );
        arrow.textContent = active ? (sort.descending ? "↓" : "↑") : "↕";
      });
      const ordered = entries.map((folder, index) => ({ folder, index }));
      if (sort)
        ordered.sort((a, b) => {
          const delta =
            sort.column === 0
              ? collator.compare(a.folder.path, b.folder.path)
              : a.folder.bytes - b.folder.bytes;
          // A table has one total, so share order is exactly its raw byte order.
          return (sort.descending ? -delta : delta) || a.index - b.index;
        });
      body.replaceChildren(
        ...ordered.map(({ folder }) => {
          const row = el("tr");
          const name = el("td", "", "folder-storage-name");
          const dot = el("span", "", "folder-storage-dot");
          dot.dataset.category = folder.category;
          dot.setAttribute("aria-hidden", "true");
          name.append(
            dot,
            el(
              "span",
              folder.path === "." ? t("Files in project root") : folder.path,
            ),
          );
          row.append(
            name,
            el("td", formatBytes(folder.bytes)),
            el("td", shareText(folder.bytes, total)),
          );
          return row;
        }),
      );
    };
    head.append(headerRow);
    renderRows();
    table.append(head, body);
    section.append(table);
    if (omitted)
      section.append(
        el("p", t("{0} more folders are not shown.", omitted), "muted"),
      );
    return section;
  };
  showFolderSize = (message) => {
    folderStorageContent.replaceChildren();
    folderStorageStatus.classList.remove("error", "partial");
    refreshFolderStorage.disabled = message.status === "loading";
    if (message.status === "loading") {
      folderStorageStatus.textContent = t("Scanning project folders…");
      return;
    }
    if (message.status === "unavailable") {
      folderStorageStatus.textContent =
        message.error ?? t("Folder sizes are unavailable.");
      folderStorageStatus.classList.add("error");
      for (const root of message.roots) {
        if (root.error)
          folderStorageContent.append(
            el(
              "p",
              t("Could not scan {0}: {1}", root.label, root.error),
              "folder-storage-error",
            ),
          );
      }
      return;
    }

    const available = message.roots.filter((root) => root.summary);
    const totalBytes = available.reduce(
      (total, root) => total + root.summary!.totalBytes,
      0,
    );
    const total = el("div", "", "folder-storage-total");
    total.append(
      el("span", t("Total project size")),
      el("strong", formatBytes(totalBytes)),
    );
    folderStorageContent.append(total);
    folderStorageStatus.textContent = "";
    if (message.roots.some((root) => root.error)) {
      folderStorageStatus.textContent = t(
        "Some linked folders could not be scanned.",
      );
      folderStorageStatus.classList.add("partial");
    }

    for (const root of message.roots) {
      const section = el("section", "", "folder-storage-root");
      if (message.roots.length > 1) section.append(el("h3", root.label));
      if (root.error) {
        section.append(
          el(
            "p",
            t("Could not scan {0}: {1}", root.label, root.error),
            "folder-storage-error",
          ),
        );
        folderStorageContent.append(section);
        continue;
      }
      const summary = root.summary;
      if (!summary) continue;
      section.append(
        el(
          "p",
          t(
            "{0} files and {1} folders",
            summary.fileCount,
            summary.directoryCount,
          ),
          "muted folder-storage-count",
        ),
      );
      if (summary.partial) {
        const reasons: string[] = [];
        if (summary.unreadableCount)
          reasons.push(
            t("{0} entries could not be read", summary.unreadableCount),
          );
        if (summary.depthLimitReached)
          reasons.push(t("folder depth limit reached"));
        if (summary.entryLimitReached) reasons.push(t("entry limit reached"));
        const warning = el(
          "p",
          t("Partial scan: {0}.", reasons.join("; ")),
          "folder-storage-warning",
        );
        section.append(warning);
      }
      if (summary.unreadablePaths.length) {
        section.append(
          el(
            "p",
            t("Unreadable paths: {0}", summary.unreadablePaths.join(", ")),
            "folder-storage-warning",
          ),
        );
      }
      if (summary.unreadableOmitted) {
        section.append(
          el(
            "p",
            t(
              "{0} more unreadable paths are not shown.",
              summary.unreadableOmitted,
            ),
            "muted",
          ),
        );
      }
      if (summary.skippedSymlinkCount) {
        section.append(
          el(
            "p",
            t("{0} symbolic links skipped.", summary.skippedSymlinkCount),
            "muted",
          ),
        );
      }

      const categories = (
        Object.keys(folderStorageCategories) as FolderStorageCategory[]
      )
        .map((category) => [category, summary.categories[category]] as const)
        .filter(([, bytes]) => bytes > 0)
        .sort((left, right) => right[1] - left[1]);
      if (categories.length) {
        section.append(el("h3", t("Storage categories")));
        const bar = el("div", "", "folder-storage-bar");
        bar.setAttribute("role", "img");
        bar.setAttribute("aria-label", t("Storage categories by share"));
        for (const [category, bytes] of categories) {
          const segment = el("span", "", "folder-storage-segment");
          segment.dataset.category = category;
          segment.style.width = `${Math.min(100, Math.max(0, summary.totalBytes ? (bytes / summary.totalBytes) * 100 : 0))}%`;
          bar.append(segment);
        }
        section.append(bar);
        const categoryList = el("div", "", "folder-storage-category-list");
        for (const [category, bytes] of categories) {
          const row = el("div", "", "folder-storage-category");
          const dot = el("span", "", "folder-storage-dot");
          dot.dataset.category = category;
          dot.setAttribute("aria-hidden", "true");
          row.append(
            dot,
            el("span", t(folderStorageCategories[category])),
            el("span", formatBytes(bytes)),
            el("span", shareText(bytes, summary.totalBytes)),
          );
          categoryList.append(row);
        }
        section.append(categoryList);
      } else
        section.append(
          el("p", t("No files were found in this folder."), "muted"),
        );

      const firstLevel = folderTable(
        "Largest first-level folders",
        summary.firstLevel,
        summary.firstLevelOmitted,
        summary.totalBytes,
        root.label,
      );
      const nested = folderTable(
        "Largest nested folders",
        summary.nested,
        summary.nestedOmitted,
        summary.totalBytes,
        root.label,
      );
      if (firstLevel) section.append(firstLevel);
      if (nested) section.append(nested);
      folderStorageContent.append(section);
    }
  };
  const metadataCard = el("section", "", "detail-card metadata-card");
  mainColumn.append(metadataCard);
  detailsGrid.append(mainColumn, sideColumn);
  overview.append(detailsGrid);
  if (editing) {
    const graph = el("section", "", "detail-card");
    graph.append(
      el("h2", t("Dependencies")),
      el("div", t("Loading dependency graph…"), "mapped-dependency-graph"),
    );
    overview.append(graph);
  }
  const inputs = {} as Record<
    keyof typeof initial,
    HTMLInputElement | HTMLTextAreaElement
  >;
  function field(
    key: keyof typeof initial,
    label: string,
    parent: HTMLElement,
    type: "input" | "textarea" = "input",
  ) {
    const wrapper = el("label", "", "field");
    const input = el(type);
    input.value = initial[key];
    input.name = key;
    inputs[key] = input;
    wrapper.append(el("span", label), input);
    parent.append(wrapper);
    return input;
  }
  const activeLanguage = locale();
  const languageFields = (language: "en" | "pt-BR") => {
    const section = el("section", "", "language-fields");
    section.lang = language;
    const isEnglish = language === "en";
    const title = field(
      isEnglish ? "title" : "titlePt",
      t("Project title"),
      section,
    );
    title.maxLength = 2048;
    field(
      isEnglish ? "description" : "descriptionPt",
      t("Description"),
      section,
      "textarea",
    ).maxLength = 12000;
    field(
      isEnglish ? "summary" : "summaryPt",
      t("Project summary"),
      section,
      "textarea",
    ).maxLength = 5000;
    return {
      key: language,
      label: isEnglish ? "English" : "Português (Brasil)",
      panel: section,
      title,
    };
  };
  const languages = [languageFields("en"), languageFields("pt-BR")];
  const title = languages.find(
    (language) => language.key === activeLanguage,
  )!.title;
  const languageTabs = tabs(
    "language",
    t("Project metadata language"),
    languages,
    activeLanguage,
  );
  const description = el("section", "", "language-editor");
  description.append(
    languageTabs.bar,
    ...languages.map((language) => language.panel),
  );
  metadataCard.append(description);

  const settings = el("section", "", "detail-card project-settings");
  settings.append(source);
  const slug = field("slug", t("Project slug"), settings);
  slug.required = true;
  slug.setAttribute("pattern", "[a-z0-9]+(?:-[a-z0-9]+)*");
  slug.title = t("Lowercase letters, numbers and hyphens");
  const tagsField = el("div", "", "field project-tags-field");
  tagsField.append(el("span", t("Tags")));
  const tagsEditor = el("div", "", "tags-editor");
  const tagsList = el("div", "", "tags-chip-list");
  const tagsEntry = el("input");
  tagsEntry.type = "text";
  tagsEntry.autocomplete = "off";
  tagsEntry.placeholder = t("Add a tag");
  tagsEntry.setAttribute("aria-label", t("Add a tag"));
  const tagsValue = el("input");
  tagsValue.type = "hidden";
  tagsValue.value = initial.tags;
  inputs.tags = tagsValue;
  let tagValues = initial.tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const renderTagChips = () => {
    tagsList.replaceChildren(
      ...tagValues.map((tag, index) => {
        const chip = el("span", tag, "tag-chip");
        const hash = [...tag.normalize("NFKC").toLowerCase()].reduce(
          (value, letter) =>
            Math.imul(value ^ letter.codePointAt(0)!, 16777619),
          2166136261,
        );
        chip.dataset.tone = String((hash >>> 0) % 7);
        const remove = button(
          "×",
          () => {
            tagValues.splice(index, 1);
            renderTagChips();
            tagsEntry.focus();
          },
          "tag-remove",
        );
        remove.title = t("Remove tag {0}", tag);
        remove.setAttribute("aria-label", remove.title);
        chip.append(remove);
        return chip;
      }),
    );
    tagsValue.value = tagValues.join(", ");
  };
  const setTags = (value: string) => {
    const seen = new Set<string>();
    tagValues = value
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => {
        const key = tag.toLocaleLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    renderTagChips();
  };
  const addTags = (value: string) => {
    const additions = value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (!additions.length) return;
    const seen = new Set(tagValues.map((tag) => tag.toLocaleLowerCase()));
    for (const tag of additions) {
      const key = tag.toLocaleLowerCase();
      if (!seen.has(key)) {
        tagValues.push(tag);
        seen.add(key);
      }
    }
    renderTagChips();
  };
  renderTagChips();
  tagsEntry.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addTags(tagsEntry.value);
      tagsEntry.value = "";
    } else if (
      event.key === "Backspace" &&
      !tagsEntry.value &&
      tagValues.length
    ) {
      tagValues.pop();
      renderTagChips();
    }
  });
  tagsEntry.addEventListener("input", () => {
    const parts = tagsEntry.value.split(",");
    if (parts.length < 2) return;
    addTags(parts.slice(0, -1).join(","));
    tagsEntry.value = parts[parts.length - 1];
  });
  tagsEntry.addEventListener("blur", () => {
    addTags(tagsEntry.value);
    tagsEntry.value = "";
  });
  tagsEditor.append(tagsList, tagsEntry);
  tagsField.append(tagsEditor, tagsValue);
  settings.append(tagsField);
  const repositoryField = el("div", "", "field");
  const repository = field("repository", t("Repository URL"), repositoryField);
  const suggestion = preview?.repositorySuggestion;
  const useRemote = button(t("Use Git Remote"), () => {
    if (suggestion) repository.value = suggestion;
    repository.focus();
    controls?.();
  });
  useRemote.title = suggestion ?? "";
  repository.addEventListener("input", () => controls?.());
  repositoryField.append(useRemote);
  settings.append(repositoryField);
  sideColumn.append(settings);
  let activityPanel: HTMLElement | undefined;
  let requestGitActivity = () => {};
  if (editing) {
    activityPanel = el("section", "", "project-activity-tab");
    const activitySummary = el(
      "section",
      "",
      "detail-card project-activity-summary",
    );
    activitySummary.append(el("h2", t("Project activity")));
    const content = el("div", "", "project-activity-content");
    content.setAttribute("aria-live", "polite");
    const folderDates = el("div", "", "activity-folder-dates");
    const lastCommitValue = el("dd", t("Unavailable"));
    const formatter = new Intl.DateTimeFormat(locale(), {
      dateStyle: "medium",
      timeStyle: "short",
    });
    showProjectActivity = ({ roots, loading }) => {
      folderDates.replaceChildren();
      if (loading || !roots.length) {
        folderDates.append(
          el(
            "p",
            t(
              loading
                ? "Loading project activity…"
                : "No local project folders are available.",
            ),
            "muted",
          ),
        );
        return;
      }
      for (const root of roots) {
        const folder = el("div", "", "activity-folder-date");
        if (roots.length > 1) folder.append(el("h3", root.label));
        const dates = el("dl", "", "activity-dates");
        const value = el("dd", root.folderChanged ? "" : t("Unavailable"));
        if (root.folderChanged) {
          const time = el(
            "time",
            formatter.format(new Date(root.folderChanged)),
          );
          time.dateTime = root.folderChanged;
          value.append(time);
        }
        dates.append(el("dt", t("Folder last modified")), value);
        folder.append(dates);
        folderDates.append(folder);
      }
    };
    const lastCommitDates = el("dl", "", "activity-dates");
    lastCommitDates.append(el("dt", t("Last commit")), lastCommitValue);
    const gitActivity = el("div", "", "git-activity-embedded");
    const gitActivityRenderer = createGitActivityRenderer(
      gitActivity,
      (action) => {
        if (action.type === "refresh")
          send({ type: "refresh-project-activity", revision });
        send({ type: "git-activity-action", revision, action });
      },
    );
    showGitActivity = (message) => {
      if (message.revision !== revision) return;
      gitActivityRenderer.setState(message.state);
      const snapshot = message.state.snapshot;
      const worktree = snapshot?.worktrees.find(
        (item) => item.path === snapshot.current,
      );
      const commit = snapshot?.commits.find(
        (item) => item.hash === worktree?.head,
      );
      lastCommitValue.replaceChildren();
      if (commit?.date && Number.isFinite(Date.parse(commit.date))) {
        const time = el("time", formatter.format(new Date(commit.date)));
        time.dateTime = commit.date;
        lastCommitValue.append(
          time,
          el("span", commit.subject, "activity-commit-subject"),
        );
      } else lastCommitValue.textContent = t("Unavailable");
    };
    gitActivityRenderer.setState({ repositories: [], loading: true });
    let gitActivityRequested = false;
    requestGitActivity = () => {
      if (gitActivityRequested) return;
      gitActivityRequested = true;
      send({
        type: "git-activity-action",
        revision,
        action: { type: "ready" },
      });
    };
    content.append(folderDates, lastCommitDates);
    activitySummary.append(content);
    activityPanel.append(activitySummary, gitActivity);
    showProjectActivity({
      type: "project-activity",
      revision,
      roots: [],
      loading: true,
    });
  }
  const advanced = advancedFields(preview?.metadata, preview?.observedVersion);
  advanced.onIconChange(() => showAvatarIcon(advanced.iconValue()));
  const advancedPanel = el("section");
  advancedPanel.append(advanced.group);

  const shortcuts = el("div", "", "project-shortcuts");
  let enabledActions: HTMLButtonElement[] = [];
  showActions = ({ items, groups }) => {
    const cards: HTMLElement[] = [];
    enabledActions = [];
    const groupItems = items.filter((item) => item.section === "groups");
    if (groupItems.length || groups.length) {
      const card = el("section", "", "detail-card shortcut-card");
      card.append(el("h2", t("Groups")));
      if (groups.length) {
        const placements = el("div", "", "group-placements");
        placements.append(
          ...groups.map((group) => el("span", group, "group-placement")),
        );
        card.append(placements);
      }
      const list = el("div", "", "shortcut-list");
      for (const item of groupItems) {
        const control = button(
          item.label,
          () => send({ type: "project-action", revision, action: item.value }),
          "shortcut-action",
        );
        control.title = item.description ?? item.label;
        list.append(control);
        enabledActions.push(control);
      }
      card.append(list);
      cards.push(card);
    }
    const installItems = items.filter((item) => item.section === "install");
    if (installItems.length) {
      const card = el("section", "", "detail-card shortcut-card");
      card.append(el("h2", t("Install and downloads")));
      const list = el("div", "", "shortcut-list");
      for (const item of installItems) {
        const control = button(
          item.label,
          () => send({ type: "project-action", revision, action: item.value }),
          "shortcut-action",
        );
        control.title = item.description ?? item.label;
        const chevron = el("span", "", "shortcut-chevron");
        chevron.setAttribute("aria-hidden", "true");
        control.append(chevron);
        list.append(control);
        enabledActions.push(control);
      }
      card.append(list);
      cards.push(card);
    }
    shortcuts.replaceChildren(...cards);
    breadcrumb.textContent = groups.length
      ? groups[0] + " / " + t("Project Details")
      : t("Lattix Projects") + " / " + t("Project Details");
    controls?.();
  };
  if (editing) sideColumn.append(shortcuts);

  const projectDocumentation = el("section", "", "project-documentation");
  const projectDocsStatus = el("p", "", "muted");
  projectDocsStatus.setAttribute("role", "status");
  projectDocsStatus.setAttribute("aria-live", "polite");
  const projectDocsContent = el("div", "", "project-documentation-content");
  let projectDocsRequested = false;
  const loadProjectDocumentation = () => {
    projectDocsRequested = true;
    projectDocsContent.replaceChildren();
    projectDocsStatus.classList.remove("error");
    projectDocsStatus.textContent = t("Loading project documentation…");
    retryProjectDocumentation.hidden = true;
    send({ type: "load-project-documentation", revision });
  };
  const retryProjectDocumentation = button(t("Retry"), () =>
    loadProjectDocumentation(),
  );
  retryProjectDocumentation.hidden = true;
  showProjectDocumentation = (response) => {
    projectDocsContent.replaceChildren();
    projectDocsStatus.classList.remove("error");
    retryProjectDocumentation.hidden = true;
    if (response.kind === "site") {
      const frame = el("iframe", "", "documentation-frame");
      frame.title = t("Project documentation for {0}", response.title);
      frame.setAttribute("sandbox", "allow-scripts");
      frame.loading = "eager";
      projectDocsStatus.textContent = t("Loading project documentation…");
      frame.addEventListener(
        "load",
        () => {
          projectDocsStatus.textContent = "";
        },
        { once: true },
      );
      frame.addEventListener(
        "error",
        () => {
          projectDocsStatus.textContent = t(
            "Could not load the project documentation page.",
          );
          projectDocsStatus.classList.add("error");
          retryProjectDocumentation.hidden = false;
        },
        { once: true },
      );
      projectDocsContent.append(frame);
      frame.srcdoc = projectSiteHtml(response.html, response.baseUri);
    } else if (response.kind === "markdown") {
      const article = el("article", "", "markdown-body");
      const html = markdown.render(response.text);
      const template = document.createElement("template");
      template.innerHTML = DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ["embed", "form", "iframe", "object", "style"],
        FORBID_ATTR: ["style"],
      });
      for (const image of template.content.querySelectorAll<HTMLImageElement>(
        "img[src]",
      )) {
        const source = image.getAttribute("src") ?? "";
        if (!source || /^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(source)) continue;
        try {
          image.src = new URL(source, response.baseUri).toString();
        } catch {
          image.removeAttribute("src");
        }
      }
      article.append(template.content);
      projectDocsContent.append(article);
      projectDocsStatus.textContent = "";
    } else {
      projectDocsStatus.textContent =
        response.error ?? t("No project README is available.");
      projectDocsStatus.classList.toggle("error", response.kind === "error");
      retryProjectDocumentation.hidden = false;
    }
  };
  projectDocumentation.append(
    projectDocsStatus,
    projectDocsContent,
    retryProjectDocumentation,
  );
  const pages = [
    { key: "overview", label: t("Overview"), panel: overview },
    { key: "advanced", label: t("Advanced metadata"), panel: advancedPanel },
  ];
  if (editing)
    pages.push(
      { key: "activity", label: t("Activity"), panel: activityPanel! },
      { key: "storage", label: t("Folder storage"), panel: folderStoragePanel },
      {
        key: "documentation",
        label: t("Documentation"),
        panel: projectDocumentation,
      },
    );
  const pageTabs = tabs(
    "details",
    t("Project details sections"),
    pages,
    message.initialTab ?? "overview",
    (key) => {
      if (key === "activity") requestGitActivity();
      if (key === "documentation" && !projectDocsRequested)
        loadProjectDocumentation();
    },
  );
  openProjectActivity = () => pageTabs.select("activity", true);
  if (message.initialTab === "activity") requestGitActivity();
  openProjectDocumentation = () => pageTabs.select("documentation", true);
  content.append(pageTabs.bar, ...pages.map((page) => page.panel));

  const addToWorkspace = checkbox(
    t("Also add this folder to the current VS Code workspace"),
  );
  if (
    preview?.target.kind === "folder" &&
    locations.length &&
    !locations.some((location) => location.uri === preview.target.uri)
  ) {
    settings.append(addToWorkspace.label);
  }
  const evidence = el("ul", "", "evidence");
  evidence.setAttribute("aria-label", t("Summary sources"));
  const evidenceDetails = el("details", "", "evidence-details");
  const evidenceSummary = el("summary");
  evidenceDetails.append(evidenceSummary, evidence);
  const showEvidence = (sources: string[]) => {
    evidence.replaceChildren(...sources.map((item) => el("li", item)));
    evidenceDetails.hidden = !sources.length;
    evidenceSummary.textContent = t(
      sources.length === 1
        ? "Drafted from {0} source"
        : "Drafted from {0} sources",
      sources.length,
    );
  };
  showEvidence(message.summary?.sources ?? []);
  metadataCard.append(evidenceDetails);

  const footer = el("footer");
  const read = (): IntakeFields | undefined => {
    try {
      return {
        ...(Object.fromEntries(
          Object.entries(inputs).map(([key, input]) => [key, input.value]),
        ) as typeof initial),
        details: advanced.read(),
      };
    } catch (error) {
      status((error as Error).message, true);
      return undefined;
    }
  };
  let snapshot:
    | { fields: IntakeFields; advanced: ReturnType<typeof advanced.snapshot> }
    | undefined;
  const draft = button(t("Draft with Agent"), () => {
    if (working.draft) return;
    const fields = read();
    if (!fields) return;
    snapshot = { fields, advanced: advanced.snapshot() };
    status(t("Drafting metadata and summary…"));
    draftingNotice = true;
    working.draft = true;
    controls?.();
    send({ type: "draft", revision, fields });
  });
  draft.classList.add("quiet");
  const cancelWork = button(
    t("Cancel Draft"),
    () => {
      status(t("Canceling draft…"));
      draftingNotice = true;
      send({ type: "cancel-draft", revision });
    },
    "quiet",
  );
  headerActions.prepend(draft);
  headerActions.append(cancelWork);
  const saveNote = el("span", t("Saves to .lattix/project.json"), "save-note");
  const cancel = button(t("Cancel"), () => send({ type: "cancel" }));
  const save = el(
    "button",
    editing ? t("Save Project Details") : t("Add Project"),
    "primary",
  );
  save.type = "submit";
  const submit = el("div", "", "actions primary-actions");
  submit.append(cancel, save);
  footer.append(saveNote, submit);

  controls = () => {
    const selected = Boolean(
      preview && !preview.alreadyAdded && !preview.issue,
    );
    for (const control of [workspace, browseFolder, browseWorkspace])
      control.disabled = working.target || working.save;
    for (const input of Object.values(inputs))
      input.disabled = !selected || working.target || working.save;
    tagsEntry.disabled = !selected || working.target || working.save;
    for (const remove of tagsList.querySelectorAll<HTMLButtonElement>("button"))
      remove.disabled = tagsEntry.disabled;
    advanced.group.disabled = !selected || working.target || working.save;
    useRemote.hidden = !suggestion || repository.value === suggestion;
    useRemote.disabled = repository.disabled;
    draft.disabled =
      !selected ||
      !preview?.canDraft ||
      working.draft ||
      working.target ||
      working.save;
    cancelWork.hidden = !working.draft;
    save.disabled =
      !selected || working.target || working.draft || working.save;
    cancel.disabled = working.save;
    for (const action of [allActions, ...enabledActions])
      action.disabled = working.projectAction || working.save;
    cancel.textContent = working.draft ? t("Close") : t("Cancel");
    draft.textContent = working.draft ? t("Drafting…") : t("Draft with Agent");
    save.textContent = working.save
      ? editing
        ? t("Saving…")
        : t("Adding…")
      : editing
        ? t("Save Project Details")
        : t("Add Project");
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (save.disabled) return;
    if (!slug.checkValidity()) {
      pageTabs.select("overview");
      slug.reportValidity();
      return;
    }
    if (
      ![inputs.title.value, inputs.titlePt.value].some((value) => value.trim())
    ) {
      status(t("Enter a title in at least one language."), true);
      pageTabs.select("overview");
      languageTabs.select(activeLanguage);
      title.focus();
      return;
    }
    const fields = read();
    if (fields)
      send({
        type: "save",
        revision,
        fields,
        addToWorkspace: addToWorkspace.input.checked,
      });
  });
  applyDraft = (message) => {
    const proposed = values(message.metadata, message.summary);
    let changed =
      snapshot !== undefined &&
      advanced.apply(message.metadata, snapshot.advanced);
    for (const key of Object.keys(inputs) as (keyof typeof initial)[]) {
      if (
        snapshot &&
        inputs[key].value === snapshot.fields[key] &&
        proposed[key] !== inputs[key].value
      ) {
        if (key === "tags") setTags(proposed.tags);
        else inputs[key].value = proposed[key];
        changed = true;
      }
    }
    snapshot = undefined;
    showEvidence(message.evidence);
    status(
      changed
        ? t("Draft ready. Review the metadata and summary before saving.")
        : t("The agent returned no changes to the form."),
    );
    controls?.();
  };

  form.append(heading, content, footer);
  showProgress = undefined;
  app.replaceChildren(form);
  controls();
  if (message.initialTab === "documentation") openProjectDocumentation();
  else (preview && !preview.alreadyAdded ? title : browseFolder).focus();
  if (editing) send({ type: "project-actions", revision });
  startDraft = () => draft.click();
  if (message.draft === "stale") {
    status(
      t(
        "Project details changed while the draft was running. Start a new draft.",
      ),
      true,
    );
  } else if (message.draft) {
    const fields = read();
    if (!fields) return;
    snapshot = { fields, advanced: advanced.snapshot() };
    if (message.draft === "running") {
      status(t("Drafting metadata and summary…"));
      draftingNotice = true;
    } else applyDraft({ type: "draft", revision, ...message.draft });
  }
}

function showBatch(message: Extract<IntakeMessage, { type: "batch" }>): void {
  const { rows } = message;
  const available = rows.filter((row) => !row.alreadyAdded && !row.imported);
  const eligible = new Set(available.map((row) => row.target.id));
  for (const key of checked) if (!eligible.has(key)) checked.delete(key);
  const content = el("div", "", "body");
  const info = el("div", message.source, "path");
  info.title = message.source;
  const list = el("ul", "", "project-list");
  list.setAttribute("aria-label", t("Detected projects"));
  const selectAll = el("input");
  selectAll.type = "checkbox";
  const selector = el("label", "", "check");
  selector.append(selectAll, el("span", t("Select all")));
  const count = el("span", "", "muted");
  count.setAttribute("aria-live", "polite");
  const selection = el("div", "", "selection");
  selection.append(selector, count);
  content.append(info, createNotice(), selection);
  if (!rows.length)
    content.append(
      el("p", t("No projects were detected in this folder."), "muted"),
    );
  const boxes = new Map<string, HTMLInputElement>();
  const rowStatus = new Map<
    string,
    (analysis: BatchRow["analysis"], error?: string) => void
  >();
  function rowItem(row: BatchRow): HTMLElement {
    const rowElement = el("li", "", "project-row");
    const label = el("label");
    const box = el("input");
    box.type = "checkbox";
    boxes.set(row.target.id, box);
    box.addEventListener("change", () => {
      if (box.checked) checked.add(row.target.id);
      else checked.delete(row.target.id);
      controls?.();
    });
    const detail = el("span", "", "row-detail");
    detail.append(
      el("strong", projectText(row.metadata, "title")),
      el("span", row.target.label, "project-path"),
    );
    const registration = row.imported
      ? t("Added")
      : row.alreadyAdded
        ? t("Already in Lattix")
        : row.marker;
    detail.append(el("span", registration, "muted"));
    if (row.issue) detail.append(el("span", row.issue, "inline-error"));
    const progress = el("span", "", "analysis-status");
    progress.setAttribute("role", "status");
    const update = (analysis: BatchRow["analysis"], error?: string) => {
      const label =
        analysis === "running"
          ? t("Analyzing…")
          : analysis === "done"
            ? t("Analysis complete")
            : analysis === "failed"
              ? t("Analysis failed")
              : analysis === "canceled"
                ? t("Analysis canceled")
                : "";
      progress.hidden = !label && !error;
      progress.textContent = [label, error].filter(Boolean).join(" · ");
      progress.classList.toggle("inline-error", Boolean(error));
    };
    rowStatus.set(row.target.id, update);
    update(row.analysis, row.importError);
    detail.append(progress);
    label.append(box, detail);
    rowElement.append(label);
    return rowElement;
  }
  for (const row of rows) list.append(rowItem(row));
  content.append(list);
  const footer = el("footer");
  const cancel = button(t(eligible.size ? "Cancel" : "Close"), () =>
    send({ type: "cancel" }),
  );
  const stop = button(t("Cancel Analysis"), () => {
    stop.disabled = true;
    send({ type: "cancel-analysis", revision });
  });
  const ignore = button(t("Ignore Selected"), () =>
    send({ type: "ignore", revision, ids: [...checked] }),
  );
  const save = button(
    t("Add Selected"),
    () => send({ type: "import", revision, ids: [...checked], draft: false }),
    "primary",
  );
  const draft = button(t("Add Selected and Draft"), () =>
    send({ type: "import", revision, ids: [...checked], draft: true }),
  );
  const buttons = el("div", "", "actions primary-actions");
  buttons.append(stop, cancel);
  if (message.canIgnore) buttons.append(ignore);
  buttons.append(draft, save);
  footer.append(buttons);
  selectAll.addEventListener("change", () => {
    checked.clear();
    if (selectAll.checked) for (const id of eligible) checked.add(id);
    controls?.();
  });
  controls = () => {
    selectAll.disabled = !eligible.size || working.save;
    selectAll.checked = Boolean(
      eligible.size && checked.size === eligible.size,
    );
    selectAll.indeterminate = checked.size > 0 && checked.size < eligible.size;
    for (const [id, box] of boxes) {
      box.disabled = !eligible.has(id) || working.save;
      box.checked = checked.has(id);
    }
    draft.disabled =
      working.save ||
      !available.some((row) => row.canDraft && checked.has(row.target.id));
    stop.hidden = !working.analysis;
    if (!working.analysis) stop.disabled = false;
    save.disabled = !checked.size || working.save;
    ignore.disabled = save.disabled;
    cancel.disabled = working.save;
    save.textContent = working.save
      ? t("Working…")
      : checked.size
        ? t("Add Selected ({0})", checked.size)
        : t("Add Selected");
    count.textContent = t("{0} of {1} selected", checked.size, eligible.size);
  };
  applyDraft = undefined;
  startDraft = undefined;
  showActions = undefined;
  showProjectDocumentation = undefined;
  openProjectDocumentation = undefined;
  openProjectActivity = undefined;
  showProjectActivity = undefined;
  showGitActivity = undefined;
  showProgress = (data) => rowStatus.get(data.id)?.(data.analysis, data.error);
  app.replaceChildren(
    header(
      message.title ??
        (message.canIgnore
          ? t("Review Discovered Projects")
          : t("Import Projects from Folder")),
      t("Select the projects you want to include in Lattix."),
    ),
    content,
    footer,
  );
  controls();
  (eligible.size ? selectAll : cancel).focus();
}

window.addEventListener("message", (event: MessageEvent<IntakeMessage>) => {
  const data = event.data;
  if (data.type === "project" || data.type === "batch") {
    if (data.type === "project" && data.revision === revision) return;
    if (data.revision !== revision) checked.clear();
    revision = data.revision;
    working.draft = data.type === "project" && data.draft === "running";
    if (data.type === "project") showProject(data);
    else showBatch(data);
  } else if (data.type === "working") {
    working[data.action] = data.active;
    if (!data.active && data.action === "draft" && draftingNotice) status("");
    controls?.();
  } else if (data.type === "project-changed" && revision === data.revision) {
    if (!app.querySelector(".project-sync-notice")) {
      const update = el("div", "", "notice project-sync-notice");
      update.setAttribute("role", "status");
      update.setAttribute("aria-live", "polite");
      update.append(
        el("span", t("Project details changed. Your edits have been kept.")),
        " ",
        button(t("Reload project"), () =>
          send({ type: "reload-project", revision }),
        ),
      );
      notice.after(update);
    }
  } else if (data.type === "start-draft" && revision === data.revision)
    startDraft?.();
  else if (data.type === "project-actions" && revision === data.revision)
    showActions?.(data);
  else if (data.type === "show-documentation" && revision === data.revision)
    openProjectDocumentation?.();
  else if (data.type === "show-activity" && revision === data.revision)
    openProjectActivity?.();
  else if (data.type === "project-dependencies" && revision === data.revision) {
    const container = app.querySelector<HTMLElement>(
      ".mapped-dependency-graph",
    );
    if (container)
      renderDependencyGraph(
        container,
        data.graph,
        data.focusId,
        (id) => send({ type: "open-mapped-project", revision, projectId: id }),
        t,
      );
  } else if (
    data.type === "project-documentation" &&
    revision === data.revision
  )
    showProjectDocumentation?.(data);
  else if (data.type === "project-size" && revision === data.revision)
    showFolderSize?.(data);
  else if (data.type === "project-activity" && revision === data.revision)
    showProjectActivity?.(data);
  else if (data.type === "project-git-activity" && revision === data.revision)
    showGitActivity?.(data);
  else if (data.type === "draft" && revision === data.revision)
    applyDraft?.(data);
  else if (data.type === "batch-progress" && revision === data.revision)
    showProgress?.(data);
  else if (data.type === "error") status(data.message, true);
});

const loading = el("div", "", "body");
loading.append(createNotice());
app.append(header(t("Projects")), loading);
status(t("Loading projects…"));
send({ type: "ready" });
