import * as vscode from "vscode";
import { t } from "./i18n";

export function backgroundProgress<T>(
  title: string,
  task: () => Promise<T>,
  cancel?: { label: string; run(): void },
): Thenable<T> {
  const close = t("Close");
  let running = true;
  void vscode.window
    .showInformationMessage(
      t("{0} · Started in background", title),
      close,
      ...(cancel ? [cancel.label] : []),
    )
    .then((choice) => {
      if (running && cancel && choice === cancel.label) cancel.run();
    });
  return vscode.window.withProgress(
    { location: vscode.ProgressLocation.Window, title },
    async () => {
      try {
        return await task();
      } finally {
        running = false;
      }
    },
  );
}
