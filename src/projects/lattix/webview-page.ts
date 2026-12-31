import * as vscode from "vscode";
import { locale } from "./i18n";

export function renderWebview(
  webview: vscode.Webview,
  extension: vscode.Uri,
  options: {
    title: string;
    script: string;
    style: string;
    styles?: string[];
    resourceRoots?: vscode.Uri[];
  },
): void {
  webview.options = {
    enableScripts: true,
    localResourceRoots: [
      ...["dist", "media"].map((folder) =>
        vscode.Uri.joinPath(extension, folder),
      ),
      ...(options.resourceRoots ?? []),
    ],
  };
  const file = (...parts: string[]) =>
    webview.asWebviewUri(vscode.Uri.joinPath(extension, ...parts));
  const styles = [...(options.styles ?? []), options.style]
    .map(
      (style) =>
        '<link rel="stylesheet" href="' +
        file("media", "portfolio", style) +
        '">',
    )
    .join("");
  webview.html =
    '<!doctype html><html lang="' +
    locale() +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src ' +
    webview.cspSource +
    "; script-src " +
    webview.cspSource +
    "; img-src " +
    webview.cspSource +
    " https: data:; base-uri " +
    webview.cspSource +
    "; font-src " +
    webview.cspSource +
    "; frame-src " +
    webview.cspSource +
    ';">' +
    styles +
    '<link rel="stylesheet" href="' +
    file("media", "portfolio", "dropdown.css") +
    '"><title>' +
    options.title +
    '</title></head><body><main id="app"></main><script src="' +
    file("dist", options.script) +
    '"></script></body></html>';
}
