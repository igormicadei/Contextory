import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const preview = new URL(
  "../../docs/plans/contextory-lattix-preview.html",
  import.meta.url,
);

test("both design locales retain working local source and preview links", async () => {
  for (const relative of [
    "docs/plans/CONTEXTORY-LATTIX-UNIFICATION.md",
    "docs/plans/pt-BR/CONTEXTORY-LATTIX-UNIFICATION.md",
  ]) {
    const file = pathToFileURL(resolve(root, relative));
    const text = await readFile(file, "utf8");
    assert.match(text, /REQ-4f6bd218/);
    assert.match(text, /SPEC-b6b295e0/);
    assert.match(text, /not.*production|ainda não foram implementados/i);
    for (const [, target] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(?:https?:|#)/.test(target)) continue;
      await assert.doesNotReject(
        stat(new URL(target.split("#")[0], file)),
        `${relative}: ${target}`,
      );
    }
  }
});

test(
  "project workspace preview supports selection, review, preservation and responsive navigation",
  { timeout: 90000 },
  async (t) => {
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1100 },
    });
    const errors = [];
    const network = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) network.push(request.url());
    });
    await page.goto(preview.href);
    const output = resolve(
      root,
      ".artifacts/runs/contextory-lattix-design/results",
    );
    await mkdir(output, { recursive: true });

    await t.test(
      "parent checkbox counts eligible children once and preserves evidence",
      async () => {
        assert.equal(
          await page.locator("#selection-total").textContent(),
          "0 MiB selected",
        );
        assert.equal(await page.locator("#review").isDisabled(), true);
        await page.locator("#scratch").check();
        assert.equal(
          await page
            .locator("#branch-runs")
            .evaluate((input) => input.indeterminate),
          true,
        );
        await page.locator("#branch-runs").check();
        assert.equal(
          await page.locator("#temporary-results").isChecked(),
          true,
        );
        assert.equal(
          await page.locator("#selection-total").textContent(),
          "304 MiB selected",
        );
        assert.equal(await page.locator("#pinned").isDisabled(), true);
        assert.equal(await page.locator("#pinned").isChecked(), false);
        await page.locator("#bundle").check();
        assert.equal(
          await page.locator("#selection-total").textContent(),
          "496 MiB selected",
        );
        await page.locator("#dependencies").check();
        assert.equal(
          await page.locator("#selection-total").textContent(),
          "1264 MiB selected",
        );
        await page.locator("#suggested").click();
        assert.equal(await page.locator("#dependencies").isChecked(), false);
        assert.equal(
          await page.locator("#selection-total").textContent(),
          "496 MiB selected",
        );
        await page.screenshot({
          path: resolve(output, "storage-desktop.png"),
          fullPage: true,
        });
      },
    );

    await t.test(
      "review lists exact removal units and an updated plan invalidates review",
      async () => {
        await page.locator("#review").click();
        assert.equal(await page.getByRole("dialog").isVisible(), true);
        assert.deepEqual(
          await page.locator("#review-paths li").allTextContents(),
          [
            ".artifacts/runs/demo-043/scratch/ · 256 MiB",
            ".artifacts/runs/demo-043/results/temporary/ · 48 MiB",
            "build/previous-preview/ · 192 MiB",
          ],
        );
        assert.equal(
          await page.locator("#review-total").textContent(),
          "496 MiB across 3 folders",
        );
        await page.evaluate(() => document.getElementById("analyze").click());
        assert.equal(await page.getByRole("dialog").isVisible(), false);
        assert.equal(await page.locator(".candidate.removed").count(), 0);
        assert.equal(await page.locator("#review").isDisabled(), true);
      },
    );

    await t.test(
      "mock cleanup marks only reviewed units and reset restores the example",
      async () => {
        await page.locator("#suggested").click();
        await page.locator("#review").click();
        await page
          .getByRole("button", { name: "Clean selected", exact: true })
          .click();
        assert.equal(await page.locator(".candidate.removed").count(), 3);
        assert.match(
          await page.locator("#storage-status").textContent(),
          /496 MiB.*No files were accessed/,
        );
        assert.equal(await page.locator("#dependencies").isDisabled(), false);
        for (const id of [
          "pinned",
          "active-runtime",
          "finished-worktree",
          "private-state",
        ]) {
          assert.equal(await page.locator("#" + id).isDisabled(), true);
          assert.equal(await page.locator("#" + id).isChecked(), false);
        }
        await page.locator("#analyze").click();
        assert.equal(await page.locator(".candidate.removed").count(), 0);
        assert.equal(await page.locator("#scratch").isDisabled(), false);
        assert.equal(
          await page.locator("#selection-total").textContent(),
          "0 MiB selected",
        );
      },
    );

    await t.test(
      "checkout and project switches clear selection and avoid showing another project's detail",
      async () => {
        await page.locator("#suggested").click();
        await page.locator("#checkout").selectOption("ms-api");
        assert.equal(
          await page.locator("#selection-total").textContent(),
          "0 MiB selected",
        );
        assert.match(
          await page.locator("#project-location").textContent(),
          /ms-api/,
        );
        await page.locator('[data-project="Atlas Desktop"]').click();
        assert.equal(
          await page.locator("#project-title").textContent(),
          "Atlas Desktop",
        );
        assert.equal(await page.locator("#other-project").isVisible(), true);
        assert.equal(
          await page.locator("#overview-example").isVisible(),
          false,
        );
        assert.equal(await page.locator("#tab-storage").isDisabled(), true);
        await page.locator('[data-project="Orion API"]').click();
        assert.equal(await page.locator("#tab-storage").isDisabled(), false);
        assert.equal(await page.locator("#other-project").isVisible(), false);
        assert.equal(await page.locator("#checkout").inputValue(), "main");
        await page.locator("#project-search").fill("Prism");
        assert.equal(
          await page.locator('[data-project="Prism UI"]').isVisible(),
          true,
        );
        assert.equal(
          await page.locator('[data-project="Orion API"]').isVisible(),
          false,
        );
        await page.locator("#project-search").clear();
      },
    );

    await t.test(
      "development and releases show the worktree associations and integration ordering",
      async () => {
        await page
          .getByRole("tab", { name: "Development", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Worktrees", exact: true })
          .click();
        assert.equal(await page.locator("#dev-worktrees tbody tr").count(), 3);
        assert.match(
          await page.locator("#dev-worktrees").textContent(),
          /Team access → Account API → validation/,
        );
        assert.match(
          await page.locator("#dev-worktrees").textContent(),
          /Codex · Claude Code/,
        );
        await page.screenshot({
          path: resolve(output, "worktrees-desktop.png"),
          fullPage: true,
        });
        await page.getByRole("tab", { name: "Releases", exact: true }).click();
        const steps = await page
          .locator("#view-releases .flow-row strong")
          .allTextContents();
        assert.deepEqual(steps, [
          "Review completed work",
          "Integrate through tracked branches",
          "Prepare from the integrated main head",
          "Retire the finished checkout during cleanup",
        ]);
        await page.screenshot({
          path: resolve(output, "releases-desktop.png"),
          fullPage: true,
        });
      },
    );

    await t.test(
      "tabs are keyboard operable and the narrow page has no body overflow",
      async () => {
        await page.locator("#tab-releases").focus();
        await page.keyboard.press("Home");
        assert.equal(
          await page.locator("#tab-overview").getAttribute("aria-selected"),
          "true",
        );
        await page.keyboard.press("End");
        assert.equal(
          await page.locator("#tab-releases").getAttribute("aria-selected"),
          "true",
        );
        await page.keyboard.press("ArrowLeft");
        assert.equal(
          await page.locator("#tab-storage").getAttribute("aria-selected"),
          "true",
        );
        await page.setViewportSize({ width: 390, height: 844 });
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        await page.locator("#suggested").click();
        await page.locator("#review").click();
        assert.equal(await page.getByRole("dialog").isVisible(), true);
        await page.keyboard.press("Escape");
        assert.equal(await page.getByRole("dialog").isVisible(), false);
        await page.screenshot({
          path: resolve(output, "storage-mobile.png"),
          fullPage: true,
        });
        await page.emulateMedia({
          forcedColors: "active",
          reducedMotion: "reduce",
        });
        assert.equal(await page.locator("#review").isEnabled(), true);
      },
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
  },
);
