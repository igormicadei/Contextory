type Execute = (command: string, ...args: unknown[]) => PromiseLike<unknown>;

/** Restore only Contextory's views; preserve the rest of the user's layout. */
export async function restoreSharedSidebar(execute: Execute): Promise<void> {
  await execute("vscode.moveViews", {
    viewIds: ["contextory.projects", "contextory.tasks"],
    destinationId: "workbench.view.extension.contextory",
  });
  await execute("contextory.projects.focus");
  await execute("contextory.tasks.focus");
}
