import { test, expect, type Page } from "@playwright/test";

async function loadWork(page: Page, locale = "en") {
  await page.goto(`/sidebar.html?locale=${locale}`);
  await page.evaluate((locale) => {
    const now = new Date().toISOString();
    const make = (
      id: string,
      kind: string,
      state: string,
      title: string,
      parentId?: string,
    ) => ({
      id,
      kind,
      state,
      title,
      parentId,
      revision: 1,
      createdAt: now,
      updatedAt: now,
      data: {},
    });
    const entities: any[] = [
      make("r1", "request", "active", "Ship the customer portal"),
      make("m1", "milestone", "active", "Plan", "r1"),
      make("done", "spec", "completed", "Build the portal", "m1"),
      make(
        "waived",
        "spec",
        "completed_with_waivers",
        "Review migration",
        "m1",
      ),
      {
        ...make(
          "current",
          "spec",
          "implementing",
          "Connect search and verify exports",
          "m1",
        ),
        data: {
          contract: "v1",
          generation: 1,
          criteria: [
            { id: "a", text: "Search works" },
            { id: "b", text: "Export works" },
          ],
        },
      },
      make("blocked", "spec", "blocked", "Run the acceptance suite", "m1"),
      make("next", "spec", "ready", "Write the guide", "m1"),
      make("cancelled", "spec", "cancelled", "Retired prototype", "m1"),
      {
        ...make(
          "finding",
          "finding",
          "open",
          "Fixture needs repair before validation",
          "blocked",
        ),
        data: { blocking: true },
      },
      make("r2", "request", "active", "Publish the API guide"),
      make("m2", "milestone", "active", "Guide", "r2"),
      make("guide", "spec", "completed", "Guide written", "m2"),
      make("r3", "request", "active", "Plan the dashboard"),
      make(
        "r-completed",
        "request",
        "completed",
        "Previously delivered request",
      ),
      make("r-cancelled", "request", "cancelled", "Withdrawn request"),
    ];
    for (let i = 4; i <= 8; i++)
      entities.push(
        make("r" + i, "request", "active", "Follow-up request " + i),
      );
    (window as any).dailyDashboard = {
      projectId: "demo",
      root: "C:/demo",
      sequence: 1,
      entities,
      events: [],
      connections: [],
      recipes: [],
      semantic: { ready: false },
      intake: [],
      checks: [],
      uiLanguage: locale,
      catalog: { pendingChanges: 1, observed: 0, approved: 0, entries: 1 },
    };
    window.postMessage(
      { type: "restore", dashboard: (window as any).dailyDashboard },
      "*",
    );
  }, locale);
}

test("daily Work separates completed steps, active work, remaining work and request closure", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 420, height: 1100 });
  await loadWork(page);
  const summary = page.getByRole("region", { name: "Work overview" });
  await expect(summary).toBeVisible();
  await expect(summary).toContainText("3 / 6");
  const progress = summary.getByRole("progressbar", {
    name: "Planned steps complete",
  });
  await expect(progress).toHaveAttribute("value", "3");
  await expect(progress).toHaveAttribute("max", "6");
  await expect(page.locator(".daily-counts")).toContainText("3 Done");
  await expect(page.locator(".daily-counts")).toContainText("1 In progress");
  await expect(page.locator(".daily-counts")).toContainText("2 Left");
  await expect(
    page.getByRole("region", { name: "Current specification" }),
  ).toContainText("Connect search and verify exports");
  await expect(page.locator(".daily-verification")).toContainText(
    "0 / 2 criteria verified",
  );
  await expect(page.locator(".daily-request[data-id=r2]")).toContainText(
    "request closure pending",
  );
  await expect(page.locator(".daily-request[data-id=r1]")).toContainText(
    "1 canceled",
  );
  await expect(page.locator(".daily-request[data-id=r1]")).toContainText(
    "1 completed with waivers",
  );
  await expect(
    page.getByRole("region", { name: "Work needing attention" }),
  ).toContainText("Fixture needs repair");
  await expect(page.locator(".daily-request")).toHaveCount(5);
  await page.getByRole("button", { name: "Show all 8 requests" }).click();
  await expect(page.locator(".daily-request")).toHaveCount(8);
  await page.getByRole("button", { name: "Show fewer requests" }).click();
  await expect(page.locator(".daily-request")).toHaveCount(5);
  await summary.scrollIntoViewIfNeeded();
  await testInfo.attach("daily-work", {
    body: await page.screenshot({
      path: testInfo.outputPath("work-overview.png"),
    }),
    contentType: "image/png",
  });
  await page
    .getByRole("button", { name: "Fixture needs repair before validation" })
    .click();
  await expect(
    page.getByLabel("Specification details", { exact: true }),
  ).toHaveValue("issues");
});

test("queue a request and open daily project/layout actions without leaving Work", async ({
  page,
}) => {
  await loadWork(page);
  await page
    .getByRole("button", { name: "+ New request", exact: true })
    .click();
  const input = page.getByLabel("What should change?");
  await input.fill("Add the customer timeline after the current task.");
  await page
    .getByRole("button", { name: "Queue request", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Work overview" }),
  ).toBeVisible();
  await expect(input).toBeHidden();
  await expect(page.locator(".daily-intake")).toBeVisible();
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Keep Projects and Work together",
      exact: true,
    })
    .click();
  const messages = await page.evaluate(
    () => (window as any).contextoryMessages,
  );
  expect(messages).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: "intakeAction",
        action: "queue",
        projectId: "demo",
        prompt: "Add the customer timeline after the current task.",
      }),
      expect.objectContaining({ type: "showProjects", projectId: "demo" }),
      expect.objectContaining({ type: "restoreSidebar", projectId: "demo" }),
    ]),
  );
  await page.getByRole("button", { name: "Review pending knowledge" }).click();
  await expect(
    page.getByRole("heading", { name: "Pending changes", exact: true }),
  ).toBeVisible();
});

for (const [width, height, locale] of [
  [320, 900, "en"],
  [900, 500, "en"],
  [420, 1000, "pt-BR"],
] as const) {
  test(`daily overview fits ${width}x${height} ${locale}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await loadWork(page, locale);
    await expect(
      page.getByRole("region", {
        name: locale === "en" ? "Work overview" : "Visão geral do trabalho",
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    const button = page.locator(".daily-actions button").first();
    await button.focus();
    await button.press("Enter");
    await expect(page.locator("#requestDescription")).toBeVisible();
    if (locale === "pt-BR")
      await expect(page.locator(".daily-counts")).toContainText("Concluído");
  });
}
