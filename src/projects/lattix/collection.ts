import type { CatalogData } from "./model";
import { locale, projectText } from "./i18n";

export type CardKind = "project" | "group";
export type SortMode = "alphabetical" | "custom";
export type CollectionLayout = {
  sort: SortMode;
  pins: string[];
  order: Record<string, string[]>;
};
export type CardDrop = {
  kind: CardKind | "pinned";
  id: string;
  from?: string;
  parent?: string;
  anchor?: string;
  before?: boolean;
};

export function pinKey(kind: CardKind, id: string): string {
  return `${kind}:${id}`;
}

export function orderKey(kind: CardKind, parent?: string): string {
  return `${kind}:${parent ?? "root"}`;
}

export function sortCards<T extends { id: string }>(
  cards: T[],
  label: (card: T) => string,
  order?: string[],
): T[] {
  const rank = new Map(order?.map((id, index) => [id, index]));
  return [...cards].sort(
    (a, b) =>
      (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
        (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER) ||
      label(a).localeCompare(label(b), locale()),
  );
}

export function orderedProjectIds(
  data: CatalogData,
  parent?: string,
): string[] {
  const placed = new Set(
    data.placements
      .filter((item) => !parent || item.groupId === parent)
      .map((item) => item.projectId),
  );
  const projects = data.projects.filter((project) =>
    parent ? placed.has(project.id) : !placed.has(project.id),
  );
  const order =
    data.layout?.sort === "custom"
      ? data.layout.order[orderKey("project", parent)]
      : undefined;
  return sortCards(
    projects,
    (project) => projectText(project.metadata, "title"),
    order,
  ).map((project) => project.id);
}

export function orderedGroupIds(data: CatalogData, parent?: string): string[] {
  const order =
    data.layout?.sort === "custom"
      ? data.layout.order[orderKey("group", parent)]
      : undefined;
  return sortCards(
    data.groups.filter((group) => group.parent === parent),
    (group) => group.name,
    order,
  ).map((group) => group.id);
}

export function reorderIds(
  ids: string[],
  id: string,
  anchor: string,
  before = false,
): string[] {
  const order = ids.filter((item) => item !== id);
  const index = order.indexOf(anchor) + (before ? 0 : 1);
  order.splice(index, 0, id);
  return order;
}
