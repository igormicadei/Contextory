import { t } from "./i18n";
import type { Metadata, ProjectIcon } from "./model";

type Row = Record<string, string>;
type Option = [string, string];
type Field = {
  key: string;
  label: string;
  options?: Option[];
  multiline?: boolean;
  when?: (row: Row) => boolean;
};
type Entry = Record<string, unknown>;
type Section = {
  title: string;
  add: string;
  fields: Field[];
  read(entry: Entry): Row;
  write(row: Row): Entry;
};
const value = (input: unknown) => (typeof input === "string" ? input : "");
const input = (key: string, label: string, when?: Field["when"]): Field => ({
  key,
  label,
  when,
});
const select = (
  key: string,
  label: string,
  options: Option[],
  when?: Field["when"],
): Field => ({ key, label, options, when });
const languageOptions: Option[] = [
  ["", "Any language"],
  ["en", "English"],
  ["pt-BR", "Brazilian Portuguese"],
];
const packageManagers: Option[] = [
  ["npm", "npm"],
  ["pip", "pip"],
];

const sections: Record<string, Section> = {
  install: {
    title: "Registry and Git install methods",
    add: "Add Install Method",
    fields: [
      select("manager", "Method", [...packageManagers, ["git", "Git"]]),
      input("name", "Package name", (row) => row.manager !== "git"),
      input("registry", "npm registry URL", (row) => row.manager === "npm"),
      input("index", "pip index URL", (row) => row.manager === "pip"),
      input("url", "Git repository URL", (row) => row.manager === "git"),
      select(
        "refKind",
        "Git reference type",
        [
          ["", "Default branch"],
          ["branch", "Branch"],
          ["tag", "Tag"],
          ["commit", "Commit"],
        ],
        (row) => row.manager === "git",
      ),
      input(
        "refValue",
        "Git reference",
        (row) => row.manager === "git" && Boolean(row.refKind),
      ),
    ],
    read: (row) => {
      const ref = row.ref as Entry | undefined;
      return {
        manager: value(row.manager),
        name: value(row.name),
        registry: value(row.registry),
        index: value(row.index),
        url: value(row.url),
        refKind: value(ref?.kind),
        refValue: value(ref?.value),
      };
    },
    write: (row) => {
      if (row.manager === "git")
        return {
          manager: row.manager,
          url: row.url,
          ref: row.refKind
            ? { kind: row.refKind, value: row.refValue }
            : undefined,
        };
      return {
        manager: row.manager,
        name: row.name,
        ...(row.manager === "npm"
          ? { registry: row.registry || undefined }
          : { index: row.index || undefined }),
      };
    },
  },
  localPackages: {
    title: "Local installation methods",
    add: "Add Local Install Method",
    fields: [
      input("manager", "Provider or tool"),
      input("language", "Language or framework"),
      input("name", "Package or component name"),
      input("path", "Source folder (use . for the project root)"),
      input("version", "Package version"),
      input("artifact", "Built package path"),
      {
        key: "instructions",
        label: "Installation instructions",
        multiline: true,
      },
    ],
    read: (row) => ({
      manager: value(row.manager),
      language: value(row.language),
      name: value(row.name),
      path: value(row.path),
      version: value(row.version),
      artifact: value(row.artifact),
      instructions: value(row.instructions),
    }),
    write: (row) => ({
      ...row,
      path: row.path || ".",
      language: row.language || undefined,
      version: row.version || undefined,
      artifact: row.artifact || undefined,
      instructions: row.instructions || undefined,
    }),
  },
  documentation: {
    title: "Documentation",
    add: "Add Documentation",
    fields: [
      input("label", "Label"),
      select("kind", "Location type", [
        ["path", "Project-relative file"],
        ["url", "HTTPS link"],
      ]),
      input("location", "File path or HTTPS URL"),
      select("format", "Format", [
        ["markdown", "Markdown"],
        ["text", "Text or web page"],
      ]),
      select("locale", "Language", languageOptions),
    ],
    read: (row) => ({
      label: value(row.label),
      kind: row.url ? "url" : "path",
      location: value(row.url ?? row.path),
      format: value(row.format),
      locale: value(row.locale),
    }),
    write: (row) => ({
      label: row.label,
      [row.kind]: row.location,
      format: row.format,
      locale: row.locale || undefined,
    }),
  },
  links: {
    title: "Project links",
    add: "Add Link",
    fields: [
      input("label", "Label"),
      input("url", "HTTPS URL"),
      select("locale", "Language", languageOptions),
    ],
    read: (row) => ({
      label: value(row.label),
      url: value(row.url),
      locale: value(row.locale),
    }),
    write: (row) => ({ ...row, locale: row.locale || undefined }),
  },
  vsix: {
    title: "VSIX files",
    add: "Add VSIX Path",
    fields: [input("path", "Project-relative VSIX path")],
    read: (row) => ({ path: value(row.path) }),
    write: (row) => row,
  },
};

