export const toolLabels = {
  project: "Overview",
  development: "Development",
  storage: "Storage & cleanup",
  worktrees: "Worktrees",
  dependencies: "Dependencies",
  documentation: "Documentation",
  catalog: "Knowledge",
  versions: "Versions & Releases",
  history: "History",
  map: "Code map",
  architecture: "Architecture",
  help: "Help",
} as const;

export type EditorTool = keyof typeof toolLabels;
export type WebviewSurface = "sidebar" | "flow" | "relationships" | EditorTool;

export function isEditorTool(value: unknown): value is EditorTool {
  return typeof value === "string" && Object.hasOwn(toolLabels, value);
}
