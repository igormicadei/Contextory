import { test, expect } from "@playwright/test";
import { resolve } from "node:path";

for (const [locale, notice, reload] of [
  [
    "en",
    "Project details changed. Your edits have been kept.",
    "Reload project",
  ],
  [
    "pt-BR",
    "Os detalhes do projeto foram alterados. Suas edições foram preservadas.",
    "Recarregar projeto",
  ],
]) {
  test(`${locale}: another window updates details without replacing unsaved fields`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1100, height: 850 });
    await page.setContent(
      `<html lang="${locale}"><body><main id="app"></main></body></html>`,
    );
    await page.addStyleTag({
      content:
        ":root { --vscode-foreground: #f4f4f4; --vscode-editor-background: #1f1f1f; --vscode-sideBar-background: #181818; --vscode-input-background: #313131; --vscode-input-foreground: #cccccc; --vscode-panel-border: #454545; --vscode-focusBorder: #0078d4; --vscode-font-size: 13px; --vscode-font-family: 'Segoe UI', sans-serif; }",
    });
    await page.addStyleTag({ path: resolve("media/portfolio/intake.css") });
    await page.addStyleTag({ path: resolve("media/portfolio/dropdown.css") });
    await page.evaluate(() => {
      (window as any).captured = [];
      (window as any).acquireVsCodeApi = () => ({
        postMessage: (message: unknown) =>
          (window as any).captured.push(message),
      });
    });
    await page.addScriptTag({ path: resolve("dist/portfolio-intake.js") });
    await page.evaluate(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            type: "project",
            revision: 7,
            editing: true,
            locations: [],
            preview: {
              origin: "manifest",
              alreadyAdded: false,
              canDraft: true,
              target: {
                id: "location",
                key: "fixture",
                kind: "folder",
                label: "C:/fixture",
                uri: "file:///C:/fixture",
              },
              metadata: {
                schemaVersion: 1,
                slug: "sample",
                title: "Sample project",
                description: "Sample",
                translations: {
                  en: { title: "Sample project", description: "Sample" },
                  "pt-BR": { title: "Projeto exemplo", description: "Exemplo" },
                },
              },
            },
          },
        }),
      ),
    );
    const input = page.getByRole("textbox").first();
    await input.fill("Unsaved local title");
    await page.evaluate(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "project-changed", revision: 6 },
        }),
      ),
    );
    await expect(page.getByText(notice, { exact: false })).toHaveCount(0);
    await page.evaluate(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: "project-changed", revision: 7 },
        }),
      ),
    );
    await expect(input).toHaveValue("Unsaved local title");
    await expect(
      page.getByRole("status").filter({ hasText: notice }),
    ).toBeVisible();
    await testInfo.attach("project-update-notice", {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    await page.getByRole("button", { name: reload, exact: true }).click();
    const messages = await page.evaluate(() => (window as any).captured);
    expect(messages.at(-1)).toEqual({ type: "reload-project", revision: 7 });
    await expect(input).toHaveValue("Unsaved local title");
  });
}