function label(text: string, control: HTMLElement): HTMLLabelElement {
  const wrapper = document.createElement("label");
  wrapper.className = "field";
  const caption = document.createElement("span");
  caption.textContent = t(text);
  wrapper.append(caption, control);
  return wrapper;
}

export function advancedFields(metadata?: Metadata, observedVersion?: string) {
  const group = document.createElement("fieldset");
  group.className = "advanced";
  const settings = document.createElement("section");
  settings.className = "advanced-settings detail-card";
  group.append(settings);
  const scalar = (key: string, title: string, initial = "") => {
    const control = document.createElement("input");
    control.name = key;
    control.value = initial;
    settings.append(label(title, control));
    return control;
  };
  const version = scalar(
    "version",
    "Project version (optional override)",
    metadata?.version,
  );
  version.placeholder = observedVersion ?? "";
  const changelog = scalar(
    "changelog",
    "Changelog path or HTTPS URL",
    metadata?.changelog,
  );
  const iconType = document.createElement("select");
  iconType.name = "iconType";
  for (const [value, text] of [
    ["", "Use project initial"],
    ["material", "Google Material Icon"],
    ["svg", "SVG image"],
  ] as const) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = t(text);
    iconType.append(option);
  }
  iconType.value = metadata?.icon?.type ?? "";
  settings.append(label("Project icon", iconType));
  const iconName = document.createElement("input");
  iconName.name = "materialIconName";
  iconName.value =
    metadata?.icon?.type === "material" ? metadata.icon.name : "";
  iconName.placeholder = "home";
  const iconNameField = label("Google Material Icon name", iconName);
  settings.append(iconNameField);
  const svgMarkup = document.createElement("textarea");
  svgMarkup.name = "svgIconMarkup";
  svgMarkup.className = "json";
  svgMarkup.rows = 4;
  svgMarkup.placeholder =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="..."/></svg>';
  svgMarkup.value = metadata?.icon?.type === "svg" ? metadata.icon.markup : "";
  const svgField = label("Inline SVG markup", svgMarkup);
  svgField.classList.add("project-icon-svg-field");
  settings.append(svgField);
  const iconValues = (initial?: Metadata) => ({
    type: initial?.icon?.type ?? "",
    name: initial?.icon?.type === "material" ? initial.icon.name : "",
    markup: initial?.icon?.type === "svg" ? initial.icon.markup : "",
  });
  const syncIconFields = () => {
    iconNameField.hidden = iconType.value !== "material";
    svgField.hidden = iconType.value !== "svg";
  };
  iconType.addEventListener("change", syncIconFields);
  syncIconFields();
  const listeners = new Set<() => void>();
  const notifyIconChange = () => listeners.forEach((listener) => listener());
  for (const control of [iconType, iconName, svgMarkup]) {
    control.addEventListener("input", notifyIconChange);
    control.addEventListener("change", notifyIconChange);
  }
  const currentIcon = (): ProjectIcon | undefined => {
    if (iconType.value === "material" && iconName.value.trim())
      return { type: "material", name: iconName.value.trim() };
    if (iconType.value === "svg" && svgMarkup.value.trim())
      return { type: "svg", markup: svgMarkup.value.trim() };
    return undefined;
  };
  const custom = document.createElement("textarea");
  custom.name = "custom";
  custom.className = "json";
  const extension = (initial?: Metadata) => {
    const {
      title,
      description,
      translations,
      slug,
      repository,
      tags,
      schemaVersion,
      projectId,
      version,
      changelog,
      icon,
      documentation,
      install,
      localPackages,
      links,
      extension,
      ...remaining
    } = initial ?? {};
    return remaining;
  };
  const serializeCustom = (initial?: Metadata) => {
    const fields = extension(initial);
    return Object.keys(fields).length ? JSON.stringify(fields, null, 2) : "";
  };
  custom.value = serializeCustom(metadata);
  const lists = new Map<string, ReturnType<typeof list>>();
  for (const [key, section] of Object.entries(sections))
    lists.set(key, list(group, key, section));
  const advancedCustom = document.createElement("details");
  advancedCustom.className = "detail-card";
  const customHeading = document.createElement("summary");
  customHeading.textContent = t("Custom fields");
  advancedCustom.append(customHeading, label("Custom metadata (JSON)", custom));
  group.append(advancedCustom);

  const entries = (key: string, initial?: Metadata): Entry[] => {
    if (key === "vsix")
      return (initial?.extension?.vsix ?? []).map((path) => ({ path }));
    const values = initial?.[key];
    return Array.isArray(values) ? values : [];
  };
  for (const [key, editor] of lists) editor.set(entries(key, metadata));
  const snapshot = () => ({
    version: version.value,
    changelog: changelog.value,
    custom: custom.value,
    icon: {
      type: iconType.value,
      name: iconName.value,
      markup: svgMarkup.value,
    },
    lists: new Map(
      [...lists].map(([key, editor]) => [key, JSON.stringify(editor.read())]),
    ),
  });

  return {
    group,
    snapshot,
    iconValue: currentIcon,
    onIconChange(listener: () => void) {
      listeners.add(listener);
    },
    read() {
      let supplemental: Entry = {};
      if (custom.value.trim()) {
        try {
          supplemental = JSON.parse(custom.value);
        } catch {
          throw new Error(t("Custom metadata must be valid JSON."));
        }
        if (
          !supplemental ||
          typeof supplemental !== "object" ||
          Array.isArray(supplemental)
        ) {
          throw new Error(t("Custom metadata must be a JSON object."));
        }
      }
      if (iconType.value === "material" && !iconName.value.trim())
        throw new Error(t("Enter a Google Material Icon name."));
      if (iconType.value === "svg" && !svgMarkup.value.trim())
        throw new Error(t("Paste inline SVG markup."));
      const known: Entry = {
        version: version.value.trim() || undefined,
        changelog: changelog.value.trim() || undefined,
        icon: currentIcon(),
      };
      for (const [key, editor] of lists) {
        const rows = editor.read();
        if (key === "vsix")
          known.extension = rows.length
            ? { vsix: rows.map((row) => row.path) }
            : undefined;
        else known[key] = rows.length ? rows : undefined;
      }
      return JSON.stringify({ ...supplemental, ...known });
    },
    apply(next: Metadata, before: ReturnType<typeof snapshot>): boolean {
      let changed = false;
      for (const [control, previous, proposed] of [
        [version, before.version, next.version ?? ""],
        [changelog, before.changelog, next.changelog ?? ""],
        [custom, before.custom, serializeCustom(next)],
      ] as const) {
        if (control.value === previous && control.value !== proposed) {
          control.value = proposed;
          changed = true;
        }
      }
      const nextIcon = iconValues(next);
      for (const [control, key] of [
        [iconType, "type"],
        [iconName, "name"],
        [svgMarkup, "markup"],
      ] as const) {
        const previous = before.icon[key];
        const proposed = nextIcon[key];
        if (control.value === previous && control.value !== proposed) {
          control.value = proposed;
          changed = true;
        }
      }
      syncIconFields();
      if (changed) notifyIconChange();
      for (const [key, editor] of lists) {
        const current = JSON.stringify(editor.read());
        const proposed = entries(key, next);
        if (
          current === before.lists.get(key) &&
          current !== JSON.stringify(proposed)
        ) {
          editor.set(proposed);
          changed = true;
        }
      }
      return changed;
    },
  };
}

