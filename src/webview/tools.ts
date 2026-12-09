export const toolLabels = {
  documentation: "Documentation",
  catalog: "Knowledge",
  versions: "Versions & Releases",
  agents: "Agents",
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
