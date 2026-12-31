import { projectText, t } from "./i18n";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path, { dirname, join } from "node:path";
import lockfile from "proper-lockfile";
import { watchFile, unwatchFile, type Stats } from "node:fs";
import { inside, metadataMaxBytes, projectRoot, readMetadata } from "./host";
import { nextGroupColor } from "./group-colors";
import {
  cleanTags,
  metadataSchema,
  projectById,
  projectMetadataTarget,
} from "./model";
import type {
  CatalogData,
  Group,
  Metadata,
  Project,
  Summary,
  Target,
} from "./model";
import {
  orderedGroupIds,
  orderedProjectIds,
  orderKey,
  pinKey,
  reorderIds,
  sortCards,
} from "./collection";
import type { CardDrop, CardKind, SortMode } from "./collection";

function emptyCatalog(): CatalogData {
  return {
    version: 1,
    projects: [],
    groups: [],
    placements: [],
    dependencies: [],
    discovery: { ignored: [], seen: [] },
  };
}

type IntakeEntry = {
  target: Target;
  metadata: Metadata;
  summary?: Summary;
  manifest?: Metadata | null;
};
const lockOptions = {
  realpath: false,
  stale: 30_000,
  retries: { retries: 12, factor: 1.5, minTimeout: 35, maxTimeout: 400 },
};

export class Catalog {
  readonly path: string;
  constructor(readonly directory: string) {
    this.path = join(directory, "catalog.json");
  }

  watch(changed: () => void, interval = 500): () => void {
    const listener = (current: Stats, previous: Stats) => {
      if (
        current.mtimeMs !== previous.mtimeMs ||
        current.ctimeMs !== previous.ctimeMs ||
        current.size !== previous.size ||
        current.ino !== previous.ino
      )
        changed();
    };
    // Stat polling survives atomic replacement and also observes a first import.
    watchFile(this.path, { persistent: false, interval }, listener);
    return () => unwatchFile(this.path, listener);
  }

