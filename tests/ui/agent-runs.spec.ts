import { expect, test, type Page } from "@playwright/test";
import { openTool } from "./navigation";

const messages = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { contextoryMessages: Record<string, unknown>[] })
        .contextoryMessages,
  );

test("Requests queues original text for a separate draft and offers native pickup", async ({
  page,
}) => {
  await page.goto("/sidebar.html");
  await page.getByRole("button", { name: "Requests", exact: true }).click();
  await page.getByRole("button", { name: "+ New request" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveCount(0);
  const original = "Add another keyword filter after the current task.";
  const prompt = page.getByLabel("What should change?");
  await prompt.fill(original);
  await page.getByRole("button", { name: "Queue request" }).click();
  expect(await messages(page)).toContainEqual(
    expect.objectContaining({
      type: "intakeAction",
      action: "queue",
      prompt: original,
      projectId: "demo",
      operationId: expect.any(String),
    }),
  );
  await expect(prompt).toBeHidden();

  await expect(
    page.getByText("Drafted request · Ready", { exact: true }),
  ).toBeVisible();
  await page.getByText("Drafted request · Ready", { exact: true }).click();
  await expect(
    page.getByText("Matching requests remain visible."),
  ).toBeVisible();
  await expect(page.getByText(original)).toBeVisible();
  await page.getByRole("button", { name: "Copy pickup prompt" }).click();
  expect(await messages(page)).toContainEqual(
    expect.objectContaining({
      type: "intakeAction",
      action: "copyIntake",
      id: "INT-ready",
      projectId: "demo",
    }),
  );
});

test("Versions sends release review and exact download actions without opening a managed chat", async ({
  page,
}) => {
  await page.goto("/sidebar.html");
  const versions = await openTool(page, "Versions & Releases");
  await expect(
    page
      .locator(".workspace-tools")
      .getByRole("button", { name: "Agents", exact: true }),
  ).toHaveCount(0);
  await versions
    .getByRole("button", { name: "Prepare release with agent" })
    .click();
  await versions.getByRole("button", { name: /v0\.14\.0/ }).click();
  await versions.getByRole("button", { name: "Download from GitHub" }).click();
  expect(await messages(versions)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: "agentRelease", projectId: "demo" }),
      expect.objectContaining({
        type: "releaseDownload",
        projectId: "demo",
        id: "REL-previous",
      }),
    ]),
  );
  expect(page.context().pages()).toHaveLength(2);
});
