import { openTool } from "./navigation";
import { test, expect, type Page } from "@playwright/test";

test("waived criteria show their reason and stay separate from passing checks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto("/sidebar.html");
  await page.evaluate(() => {
    const time = "2026-11-12T12:00:00Z";
    const record = (
      id: string,
      kind: string,
      title: string,
      parentId: string | undefined,
      state: string,
      data: Record<string, unknown>,
    ) => ({
      id,
      kind,
      title,
      parentId,
      state,
      data,
      revision: 1,
      createdAt: time,
      updatedAt: time,
    });
    window.postMessage(
      {
        type: "restore",
        dashboard: {
          root: "C:/Projects/Checkout",
          projectId: "demo",
          sequence: 8,
          entities: [
            record(
              "REQ-demo",
              "request",
              "Make checkout reliable",
              undefined,
              "active",
              {
                description: "Keep the implementation traceable.",
              },
            ),
            record(
              "MS-demo",
              "milestone",
              "Reliable payment processing",
              "REQ-demo",
              "active",
              {},
            ),
            record(
              "SPEC-demo",
              "spec",
              "Retry temporary payment failures",
              "MS-demo",
              "completed_with_waivers",
              {
                contract: "contract-v1",
                generation: 0,
                criteria: [
                  { id: "AC-1", text: "Run the licensed payment fixture." },
                ],
              },
            ),
            record("WVR-demo", "waiver", "Waive AC-1", "SPEC-demo", "waived", {
              criterionId: "AC-1",
              contract: "contract-v1",
              generation: 0,
              reason:
                "The licensed fixture is not available in this workspace.",
            }),
          ],
          events: [],
          connections: [],
          recipes: [],
          semantic: { ready: false, model: "", detail: "" },
        },
      },
      "*",
    );
  });
  await page.getByRole("button", { name: "Requests", exact: true }).click();
  const milestone = page.locator('details.milestone[data-milestone="MS-demo"]');
  if (
    !(await milestone.evaluate(
      (element) => (element as HTMLDetailsElement).open,
    ))
  )
    await milestone.locator("summary").click();
  await expect(
    page.locator(".request-inspector #detail-SPEC-demo"),
  ).toHaveCount(1);
  const status = page.locator("#detail-SPEC-demo .evidence-count");
  await expect(status).toContainText("0 / 1");
  await expect(status).toContainText("1 waived");
  const criterion = page.locator(
    "#detail-SPEC-demo .criterion-checklist li.waived",
  );
  await expect(criterion).toContainText(
    "Waived: The licensed fixture is not available in this workspace.",
  );
  await expect(criterion).not.toContainText("Evidence pending");
});

async function shellFits(page: Page, height: number) {
  const footerElement = page.locator("footer");
  await expect(footerElement).toBeVisible();
  const footer = await footerElement.boundingBox();
  expect(footer).not.toBeNull();
  if (!footer) return;
  expect(footer.y + footer.height).toBeCloseTo(height, 0);
  expect(footer.height).toBeLessThan(44);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  if ((await page.locator("body").getAttribute("data-surface")) === "sidebar")
    await expect(
      page.getByRole("group", { name: "Native agents" }),
    ).toBeVisible();
}

for (const size of [
  { width: 760, height: 260 },
  { width: 1280, height: 420 },
  { width: 1920, height: 360 },
])
  test(`horizontal panel uses ${size.width}×${size.height} without losing work or footer controls`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto("/sidebar.html");
    await expect(page.locator("body")).toHaveAttribute(
      "data-layout",
      "horizontal",
    );
    const work = (await page.locator(".overview-work").boundingBox())!;
    const focus = (await page.locator(".focus-work").boundingBox())!;
    expect(work.y).toBeCloseTo(focus.y, 0);
    expect(work.x).toBeGreaterThan(focus.x + focus.width);
    expect((await page.locator(".app-header").boundingBox())!.y).toBeCloseTo(
      (await page.locator(".main-nav").boundingBox())!.y,
      0,
    );
    await expect(page.locator(".work-row")).toHaveCount(8);
    await expect(page.locator(".activity li")).toHaveCount(0);
    await expect(page.locator(".app-header .workspace-name")).toHaveText(
      "Checkout",
    );
    await page.screenshot({
      path: test.info().outputPath(`panel-overview-${size.width}.png`),
    });
    const last = page.locator('.work-row[data-id="REQ-demo"]');
    await last.focus();
    const list = (await page.locator(".work-list").boundingBox())!;
    const lastBox = (await last.boundingBox())!;
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(
      list.y + list.height + 1,
    );
    await shellFits(page, size.height);
  });

