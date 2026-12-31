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

async function addMilestones(page: Page) {
  await page.evaluate(() => {
    const d = (window as any).dailyDashboard;
    const base = d.entities[0];
    const add = (
      id: string,
      kind: string,
      title: string,
      state: string,
      parentId: string,
    ) =>
      d.entities.push({ ...base, id, kind, title, state, parentId, data: {} });
    add("future", "milestone", "Prepare the next release", "ready", "r1");
    add("future-a", "spec", "Package", "ready", "future");
    add("future-b", "spec", "Publish", "ready", "future");
    add("empty", "milestone", "Plan reports <next>", "ready", "r3");
    add("later", "milestone", "Later request milestone", "ready", "r8");
    add("later-a", "spec", "Later task", "ready", "later");
    add("closed", "milestone", "Closed milestone", "completed", "r1");
    d.entities.find((e: any) => e.id === "closed").data.completedAt = new Date(
      Date.now() - 11 * 60_000,
    ).toISOString();
    add("closed-a", "spec", "Closed task", "completed", "closed");
    add("retired", "milestone", "Retired milestone", "cancelled", "r1");
    add("retired-a", "spec", "Retired task", "ready", "retired");
    add(
      "closed-request",
      "milestone",
      "Closed request milestone",
      "active",
      "r-completed",
    );
    add(
      "cancelled-request",
      "milestone",
      "Cancelled request milestone",
      "active",
      "r-cancelled",
    );
    d.sequence++;
    window.postMessage({ type: "restore", dashboard: d }, "*");
  });
}

test("completed milestones stay visible for ten minutes and expire while the dashboard is idle", async ({
  page,
}) => {
  const start = new Date("2026-12-31T18:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start);
  await loadWork(page);
  await page.evaluate(() => {
    const d = (window as any).dailyDashboard;
    const milestone = d.entities.find((e: any) => e.id === "m1");
    milestone.state = "completed_with_waivers";
    milestone.data.completedAt = new Date().toISOString();
    for (const spec of d.entities.filter(
      (e: any) => e.kind === "spec" && e.parentId === "m1",
    ))
      if (!["cancelled", "completed_with_waivers"].includes(spec.state))
        spec.state = "completed";
    d.entities.find((e: any) => e.id === "finding").state = "resolved";
    window.postMessage(
      { type: "restore", dashboard: { ...d, sequence: ++d.sequence } },
      "*",
    );
  });
  const card = page.locator(".daily-milestones");
  await card.locator("summary").click();
  const completed = card.locator('.daily-milestone[data-id="m1"]');
  await expect(completed).toContainText("Completed with waivers");
  await expect(completed).not.toContainText("closure pending");
  await page
    .getByRole("button", { name: "+ New request", exact: true })
    .click();
  await page
    .getByLabel("What should change?")
    .fill("Keep this draft while completed work leaves the overview");
  await page.clock.fastForward(9 * 60_000);
  await page.evaluate(() => {
    const d = (window as any).dailyDashboard;
    d.entities.find((e: any) => e.id === "m1").updatedAt =
      new Date().toISOString();
    window.postMessage(
      { type: "restore", dashboard: { ...d, sequence: ++d.sequence } },
      "*",
    );
  });
  await expect(completed).toBeVisible();
  await page.clock.fastForward(59_999);
  await expect(completed).toBeVisible();
  await completed.getByRole("button", { name: "Plan", exact: true }).focus();
  await page.clock.fastForward(1);
  await expect(completed).toHaveCount(0);
  await expect(card).toHaveAttribute("open", "");
  await expect(card.locator("summary")).toBeFocused();
  await expect(page.getByLabel("What should change?")).toHaveValue(
    "Keep this draft while completed work leaves the overview",
  );
  expect(
    await page.evaluate(() => (window as any).dailyDashboard.sequence),
  ).toBe(3);
});

test("recent completion remains visible after request closure and then leaves the overview", async ({
  page,
}) => {
  const start = new Date("2026-12-31T18:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start);
  await loadWork(page);
  await page.evaluate(() => {
    const d = (window as any).dailyDashboard;
    for (const r of d.entities.filter(
      (e: any) => e.kind === "request" && e.state !== "cancelled",
    ))
      r.state = "completed";
    const m = d.entities.find((e: any) => e.id === "m1");
    m.state = "completed";
    m.data.completedAt = new Date(Date.now() - 9 * 60_000).toISOString();
    for (const s of d.entities.filter(
      (e: any) =>
        e.kind === "spec" && e.parentId === "m1" && e.state !== "cancelled",
    ))
      s.state = "completed";
    window.postMessage(
      { type: "restore", dashboard: { ...d, sequence: ++d.sequence } },
      "*",
    );
  });
  const card = page.locator(".daily-milestones");
  await card.locator("summary").click();
  await expect(card.locator(".daily-milestone")).toHaveCount(1);
  await expect(card.locator(".daily-phase")).toHaveText("Completed");
  await expect(card.locator(".daily-milestone-request")).toHaveText(
    "Ship the customer portal",
  );
  await page.clock.fastForward(60_000);
  await expect(card).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        (window as any).dailyDashboard.entities.find((e: any) => e.id === "m1")
          .state,
    ),
  ).toBe("completed");
});

