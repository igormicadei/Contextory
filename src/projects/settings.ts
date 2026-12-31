import * as vscode from "vscode";

/** Resource ownership stays with Contextory; explicit legacy preferences remain readable. */
export function projectSettings() {
  const current = vscode.workspace.getConfiguration("contextory.projects");
  const legacy = vscode.workspace.getConfiguration("lattix");
  return {
    get<T>(key: string, fallback: T): T {
      const inspected = current.inspect<T>(key);
      if (
        inspected?.workspaceFolderValue !== undefined ||
        inspected?.workspaceValue !== undefined ||
        inspected?.globalValue !== undefined
      )
        return current.get<T>(key, fallback);
      const previous = legacy.inspect<T>(key);
      return previous?.workspaceFolderValue !== undefined ||
        previous?.workspaceValue !== undefined ||
        previous?.globalValue !== undefined
        ? legacy.get<T>(key, fallback)
        : current.get<T>(key, fallback);
    },
  };
}