test("moving between panel and sidebar retains the spec, detail tab, expanded milestone and request draft", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto("/sidebar.html");
  await page.locator('.work-row[data-id="REQ-demo"]').click();
  await expect(
    page.locator(".request-inspector #detail-SPEC-demo"),
  ).toHaveCount(1);
  await expect(page.locator(".request-card .spec-detail")).toHaveCount(0);
  const list = (await page.locator(".request-list").boundingBox())!;
  expect(
    (await page.locator(".request-inspector").boundingBox())!.x,
  ).toBeGreaterThan(list.x + list.width);
  await page
    .getByLabel("Specification details", { exact: true })
    .selectOption("issues");
  await expect(
    page.getByText("Reuse the original key for every attempt."),
  ).toBeAttached();
  await page.screenshot({ path: test.info().outputPath("panel-requests.png") });
  await page.getByRole("button", { name: "+ New request" }).click();
  await page
    .getByLabel("Title", { exact: true })
    .fill("Preserve my request draft");
  await page
    .getByLabel("What should change?")
    .fill("Keep the selected spec when changing dock position.");
  await page.setViewportSize({ width: 360, height: 900 });
  await expect(page.locator("body")).toHaveAttribute("data-layout", "vertical");
  await expect(page.locator("#record-REQ-demo .spec-detail")).toHaveCount(1);
  await expect(
    page.getByLabel("Specification details", { exact: true }),
  ).toHaveValue("issues");
  await expect(page.locator('[data-milestone="MS-demo"]')).toHaveAttribute(
    "open",
    "",
  );
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Preserve my request draft",
  );
  await page.setViewportSize({ width: 1280, height: 420 });
  await expect(page.locator("body")).toHaveAttribute(
    "data-layout",
    "horizontal",
  );
  await expect(
    page.locator(".request-inspector #detail-SPEC-demo"),
  ).toHaveCount(1);
  await expect(page.getByLabel("What should change?")).toHaveValue(
    "Keep the selected spec when changing dock position.",
  );
  await expect(
    page.getByLabel("Specification details", { exact: true }),
  ).toHaveValue("issues");
  await page
    .getByLabel("Filter requests and their history")
    .fill("nothing-matches-this");
  await expect(page.locator(".request-card")).toHaveCount(0);
  await expect(page.locator(".request-inspector .spec-detail")).toHaveCount(0);
  await shellFits(page, 420);
});

test("workspace identity stays visible on every tab, layout and standalone view, including long names", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto("/sidebar.html");
  for (const name of ["Work", "Requests", "History", "Code map"]) {
    const tool = ["History", "Code map"].includes(name)
      ? await openTool(page, name)
      : undefined;
    if (!tool) await page.getByRole("button", { name, exact: true }).click();
    const view = tool ?? page;
    await expect(view.locator(".app-header .workspace-name")).toHaveText(
      "Checkout",
    );
    await expect(view.locator(".app-header .workspace-name")).toBeInViewport();
  }
  await page.evaluate(() => {
    document.body.dataset.workspaceName =
      'A very long workspace name with <source> & "quoted" sections';
  });
  await page.getByRole("button", { name: "Work", exact: true }).click();
  await expect(page.locator(".workspace-name")).toHaveText(
    'A very long workspace name with <source> & "quoted" sections',
  );
  await expect(page.locator(".workspace-name source")).toHaveCount(0);
  await shellFits(page, 420);
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page.locator(".workspace-name")).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  for (const path of ["/flow.html", "/relationships.html"]) {
    await page.goto(path);
    await expect(page.locator(".app-header .workspace-name")).toHaveText(
      "Checkout",
    );
  }
});