test("milestone overview includes upcoming and unplanned work beyond the compact request list", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 420, height: 1100 });
  await loadWork(page);
  await addMilestones(page);
  const card = page.locator(".daily-milestones");
  await expect(card).not.toHaveAttribute("open");
  const summary = card.locator("summary");
  await expect(summary).toHaveText("Milestones (5)");
  await summary.focus();
  await summary.press("Enter");
  await expect(card).toHaveAttribute("open", "");
  await expect(card.locator(".daily-milestone")).toHaveCount(5);
  const first = card.locator('.daily-milestone[data-id="m1"]');
  const progress = first.getByRole("progressbar", {
    name: "Plan",
    exact: true,
  });
  await expect(progress).toHaveAttribute("value", "2");
  await expect(progress).toHaveAttribute("max", "5");
  await expect(first).toContainText("1 active");
  await expect(first).toContainText("2 left");
  await expect(first).toContainText("1 canceled");
  await expect(first).toContainText("1 completed with waivers");
  await expect(card.locator('.daily-milestone[data-id="m2"]')).toContainText(
    "milestone closure pending",
  );
  await expect(
    card.locator('.daily-milestone[data-id="future"] progress'),
  ).toHaveAttribute("max", "2");
  await expect(
    card.locator('.daily-milestone[data-id="later"] progress'),
  ).toHaveAttribute("max", "1");
  const empty = card.locator('.daily-milestone[data-id="empty"]');
  await expect(empty).toContainText("Plan reports <next>");
  await expect(empty).toContainText("No planned steps yet.");
  await expect(empty.locator("progress")).toHaveCount(0);
  await expect(
    page.getByText("Milestones needing a plan: 1", { exact: true }),
  ).toBeVisible();
  await expect(
    card.locator(".daily-milestone").filter({
      hasText:
        /Closed milestone|Retired milestone|Closed request milestone|Cancelled request milestone/,
    }),
  ).toHaveCount(0);
  await expect(page.locator(".daily-request")).toHaveCount(5);
  await page.locator(".daily-summary").scrollIntoViewIfNeeded();
  await testInfo.attach("milestone-overview", {
    body: await page.screenshot({
      path: testInfo.outputPath("milestone-overview.png"),
    }),
    contentType: "image/png",
  });
  await card.locator('.daily-milestone[data-id="future"] button').click();
  await expect(
    page.locator('details[data-milestone="future"]'),
  ).toHaveAttribute("open", "");
});

test("milestone expansion resets for another project and rejects late replies", async ({
  page,
}) => {
  await loadWork(page);
  await addMilestones(page);
  await page.evaluate(() => {
    const d = (window as any).dailyDashboard;
    d.workspace = {
      id: "two-projects",
      projects: [
        { id: "demo", name: "Demo", root: "C:/demo" },
        { id: "other", name: "Other", root: "C:/other" },
      ],
    };
    window.postMessage(
      { type: "restore", dashboard: { ...d, sequence: ++d.sequence } },
      "*",
    );
  });
  const card = page.locator(".daily-milestones");
  await card.locator("summary").click();
  await expect(card).toHaveAttribute("open", "");
  await page.getByLabel("Project", { exact: true }).selectOption("other");
  await page.evaluate(() => {
    const d = (window as any).dailyDashboard;
    const other = { ...d, projectId: "other", root: "C:/other", sequence: 1 };
    window.postMessage(
      { type: "restore", projectId: "other", dashboard: other },
      "*",
    );
  });
  await expect(card).not.toHaveAttribute("open");
  await page.evaluate(() => {
    const d = (window as any).dailyDashboard;
    window.postMessage(
      {
        type: "restore",
        projectId: "demo",
        dashboard: { ...d, sequence: 999 },
      },
      "*",
    );
  });
  await expect(page.getByLabel("Project", { exact: true })).toHaveValue(
    "other",
  );
  await expect(card).not.toHaveAttribute("open");
});

for (const [width, height, locale] of [
  [320, 900, "en"],
  [1000, 550, "en"],
  [420, 1000, "pt-BR"],
] as const) {
  test(`milestone overview preserves expansion and updates progress at ${width}px ${locale}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await loadWork(page, locale);
    await addMilestones(page);
    const card = page.locator(".daily-milestones");
    await card.locator("summary").click();
    if (locale === "pt-BR")
      await expect(card.locator("summary")).toHaveText("Marcos (5)");
    await page.evaluate(() => {
      const d = (window as any).dailyDashboard;
      d.entities.find((e: any) => e.id === "future-a").state = "completed";
      window.postMessage(
        { type: "restore", dashboard: { ...d, sequence: ++d.sequence } },
        "*",
      );
    });
    await expect(card).toHaveAttribute("open", "");
    await expect(
      card.locator('.daily-milestone[data-id="future"] progress'),
    ).toHaveAttribute("value", "1");
    await expect(page.locator(".daily-summary > progress")).toHaveAttribute(
      "value",
      "5",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page
      .locator('[data-action="navigate"][data-screen="requests"]')
      .first()
      .click();
    await page
      .locator('[data-action="navigate"][data-screen="overview"]')
      .first()
      .click();
    await expect(card).toHaveAttribute("open", "");
    await card.locator("summary").click();
    await page
      .getByRole("button", {
        name: locale === "en" ? "+ New request" : "+ Novo pedido",
        exact: true,
      })
      .click();
    await expect(card).not.toHaveAttribute("open");
  });
}
