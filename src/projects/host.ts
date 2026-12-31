import * as vscode from "vscode";
import { join, dirname } from "node:path";
import { Portfolio, type PortfolioHost } from "./lattix/extension";
import { previewPortfolioImport, applyPortfolioImport } from "./migration";

export function activatePortfolio(
  context: vscode.ExtensionContext,
  host: PortfolioHost,
) {
  const directory = join(context.globalStorageUri.fsPath, "portfolio");
  const proxy = new Proxy(context, {
    get(target, key) {
      if (key === "globalStorageUri") return vscode.Uri.file(directory);
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const portfolio = new Portfolio(proxy, host);
  context.subscriptions.push(portfolio);
  portfolio.start();
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "contextory.projects.importLegacyCatalog",
      async () => {
        const source = join(
          dirname(context.globalStorageUri.fsPath),
          "lattix-local.lattix",
        );
        try {
          const preview = await previewPortfolioImport(source, directory);
          if (preview.alreadyImported) {
            void vscode.window.showInformationMessage(
              "This Lattix catalog was already imported.",
            );
            return;
          }
          if (preview.conflict) {
            void vscode.window.showWarningMessage(preview.conflict);
            return;
          }
          const apply = "Import collection";
          if (
            (await vscode.window.showInformationMessage(
              `Import ${preview.projects} projects, ${preview.groups} groups and ${preview.dependencies} dependency relationships from Lattix?`,
              {
                modal: true,
                detail:
                  "Original metadata, placements, settings and project ledgers are preserved. The legacy catalog remains intact.",
              },
              apply,
            )) !== apply
          )
            return;
          await applyPortfolioImport(preview);
          await vscode.commands.executeCommand("contextory.projects.focus");
        } catch (e) {
          void vscode.window.showErrorMessage((e as Error).message);
        }
      },
    ),
  );
  return {
    directory,
    isVisible: () => portfolio.isSidebarVisible(),
    call: (name: string, args: Record<string, unknown>) =>
      portfolio.agentTool(name, args),
    details: (root: string) => portfolio.detailsForRoot(root),
    project: (id: string) => portfolio.detailsForId(id),
  };
}