test("history and source flow use bounded editor scrolling and retain their position on refresh", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto("/sidebar.html");
  const history = await openTool(page, "History");
  await expect(history.locator(".history-feed .activity li")).toHaveCount(40);
  await history.screenshot({
    path: test.info().outputPath("panel-history.png"),
  });
  await history
    .locator(".history-feed")
    .evaluate((element) => (element.scrollTop = 450));
  await history.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect
    .poll(() =>
      history.locator(".history-feed").evaluate((element) => element.scrollTop),
    )
    .toBe(450);
  await shellFits(history, 420);
  page = await openTool(page, "Code map");
  await page.getByRole("button", { name: "Trace current symbol" }).click();
  await expect(page.locator(".flow-diagram")).toBeVisible();
  await page.locator(".diagram-scroll").scrollIntoViewIfNeeded();
  const diagram = (await page.locator(".diagram-scroll").boundingBox())!;
  expect(diagram.height).toBeGreaterThan(150);
  expect(diagram.y + diagram.height).toBeLessThan(
    (await page.locator("footer").boundingBox())!.y,
  );
  await page.screenshot({ path: test.info().outputPath("panel-flow.png") });
  const zoom = page.getByRole("button", { name: "Zoom in" });
  for (let i = 0; i < 3; i++) await zoom.click();
  await page
    .locator(".diagram-scroll")
    .evaluate((element) => (element.scrollTop = 35));
  const retainedScroll = await page
    .locator(".diagram-scroll")
    .evaluate((element) => element.scrollTop);
  expect(retainedScroll).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Refresh workspace" }).click();
  await expect
    .poll(() =>
      page.locator(".diagram-scroll").evaluate((element) => element.scrollTop),
    )
    .toBe(retainedScroll);
  await shellFits(page, 420);
});

test("short panels keep specification controls reachable and a useful source diagram viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 260 });
  await page.goto("/sidebar.html");
  await page.locator('.work-row[data-id="REQ-demo"]').click();
  await expect(
    page.getByLabel("Specification details", { exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: test.info().outputPath("panel-requests-760.png"),
  });
  page = await openTool(page, "Code map");
  await page.getByRole("button", { name: "Trace current symbol" }).click();
  await expect(page.locator(".flow-diagram")).toBeVisible();
  await page.locator(".diagram-scroll").scrollIntoViewIfNeeded();
  expect(
    (await page.locator(".diagram-scroll").boundingBox())!.height,
  ).toBeGreaterThanOrEqual(120);
  await expect(page.locator(".diagram-scroll")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: test.info().outputPath("panel-flow-760.png") });
  await page.locator(".analysis-limits summary").scrollIntoViewIfNeeded();
  await expect(page.locator(".analysis-limits summary")).toBeInViewport();
  await shellFits(page, 260);
});

test("panel follows the active theme and a tall narrow view keeps the sidebar layout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto("/sidebar.html?theme=light");
  await page.screenshot({ path: test.info().outputPath("panel-light.png") });
  await page.evaluate(() =>
    document.documentElement.style.setProperty(
      "--vscode-panel-background",
      "rgb(20, 30, 40)",
    ),
  );
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(20, 30, 40)",
  );
  await page.evaluate(() =>
    (
      window as unknown as { setContextoryPreviewTheme(name: string): void }
    ).setContextoryPreviewTheme("high-contrast"),
  );
  await expect(page.locator(".connection").first()).toHaveCSS(
    "border-top-color",
    "rgb(111, 195, 223)",
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page.locator("body")).toHaveAttribute("data-layout", "vertical");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(0, 0, 0)",
  );
  await page.screenshot({
    path: test.info().outputPath("panel-sidebar-320.png"),
  });
  expect((await page.locator(".main-nav").boundingBox())!.y).toBeGreaterThan(
    (await page.locator(".app-header").boundingBox())!.y,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
