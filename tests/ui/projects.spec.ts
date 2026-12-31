import { test, expect } from "@playwright/test";

test("storage selects folder units once, preserves retained content and applies a reviewed plan", async ({
  page,
}) => {
  await page.goto("/storage.html");
  await page
    .getByRole("button", { name: "Analyze cleanup", exact: true })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "artifacts/releases", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("checkbox", { name: ".artifacts/runs/nested", exact: true })
    .check();
  await expect(page.getByText("5 B selected", { exact: true })).toBeVisible();
  await page
    .getByRole("checkbox", { name: ".artifacts/runs", exact: true })
    .check();
  await expect(page.getByText("8 B selected", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Review selected", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Review selected cleanup" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Clean selected", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Cleanup results", exact: true }),
  ).toBeVisible();
  const calls = await page.evaluate(() =>
    (window as any).contextoryMessages.filter(
      (m: any) => m.name === "contextory_cleanup_change",
    ),
  );
  expect(calls).toHaveLength(1);
  expect(calls[0].arguments.selected).toEqual(["runs"]);
  expect(calls[0].arguments.expectedRevision).toBe(1);
});

test("mapped library dependencies show reverse consumers, transitive nodes and source evidence", async ({
  page,
}) => {
  await page.goto("/dependencies.html");
  await expect(
    page.getByRole("heading", { name: "Used by", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Mapped project dependency graph" }),
  ).toBeVisible();
  await expect(
    page.locator("svg").getByRole("button", { name: "Shell", exact: true }),
  ).toBeVisible();
  await page.getByText("Relationships and evidence", { exact: true }).click();
  await expect(
    page.getByText("declared · package.json · taskwright: ^1", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Focus project", exact: true })
    .selectOption("app");
  await page.getByRole("button", { name: "Open project", exact: true }).click();
  expect(
    await page.evaluate(() =>
      (window as any).contextoryMessages.some(
        (m: any) =>
          m.type === "portfolioProject" && m.portfolioProjectId === "app",
      ),
    ),
  ).toBe(true);
});

test("worktrees expose exact sessions and end-use action without process stopping", async ({
  page,
}) => {
  await page.goto("/worktrees.html");
  await expect(page.getByText(/exact-chat/)).toBeVisible();
  await page
    .getByRole("button", { name: "End checkout use", exact: true })
    .click();
  expect(
    await page.evaluate(() =>
      (window as any).contextoryMessages.some(
        (m: any) =>
          m.name === "contextory_worktree_change" &&
          m.arguments.action === "end-session" &&
          m.arguments.sessionId === "SES-fixture",
      ),
    ),
  ).toBe(true);
});
