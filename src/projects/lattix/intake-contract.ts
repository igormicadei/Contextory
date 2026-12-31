import type { Metadata, Summary, Target } from "./model";
import type { Bilingual } from "./i18n";
import type { ProjectMenuItem } from "./view-contract";
import type { ProjectActivity } from "./project-activity";
import type { GitActivityViewState } from "./git-activity";
import type { DependencyGraph } from "../dependency-graph";

export type ProjectDraft = {
  metadata: Metadata;
  summary: Bilingual<string>;
  evidence: string[];
};
export const folderStorageCategories = {
  test: "Validation and test output",
  build: "Build and release output",
  python: "Python environments",
  node: "Node dependencies",
  assets: "Data and model assets",
  runtime: "Runtime and deployment files",
  cache: "Tool caches",
  context: "Contextory state and tooling",
  git: "Git metadata and objects",
  other: "Source and other project files",
} as const;
export type FolderStorageCategory = keyof typeof folderStorageCategories;
export type FolderStorageEntry = {
  path: string;
  bytes: number;
  category: FolderStorageCategory;
};
export type FolderStorageSummary = {
  label: string;
  totalBytes: number;
  fileCount: number;
  directoryCount: number;
  scannedEntries: number;
  categories: Record<FolderStorageCategory, number>;
  firstLevel: FolderStorageEntry[];
  firstLevelOmitted: number;
  nested: FolderStorageEntry[];
  nestedOmitted: number;
  unreadableCount: number;
  unreadablePaths: string[];
  unreadableOmitted: number;
  skippedSymlinkCount: number;
  entryLimitReached: boolean;
  depthLimitReached: boolean;
  partial: boolean;
};
export type FolderStorageRoot = {
  label: string;
  summary?: FolderStorageSummary;
  error?: string;
};
export type IntakePreview = {
  target: Target;
  metadata: Metadata;
  origin: "manifest" | "suggested";
  alreadyAdded: boolean;
  repositorySuggestion?: string;
  canDraft?: boolean;
  observedVersion?: string;
  issue?: string;
};
export type BatchRow = IntakePreview & {
  marker: string;
  imported?: boolean;
  analysis?: "running" | "done" | "failed" | "canceled";
  importError?: string;
};
export type WorkspaceLocation = { name: string; uri: string; label: string };
export type ProjectDetailsActions = {
  items: ProjectMenuItem[];
  groups: string[];
};
export type IntakeFields = {
  title: string;
  titlePt: string;
  slug: string;
  description: string;
  descriptionPt: string;
  summary: string;
  summaryPt: string;
  tags: string;
  repository: string;
  details: string;
};

export type IntakeMessage =
  | { type: "project-changed"; revision: number }
  | {
      type: "project-dependencies";
      revision: number;
      focusId: string;
      graph: DependencyGraph;
    }
  | {
      type: "project";
      revision: number;
      preview?: IntakePreview;
      locations: WorkspaceLocation[];
      editing?: boolean;
      summary?: Summary;
      draft?: ProjectDraft | "running" | "stale";
      initialTab?: "overview" | "documentation" | "activity";
    }
  | {
      type: "project-size";
      revision: number;
      status: "loading" | "ready" | "unavailable";
      roots: FolderStorageRoot[];
      error?: string;
    }
  | {
      type: "project-activity";
      revision: number;
      roots: (ProjectActivity & { label: string })[];
      loading?: boolean;
    }
  | {
      type: "project-git-activity";
      revision: number;
      state: GitActivityViewState;
    }
  | ({ type: "project-actions"; revision: number } & ProjectDetailsActions)
  | { type: "show-documentation"; revision: number }
  | { type: "show-activity"; revision: number }
  | { type: "load-project-documentation"; revision: number }
  | {
      type: "project-documentation";
      revision: number;
      kind: "site";
      html: string;
      baseUri: string;
      title: string;
    }
  | {
      type: "project-documentation";
      revision: number;
      kind: "markdown";
      text: string;
      baseUri: string;
      title: string;
    }
  | {
      type: "project-documentation";
      revision: number;
      kind: "unavailable" | "error";
      error?: string;
      title: string;
    }
  | { type: "start-draft"; revision: number }
  | {
      type: "batch";
      revision: number;
      source: string;
      rows: BatchRow[];
      canIgnore: boolean;
      title?: string;
    }
  | {
      type: "batch-progress";
      revision: number;
      id: string;
      analysis: BatchRow["analysis"];
      error?: string;
    }
  | ({ type: "draft"; revision: number } & ProjectDraft)
  | {
      type: "working";
      action: "draft" | "target" | "save" | "analysis" | "projectAction";
      active: boolean;
    }
  | { type: "error"; message: string };
