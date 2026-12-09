import { test, expect } from "@playwright/test";
import { openTool } from "./navigation";

const tools = [
  ["Documentation", "Project documentation", ".documentation-reading"],
  ["Knowledge", "Project knowledge", ".knowledge-layout"],
  ["Versions & Releases", "Versions & Releases", ".version-layout"],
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

test("version details show matching release notes and files with Explorer-style actions", async ({
  page,
}) => {
  await page.goto("/sidebar.html");
  const tab = await openTool(page, "Versions & Releases");
  const packageFile = "contextory-workspace-0.14.0.vsix";
  const artifact = tab.getByRole("button", { name: packageFile, exact: true });
  await expect(tab.getByRole("heading", { name: "v0.14.0" })).toBeVisible();
  await expect(
    tab.getByRole("heading", { name: "What’s changed" }),
  ).toBeVisible();
  await expect(
    tab.getByRole("link", { name: "Read the full guide" }),
  ).toHaveAttribute("href", "https://example.com/guide");
  await expect(tab.locator(".release-markdown script")).toHaveCount(0);
  await expect(tab.locator(".release-markdown")).not.toContainText(
    "Generated release notes",
  );
  await expect(tab.locator(".release-markdown")).not.toContainText(
    '<a id="changes">',
  );
  await expect(tab.getByText("Local reference", { exact: true })).toBeVisible();
  await expect(
    tab.getByText("feat: reliable workspace navigation"),
  ).toBeVisible();
  await artifact.click();
  await artifact.click({ button: "right" });
  const actions = [
    "Open to the Side",
    "Open With…",
    "Reveal in File Explorer",
    "Open in Windows Terminal",
    "Copy",
    "Copy Path",
    "Copy Relative Path",
  ];
  await expect(tab.getByRole("menuitem")).toHaveText(actions);
  await expect(tab.getByRole("menuitem").first()).toBeFocused();
  await tab.keyboard.press("End");
  await expect(tab.getByRole("menuitem").last()).toBeFocused();
  await tab.keyboard.press("Escape");
  const menu = tab.getByRole("button", {
    name: `File actions for ${packageFile}`,
  });
  await expect(menu).toBeFocused();
  for (const label of actions) {
    await menu.press("ArrowDown");
    await tab.getByRole("menuitem", { name: label, exact: true }).click();
  }
  expect(
    await tab.evaluate(() =>
      (window as any).contextoryMessages.filter(
        (message: any) => message.type === "releaseFileAction",
      ),
    ),
  ).toEqual(
    [
      "open",
      "side",
      "with",
      "reveal",
      "terminal",
      "copy",
      "path",
      "relative",
    ].map((action) => ({
      type: "releaseFileAction",
      action,
      path: `artifacts/${packageFile}`,
      projectId: "demo",
    })),
  );
  await expect(tab.getByRole("menu")).toHaveCount(0);
  await tab.getByRole("button", { name: /v0\.13\.0/ }).click();
  await expect(tab.getByText("fix: preserve request history")).toBeVisible();
  await expect(tab.getByRole("heading", { name: "Release notes" })).toHaveCount(
    0,
  );
  await expect(
    tab.getByText("No local files for this version in artifacts or dist."),
  ).toBeVisible();
  await expect(artifact).toHaveCount(0);
});

test("Help reads guides and the agent reference independently of the active project", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/sidebar.html");
  const help = await openTool(page, "Help");
  await expect(
    help.getByRole("heading", { name: "Contextory Help" }),
  ).toBeVisible();
  await expect(
    help.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  const guides = help.getByRole("navigation", { name: "Contextory guides" });
  const start = guides.getByRole("button", { name: "Getting started" });
  const recovery = guides.getByRole("button", {
    name: "Setup and troubleshooting",
  });
  await expect(start).toHaveAttribute("aria-expanded", "true");
  await expect(recovery).toHaveAttribute("aria-expanded", "false");
  await expect(
    guides.getByRole("button", { name: "Troubleshooting", exact: true }),
  ).toHaveCount(0);
  await recovery.press("Enter");
  await expect(recovery).toBeFocused();
  await expect(recovery).toHaveAttribute("aria-expanded", "true");
  await expect(start).toHaveAttribute("aria-expanded", "false");
  await start.press("Space");
  await expect(start).toBeFocused();
  await expect(
    guides.getByRole("button", { name: "Overview" }),
  ).toHaveAttribute("aria-current", "page");
  await help
    .getByRole("button", { name: "Open the installation guide" })
    .click();
  await expect(
    help.getByText("Install Contextory from its VSIX package."),
  ).toBeVisible();
  await guides.getByRole("button", { name: "Overview" }).click();
  await help.getByRole("button", { name: "Get help with setup" }).click();
  await expect(recovery).toHaveAttribute("aria-expanded", "true");
  const troubleshooting = guides.getByRole("button", {
    name: "Troubleshooting",
    exact: true,
  });
  await expect(troubleshooting).toHaveAttribute("aria-current", "page");
  await expect(troubleshooting).toBeFocused();
  await help
    .getByRole("button", { name: "Skills, agents and commands" })
    .click();
  for (const item of [
    "contextory-plan",
    "contextory-implement",
    "Codex",
    "contextory_workspace_get",
    "contextory.checkConnections",
    "projects [group-id]",
  ])
    await expect(help.getByText(item, { exact: true })).toBeVisible();
  const search = help.getByRole("searchbox", { name: "Search the reference" });
  await search.fill("contextory-implement");
  await expect(
    help.getByText("contextory-implement", { exact: true }),
  ).toBeVisible();
  await expect(help.getByText("contextory-plan", { exact: true })).toHaveCount(
    0,
  );
  await search.fill("does not match");
  await expect(help.getByRole("status")).toHaveText(
    "No matching skills, agents or commands.",
  );
  await search.clear();
  await help.evaluate(() =>
    window.postMessage({ type: "projectChanging" }, location.origin),
  );
  await expect(
    help.getByRole("heading", { name: "Portable skills" }),
  ).toBeVisible();
  expect(
    await help
      .locator("main")
      .evaluate((main) => main.scrollWidth <= main.clientWidth),
  ).toBe(true);
  expect(await openTool(page, "Help")).toBe(help);
  await help.getByRole("button", { name: "Guides", exact: true }).click();
  await expect(troubleshooting).toHaveAttribute("aria-current", "page");
});
