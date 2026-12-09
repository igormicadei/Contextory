import { test, expect } from "@playwright/test";
import { openTool } from "./navigation";

const tools = [
  ["Documentation", "Project documentation", ".documentation-reading"],
  ["Knowledge", "Project knowledge", ".knowledge-layout"],
  ["Versions", "Project versions", ".version-layout"],
  ["History", "History", ".history-view"],
  ["Code map", "Source flow", ".exploration-workspace"],
  ["Architecture", "Architecture", ".exploration-workspace"],
] as const;

test("Tools opens six reusable editor pages with wide layouts and compact fallbacks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1320, height: 900 });
  await page.goto("/sidebar.html");
  await page.getByRole("button", { name: "Requests", exact: true }).click();
  for (const [name, heading, grid] of tools) {
    const tab = await openTool(page, name);
    await expect(
      tab.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    await expect(tab.locator(".main-nav")).toHaveCount(0);
    if (name === "Code map")
      await tab.getByRole("button", { name: "Trace current symbol" }).click();
    if (name === "Documentation")
      await tab.getByLabel("Source path").fill("src/payments.ts");
    const columns = () =>
      tab
        .locator(grid)
        .first()
        .evaluate(
          (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length,
        );
    expect(await columns()).toBe(
      name === "Code map" || name === "Architecture" ? 3 : 2,
    );
    await tab.setViewportSize({ width: 320, height: 720 });
    expect(await columns()).toBe(1);
    expect(
      await tab.locator("main").evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBe(true);
    expect(await openTool(page, name)).toBe(tab);
    if (name === "Documentation")
      await expect(tab.getByLabel("Source path")).toHaveValue(
        "src/payments.ts",
      );
  }
  expect(page.context().pages()).toHaveLength(7);
  await expect(
    page.getByRole("button", { name: "Requests", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("a tool revealed after a project switch reloads its data and drops foreign replies", async ({
  page,
}) => {
  await page.goto("/sidebar.html");
  const tab = await openTool(page, "History");
  const filter = tab.getByRole("combobox", { name: "Request" });
  await filter.selectOption("REQ-demo");
  const getHistory = () =>
    tab.evaluate(() =>
      (window as any).contextoryMessages
        .filter((m: any) => m.name === "contextory_history_get")
        .at(-1),
    );
  const oldCall = await getHistory();
  expect(oldCall.arguments.entityId).toBe("REQ-demo");

  await tab.evaluate(() =>
    window.postMessage(
      {
        type: "restore",
        synchronize: true,
        dashboard: {
          projectId: "project-beta",
          root: "C:/Projects/Beta",
          entities: [],
          connections: [],
          events: [],
          recipes: [],
        },
      },
      location.origin,
    ),
  );
  await expect(tab.locator(".workspace-name")).toHaveText("Beta");
  await expect(filter).toHaveValue("");
  const newCall = await getHistory();
  expect(newCall.projectId).toBe("project-beta");
  expect(newCall.requestId).not.toBe(oldCall.requestId);

  await tab.evaluate(
    (requestId) =>
      window.postMessage(
        {
          type: "toolResult",
          projectId: "demo",
          requestId,
          result: { events: [], nextBefore: null },
        },
        location.origin,
      ),
    newCall.requestId,
  );
  await expect(tab.locator(".history-feed .activity li")).toHaveCount(40);
});

test("Releases opens a local package and offers its containing folder on right-click", async ({
  page,
}) => {
  await page.goto("/sidebar.html");
  const tab = await openTool(page, "Releases");
  const packageFile = "contextory-workspace-0.14.0.vsix";
  const artifact = tab.getByRole("button", { name: packageFile, exact: true });
  await expect(
    tab.getByRole("heading", { name: "Releases", exact: true }),
  ).toBeVisible();
  await expect(
    tab.getByRole("heading", { name: "0.14.0", exact: true }),
  ).toBeVisible();
  await artifact.click();
  await artifact.click({ button: "right" });
  await expect(
    tab.getByRole("menuitem", { name: "Open containing folder" }),
  ).toBeFocused();
  await tab.getByRole("menuitem", { name: "Open containing folder" }).click();
  expect(
    await tab.evaluate(() =>
      (window as any).contextoryMessages.filter((message: any) =>
        ["openReleaseFile", "revealReleaseFile"].includes(message.type),
      ),
    ),
  ).toEqual(
    ["openReleaseFile", "revealReleaseFile"].map((type) => ({
      type,
      path: `artifacts/${packageFile}`,
      projectId: "demo",
    })),
  );
  await expect(tab.getByRole("menu")).toHaveCount(0);
});
