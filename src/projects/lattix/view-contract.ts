import type { CatalogData } from "./model";
import type { CardDrop, SortMode } from "./collection";

export type ViewState = {
  data: CatalogData;
  discoveryCount: number;
  busy: boolean;
  activeProjectIds: string[];
  versions: Record<string, string>;
  collapsedGroups: string[];
};
export const projectActions = [
  "develop",
  "storage",
  "releases",
  "worktrees",
  "open",
  "new",
  "add",
  "reveal",
  "docs",
  "vsix",
  "vsixVersions",
  "downloadLatest",
  "downloadRelease",
  "latest",
  "versions",
  "updates",
  "edit",
  "json",
  "link",
  "relink",
  "group",
  "move",
  "unplace",
  "draft",
  "ctxReference",
  "links",
  "localPackages",
  "pin",
  "unpin",
  "remove",
] as const;
export type ProjectAction = (typeof projectActions)[number];
export type ProjectMenuItem = {
  label: string;
  value: ProjectAction;
  section: string;
  description?: string;
};
export type ViewAction = {
  type:
    | "ready"
    | "default"
    | "review"
    | "group"
    | "group-remove"
    | "group-collapse"
    | "group-pin"
    | "drop"
    | "sort"
    | "menu"
    | "project-action"
    | "details"
    | "refresh"
    | "updates"
    | "add-project"
    | "import-projects";
  projectId?: string;
  groupId?: string;
  drop?: CardDrop;
  sort?: SortMode;
  pinned?: boolean;
  collapsed?: boolean;
  requestId?: number;
  action?: ProjectAction;
};