function list(parent: HTMLElement, key: string, section: Section) {
  const container = document.createElement("section");
  container.className = "advanced-list detail-card";
  const heading = document.createElement("h3");
  heading.textContent = t(section.title);
  const rows = document.createElement("div");
  rows.dataset.section = key;
  const add = document.createElement("button");
  add.type = "button";
  add.textContent = t(section.add);
  container.append(heading, rows, add);
  parent.append(container);
  const readers = new Map<HTMLElement, () => Entry>();
  function append(initial: Row) {
    const row = document.createElement("div");
    row.className = "advanced-row";
    const controls = section.fields.map((field) => {
      const control = field.options
        ? document.createElement("select")
        : document.createElement(field.multiline ? "textarea" : "input");
      control.name = `${key}.${field.key}`;
      if (control instanceof HTMLSelectElement) {
        const options = [...field.options!];
        if (
          initial[field.key] &&
          !options.some(([id]) => id === initial[field.key])
        )
          options.push([initial[field.key], initial[field.key]]);
        for (const [id, text] of options) control.add(new Option(t(text), id));
        if (options.some(([id]) => id === initial[field.key]))
          control.value = initial[field.key];
      } else control.value = initial[field.key] ?? "";
      const wrapper = label(field.label, control);
      row.append(wrapper);
      return { field, control, wrapper };
    });
    const fields = (): Row =>
      Object.fromEntries(
        controls.map(({ field, control }) => [field.key, control.value.trim()]),
      );
    const update = () => {
      const values = fields();
      for (const { field, wrapper, control } of controls) {
        wrapper.hidden = field.when !== undefined && !field.when(values);
        control.disabled = wrapper.hidden;
      }
    };
    row.addEventListener("change", update);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = t("Remove entry");
    remove.addEventListener("click", () => {
      readers.delete(row);
      row.remove();
      add.disabled = false;
      add.focus();
    });
    row.append(remove);
    rows.append(row);
    readers.set(row, () => section.write(fields()));
    add.disabled = readers.size >= (key === "vsix" ? 50 : 30);
    update();
    return controls[0]?.control;
  }
  add.addEventListener("click", () => append({})?.focus());
  return {
    set(entries: Entry[]) {
      readers.clear();
      rows.replaceChildren();
      add.disabled = false;
      entries.forEach((entry) => append(section.read(entry)));
    },
    read: () => [...readers.values()].map((read) => read()),
  };
}