  async read(): Promise<CatalogData> {
    let raw: string;
    try {
      raw = await readFile(this.path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        return emptyCatalog();
      throw error;
    }
    const data = JSON.parse(raw) as CatalogData;
    if (
      data.version !== 1 ||
      !Array.isArray(data.projects) ||
      !Array.isArray(data.dependencies) ||
      !Array.isArray(data.groups) ||
      !Array.isArray(data.placements) ||
      !data.discovery
    ) {
      throw new Error(t("The Lattix catalog has an unsupported format."));
    }
    for (let index = 0; index < data.projects.length; index += 32) {
      await Promise.all(
        data.projects.slice(index, index + 32).map(async (project) => {
          const target = projectMetadataTarget(project);
          if (!target) return;
          const manifest = await projectRoot(target)
            .then(readMetadata)
            .catch(() => undefined);
          if (manifest) project.metadata = manifest;
        }),
      );
    }
    return data;
  }

  async change<T>(mutate: (data: CatalogData) => T | Promise<T>): Promise<T> {
    await mkdir(this.directory, { recursive: true });
    const release = await lockfile.lock(this.path, lockOptions);
    try {
      const data = await this.read();
      const result = await mutate(data);
      if (data.layout) {
        const projects = new Set(data.projects.map((project) => project.id));
        const groups = new Set(data.groups.map((group) => group.id));
        data.layout.pins = data.layout.pins.filter((pin) =>
          pin.startsWith("project:")
            ? projects.has(pin.slice(8))
            : groups.has(pin.slice(6)),
        );
        for (const [key, ids] of Object.entries(data.layout.order)) {
          const [kind, parent] = key.split(":");
          if (parent !== "root" && !groups.has(parent))
            delete data.layout.order[key];
          else
            data.layout.order[key] = ids.filter((id) =>
              (kind === "project" ? projects : groups).has(id),
            );
        }
      }
      await writeAtomic(this.path, data);
      return result;
    } finally {
      await release();
    }
  }

  async add(
    metadata: Metadata,
    target: Target,
    groupId?: string,
    summary?: Summary,
    manifest?: Metadata | null,
  ): Promise<Project> {
    return this.change(async (data) => {
      if (groupId && !data.groups.some((group) => group.id === groupId))
        throw new Error(t("The destination group no longer exists."));
      const { project } = await register(data, {
        metadata,
        target,
        summary,
        manifest,
      });
      if (groupId) place(data, project.id, groupId);
      return project;
    });
  }

  async import(
    entries: IntakeEntry[],
  ): Promise<{ targetId: string; added: boolean; error?: string }[]> {
    return this.change(async (data) => {
      const results = [];
      for (const entry of entries) {
        try {
          results.push({
            targetId: entry.target.id,
            added: (await register(data, entry)).added,
          });
        } catch (error) {
          results.push({
            targetId: entry.target.id,
            added: false,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      return results;
    });
  }

  async edit(
    id: string,
    metadata: Metadata,
    options?: {
      baseline: Project;
      summary?: Summary;
      manifest?: Metadata | null;
      targetId?: string;
      beforeWrite?: () => Promise<void>;
    },
  ): Promise<Project> {
    return this.change(async (data) => {
      const project = projectById(data, id);
      if (
        options &&
        (!same(project.metadata, options.baseline.metadata) ||
          !same(project.summary, options.baseline.summary) ||
          !same(project.targets, options.baseline.targets) ||
          project.metadataTarget !== options.baseline.metadataTarget)
      ) {
        throw new Error(
          t(
            "Project details changed after this form opened. Reopen the draft to review the current values.",
          ),
        );
      }
      const owner = projectMetadataTarget(project);
      const target = options?.targetId
        ? project.targets.find(
            (item) => item.id === options.targetId && item.kind === "folder",
          )
        : owner;
      if (options?.targetId && !target)
        throw new Error(t("A project folder target is required."));
      const next = validatedMetadata(data, metadata, id);
      await options?.beforeWrite?.();
      const expected =
        options?.manifest === undefined && target?.id === owner?.id
          ? options?.baseline.metadata
          : options?.manifest;
      project.metadata = target
        ? await persistMetadata(
            target,
            next,
            expected,
            project.metadata.projectId,
          )
        : next;
      if (options?.targetId) project.metadataTarget = options.targetId;
      if (options) project.summary = options.summary;
      return project;
    });
  }

  async link(id: string, target: Target, replaceId?: string): Promise<Project> {
    return this.change(async (data) => {
      const project = projectById(data, id);
      if (
        data.projects.some(
          (item) =>
            item.id !== id &&
            item.targets.some((entry) => entry.key === target.key),
        )
      ) {
        throw new Error(
          t("This location is already linked to another project."),
        );
      }
      const owner = projectMetadataTarget(project);
      if (replaceId) {
        const index = project.targets.findIndex(
          (item) => item.id === replaceId,
        );
        if (index < 0 || project.targets[index].kind !== target.kind)
          throw new Error(t("Select a replacement of the same type."));
        if (
          project.targets.some(
            (item) => item.id !== replaceId && item.key === target.key,
          )
        )
          throw new Error(t("That location is already linked."));
        const previous = project.targets[index];
        if (previous.kind === "folder")
          for (const dependency of data.dependencies) {
            const moved = movedPath(
              previous.label,
              target.label,
              dependency.root,
            );
            if (!moved) continue;
            dependency.root = moved;
            if (dependency.interpreter)
              dependency.interpreter =
                movedPath(
                  previous.label,
                  target.label,
                  dependency.interpreter,
                ) ?? dependency.interpreter;
            const [, kind, resource] =
              /^(npm|pip|git):(.*)$/.exec(dependency.resource) ?? [];
            if (kind && resource) {
              const next = movedPath(previous.label, target.label, resource);
              if (next)
                dependency.resource =
                  kind +
                  ":" +
                  (process.platform === "win32" ? next.toLowerCase() : next);
            }
            dependency.status = "unknown";
            dependency.checkedAt = undefined;
          }
        project.targets[index] = { ...target, id: replaceId };
      } else if (!project.targets.some((item) => item.key === target.key))
        project.targets.push(target);
      if (target.kind === "folder" && (!owner || owner.id === replaceId)) {
        const root = await projectRoot(target);
        const manifest = await readMetadata(root);
        project.metadata = manifest
          ? validatedMetadata(data, manifest, id)
          : await persistMetadata(target, project.metadata, null);
      }
      return project;
    });
  }

  async group(
    name: string,
    parent?: string,
    projectId?: string,
    moveFrom?: string,
  ): Promise<Group> {
    return this.change((data) => {
      const label = name.trim();
      if (!label || label.length > 100)
        throw new Error(t("Enter a group name between 1 and 100 characters."));
      if (parent && !data.groups.some((group) => group.id === parent))
        throw new Error(t("The parent group no longer exists."));
      if (
        data.groups.some(
          (group) =>
            group.parent === parent &&
            group.name.toLowerCase() === label.toLowerCase(),
        )
      ) {
        throw new Error(t("A group with this name already exists here."));
      }
      const id = randomUUID();
      const group = {
        id,
        name: label,
        parent,
        color: nextGroupColor(data.groups, id, parent),
      };
      data.groups.push(group);
      if (projectId) {
        place(data, projectId, group.id);
        if (moveFrom) removePlacement(data, projectId, moveFrom);
      }
      return group;
    });
  }

  async removeGroup(groupId: string): Promise<void> {
    await this.change((data) => {
      if (!data.groups.some((group) => group.id === groupId))
        throw new Error(t("The group no longer exists."));
      for (const group of data.groups)
        if (group.parent === groupId) group.parent = undefined;
      data.groups = data.groups.filter((group) => group.id !== groupId);
      data.placements = data.placements.filter(
        (placement) => placement.groupId !== groupId,
      );
    });
  }

  async place(
    projectId: string,
    groupId?: string,
    removeFrom?: string,
  ): Promise<void> {
    await this.change((data) => {
      projectById(data, projectId);
      if (groupId) place(data, projectId, groupId);
      if (removeFrom && removeFrom !== groupId)
        removePlacement(data, projectId, removeFrom);
    });
  }

  async sortCards(sort: SortMode): Promise<void> {
    await this.change((data) => {
      collectionLayout(data).sort = sort;
    });
  }

  async pin(kind: CardKind, id: string, pinned: boolean): Promise<void> {
    await this.change((data) => {
      if (
        !(kind === "project" ? data.projects : data.groups).some(
          (item) => item.id === id,
        )
      )
        return;
      const layout = collectionLayout(data);
      const key = pinKey(kind, id);
      if (!pinned) layout.pins = layout.pins.filter((item) => item !== key);
      else if (!layout.pins.includes(key)) layout.pins.push(key);
    });
  }

  async dropCard({
    kind,
    id,
    from,
    parent,
    anchor,
    before,
  }: CardDrop): Promise<void> {
    await this.change((data) => {
      if (id === anchor) return;
      const layout = collectionLayout(data);
      if (kind === "pinned") {
        if (
          !anchor ||
          !layout.pins.includes(id) ||
          !layout.pins.includes(anchor)
        )
          return;
        const labels = new Map([
          ...data.projects.map(
            (project) =>
              [
                pinKey("project", project.id),
                projectText(project.metadata, "title"),
              ] as const,
          ),
          ...data.groups.map(
            (group) => [pinKey("group", group.id), group.name] as const,
          ),
        ]);
        const ids =
          layout.sort === "custom"
            ? layout.pins
            : sortCards(
                layout.pins.map((id) => ({ id })),
                (card) => labels.get(card.id) ?? "",
              ).map((card) => card.id);
        layout.pins = reorderIds(ids, id, anchor, before);
      } else if (kind === "group") {
        const ids = orderedGroupIds(data, parent);
        if (!anchor || !ids.includes(id) || !ids.includes(anchor)) return;
        layout.order[orderKey(kind, parent)] = reorderIds(
          ids,
          id,
          anchor,
          before,
        );
      } else {
        if (
          !orderedProjectIds(data, from).includes(id) ||
          (parent && !data.groups.some((group) => group.id === parent))
        )
          return;
        const ids = orderedProjectIds(data, parent);
        if (anchor && !ids.includes(anchor)) return;
        if (parent !== from) {
          if (parent) place(data, id, parent);
          if (from) removePlacement(data, id, from);
        }
        if (
          !anchor ||
          (!parent && data.placements.some((item) => item.projectId === id))
        )
          return;
        layout.order[orderKey(kind, parent)] = reorderIds(
          ids,
          id,
          anchor,
          before,
        );
      }
      layout.sort = "custom";
    });
  }
}

function collectionLayout(data: CatalogData) {
  return (data.layout ??= { sort: "alphabetical", pins: [], order: {} });
}

function removePlacement(
  data: CatalogData,
  projectId: string,
  groupId: string,
): void {
  data.placements = data.placements.filter(
    (placement) =>
      placement.projectId !== projectId || placement.groupId !== groupId,
  );
}

function movedPath(
  before: string,
  after: string,
  value: string,
): string | undefined {
  if (!path.isAbsolute(value)) return undefined;
  const relative = path.relative(before, value);
  if (
    relative === ".." ||
    relative.startsWith(".." + path.sep) ||
    path.isAbsolute(relative)
  )
    return undefined;
  return path.join(after, relative);
}

async function register(
  data: CatalogData,
  { metadata, target, summary, manifest }: IntakeEntry,
): Promise<{ project: Project; added: boolean }> {
  const existing = data.projects.find((project) =>
    project.targets.some((item) => item.key === target.key),
  );
  if (existing) return { project: existing, added: false };
  const next = validatedMetadata(data, metadata);
  const project: Project = {
    id: randomUUID(),
    metadata:
      target.kind === "folder"
        ? await persistMetadata(target, next, manifest)
        : next,
    targets: [target],
    defaultTarget: target.id,
  };
  if (summary) project.summary = summary;
  data.projects.push(project);
  return { project, added: true };
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

async function persistMetadata(
  target: Target,
  value: Metadata,
  expected?: Metadata | null,
  projectId?: string,
): Promise<Metadata> {
  const root = await projectRoot(target);
  const folder = join(root, ".lattix");
  await mkdir(folder, { recursive: true });
  const destination = join(await inside(root, ".lattix"), "project.json");
  const release = await lockfile.lock(destination, lockOptions);
  try {
    const current = await readMetadata(root);
    if (expected !== undefined && !same(expected, current ?? null)) {
      throw new Error(
        t(
          "The project metadata file changed. Reopen the project or import checklist and try again.",
        ),
      );
    }
    const projectIdToSave =
      current?.projectId ??
      value.projectId ??
      projectId ??
      (current ? undefined : randomUUID());
    const metadata = projectIdToSave
      ? { ...value, projectId: projectIdToSave }
      : value;
    if (!same(current, metadata)) {
      const content = JSON.stringify(metadata, null, 2) + "\n";
      if (Buffer.byteLength(content) > metadataMaxBytes)
        throw new Error(t("File exceeds the size limit for this operation."));
      await writeAtomicText(destination, content);
    }
    return metadata;
  } finally {
    await release();
  }
}

export function validatedMetadata(
  data: CatalogData,
  value: unknown,
  id?: string,
): Metadata {
  const metadata = metadataSchema.parse(value);
  if (
    data.projects.some(
      (project) => project.id !== id && project.metadata.slug === metadata.slug,
    )
  ) {
    throw new Error(t("That slug is already used in Lattix."));
  }
  if (metadata.tags) metadata.tags = cleanTags(metadata.tags);
  return metadata;
}

function place(data: CatalogData, projectId: string, groupId: string): void {
  projectById(data, projectId);
  if (!data.groups.some((group) => group.id === groupId))
    throw new Error(t("The destination group no longer exists."));
  if (
    !data.placements.some(
      (item) => item.projectId === projectId && item.groupId === groupId,
    )
  )
    data.placements.push({ projectId, groupId });
}

export function writeAtomic(path: string, value: unknown): Promise<void> {
  return writeAtomicText(path, JSON.stringify(value, null, 2) + "\n");
}

async function writeAtomicText(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temp, content, { mode: 0o600, flag: "wx" });
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}
