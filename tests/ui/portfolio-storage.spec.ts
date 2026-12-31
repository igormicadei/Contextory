import { test, expect, type Page, type Locator } from "@playwright/test";
import { resolve } from "node:path";

async function details(page: Page, revision = 7, key = "fixture") {
  await page.evaluate(
    ({ revision, key }) =>
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            type: "project",
            revision,
            editing: true,
            locations: [],
            preview: {
              origin: "manifest",
              alreadyAdded: false,
              target: {
                id: key,
                key,
                kind: "folder",
                label: "C:/fixture",
                uri: "file:///C:/fixture",
              },
              metadata: {
                schemaVersion: 1,
                slug: "sample",
                title: "Sample project",
                description: "Sample",
              },
            },
          },
        }),
      ),
    { revision, key },
  );
}

async function sizes(page: Page, revision = 7, changed = false) {
  await page.evaluate(
    ({ revision, changed }) => {
      const mib = 1024 ** 2,
        gib = 1024 ** 3;
      const entries = [
        { path: "cache10", bytes: 19 * gib, category: "cache" },
        {
          path: "cache2",
          bytes: changed ? 25 * gib : 800 * mib,
          category: "cache",
        },
        { path: "cache1", bytes: 2 * gib, category: "cache" },
        { path: "cache3", bytes: 800 * mib, category: "cache" },
      ];
      const summary = {
        totalBytes: 64 * gib,
        fileCount: 20,
        directoryCount: 12,
        scannedEntries: 24,
        categories: {
          cache: entries.reduce((sum, entry) => sum + entry.bytes, 0),
          other:
            64 * gib - entries.reduce((sum, entry) => sum + entry.bytes, 0),
        },
        firstLevel: entries,
        firstLevelOmitted: 2,
        nested: [
          { path: "zeta/nested", bytes: 2 * gib, category: "cache" },
          { path: "alpha/nested", bytes: mib, category: "cache" },
        ],
        nestedOmitted: 0,
        unreadableCount: 0,
        unreadablePaths: [],
        unreadableOmitted: 0,
        skippedSymlinkCount: 0,
        entryLimitReached: false,
        depthLimitReached: false,
        partial: false,
      };
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            type: "project-size",
            revision,
            status: "ready",
            roots: [
              { label: "C:/fixture", summary },
              { label: "C:/linked", summary },
            ],
          },
        }),
      );
    },
    { revision, changed },
  );
}

const order = (table: Locator) =>
  table.locator("tbody tr td:first-child").allTextContents();

for (const [locale, folder, size, share, storage] of [
  ["en", "Folder", "Size", "Share", "Folder storage"],
  ["pt-BR", "Pasta", "Tamanho", "Proporção", "Armazenamento da pasta"],
]) {
  test(`${locale}: Project Details storage headers sort raw values, retain choices and keep roots separate`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1100, height: 1000 });
    await page.setContent(
      `<html lang="${locale}"><body><main id="app"></main></body></html>`,
    );
    await page.addStyleTag({
      content:
        ":root { --vscode-foreground:#eee; --vscode-editor-background:#1f1f1f; --vscode-sideBar-background:#181818; --vscode-input-background:#313131; --vscode-input-foreground:#ccc; --vscode-panel-border:#454545; --vscode-focusBorder:#0078d4; --vscode-font-family:'Segoe UI',sans-serif; --vscode-font-size:13px; }",
    });
    await page.addStyleTag({ path: resolve("media/portfolio/intake.css") });
    await page.evaluate(() => {
      (window as any).captured = [];
      (window as any).acquireVsCodeApi = () => ({
        postMessage: (message: unknown) =>
          (window as any).captured.push(message),
      });
    });
    await page.addScriptTag({ path: resolve("dist/portfolio-intake.js") });
    await details(page);
    const title = page.locator(
      `input[name="${locale === "en" ? "title" : "titlePt"}"]`,
    );
    await title.fill("Unsaved title");
    await page.getByRole("tab", { name: storage, exact: true }).click();
    await sizes(page);
    const table = page.locator(".folder-storage-table").first();
    const nested = page.locator(".folder-storage-table").nth(1);
    const peer = page.locator(".folder-storage-table").nth(2);
    await expect(table.locator("tbody tr")).toHaveCount(4);
    await table.getByRole("button", { name: folder, exact: true }).click();
    expect(await order(table)).toEqual([
      "cache1",
      "cache2",
      "cache3",
      "cache10",
    ]);
    await table.getByRole("button", { name: folder, exact: true }).click();
    expect(await order(table)).toEqual([
      "cache10",
      "cache3",
      "cache2",
      "cache1",
    ]);
    await table.getByRole("button", { name: size, exact: true }).click();
    expect(await order(table)).toEqual([
      "cache2",
      "cache3",
      "cache1",
      "cache10",
    ]);
    await expect(
      table.getByRole("columnheader", { name: size, exact: true }),
    ).toHaveAttribute("aria-sort", "ascending");
    await table.getByRole("button", { name: size, exact: true }).press("Enter");
    expect(await order(table)).toEqual([
      "cache10",
      "cache1",
      "cache2",
      "cache3",
    ]);
    await expect(
      table.getByRole("button", { name: size, exact: true }),
    ).toBeFocused();
    await table.getByRole("button", { name: share, exact: true }).click();
    expect(await order(table)).toEqual([
      "cache2",
      "cache3",
      "cache1",
      "cache10",
    ]);
    await table
      .getByRole("button", { name: share, exact: true })
      .press("Space");
    expect(await order(table)).toEqual([
      "cache10",
      "cache1",
      "cache2",
      "cache3",
    ]);
    expect(await order(nested)).toEqual(["zeta/nested", "alpha/nested"]);
    expect(await order(peer)).toEqual([
      "cache10",
      "cache2",
      "cache1",
      "cache3",
    ]);
    await page.evaluate(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            type: "project-size",
            revision: 7,
            status: "loading",
            roots: [],
          },
        }),
      ),
    );
    await sizes(page, 7, true);
    expect(await order(table)).toEqual([
      "cache2",
      "cache10",
      "cache1",
      "cache3",
    ]);
    await expect(
      table.getByRole("columnheader", { name: share, exact: true }),
    ).toHaveAttribute("aria-sort", "descending");
    await expect(title).toHaveValue("Unsaved title");
    await testInfo.attach("sorted-storage", {
      body: await page.screenshot({
        path: testInfo.outputPath("sorted-storage.png"),
      }),
      contentType: "image/png",
    });
    await details(page, 8, "another-project");
    await page.getByRole("tab", { name: storage, exact: true }).click();
    await sizes(page, 8);
    expect(await order(table)).toEqual([
      "cache10",
      "cache2",
      "cache1",
      "cache3",
    ]);
    await details(page, 9);
    await page.getByRole("tab", { name: storage, exact: true }).click();
    await sizes(page, 9);
    expect(await order(table)).toEqual([
      "cache10",
      "cache1",
      "cache2",
      "cache3",
    ]);
    await page
      .locator(".folder-storage-header")
      .getByRole("button", {
        name: locale === "en" ? "Analyze cleanup" : "Analisar limpeza",
        exact: true,
      })
      .click();
    expect(
      (await page.evaluate(() => (window as any).captured)).at(-1),
    ).toEqual({ type: "open-workspace", revision: 9, section: "storage" });
  });
}
