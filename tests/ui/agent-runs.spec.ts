import { expect, test } from "@playwright/test";
import { openTool } from "./navigation";

test("starts a scoped agent conversation and answers an exact permission request", async ({
  page,
}) => {
  await page.goto("/sidebar.html");
  const tab = await openTool(page, "Agents");
  await tab.getByLabel("Agent", { exact: true }).selectOption("bob");
  await tab.getByLabel("Prompt", { exact: true }).fill("Read the repository.");
  await tab.getByRole("button", { name: "Send prompt" }).click();
  const messages = () =>
    tab.evaluate(
      () =>
        (window as unknown as { contextoryMessages: Record<string, unknown>[] })
          .contextoryMessages,
    );
  expect(await messages()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: "agentAction",
        action: "send",
        projectId: "demo",
        provider: "bob",
        prompt: "Read the repository.",
      }),
    ]),
  );
  await tab.evaluate(() => {
    const agent = {
      id: "run-bob",
      provider: "bob",
      status: "running",
      messages: [
        { id: "u", role: "user", text: "Read the repository." },
        { id: "a", role: "agent", text: "<script>from agent</script>" },
      ],
      permissions: [{ id: "p", title: "Read file", detail: "src/payments.ts" }],
    };
    window.postMessage({ type: "agentState", projectId: "demo", agent }, "*");
    window.postMessage(
      {
        type: "agentState",
        projectId: "foreign",
        agent: {
          ...agent,
          messages: [
            { id: "other", role: "agent", text: "Other project's reply" },
          ],
        },
      },
      "*",
    );
  });
  await expect(tab.getByText("<script>from agent</script>")).toBeVisible();
  await expect(tab.getByText("Other project's reply")).toHaveCount(0);
  await tab.getByRole("button", { name: "Deny", exact: true }).click();
  expect(await messages()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: "agentAction",
        action: "permission",
        runId: "run-bob",
        permissionId: "p",
        allowed: false,
        projectId: "demo",
      }),
    ]),
  );
  await tab.getByRole("button", { name: "Stop conversation" }).click();
  expect(await messages()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ action: "stop", runId: "run-bob" }),
    ]),
  );
  await tab.setViewportSize({ width: 320, height: 720 });
  expect(
    await tab.locator("main").evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).toBe(true);
});

test("release preparation opens an editable draft without starting a provider", async ({
  page,
}) => {
  await page.goto("/sidebar.html");
  const versions = await openTool(page, "Versions & Releases");
  const popup = versions.context().waitForEvent("page");
  await versions
    .getByRole("button", { name: "Prepare release with agent" })
    .click();
  const agents = await popup;
  await expect(agents.getByLabel("Prompt", { exact: true })).toHaveValue(
    /unreleased changes in Checkout/,
  );
  expect(
    await agents.evaluate(() =>
      (
        window as unknown as { contextoryMessages: { type: string }[] }
      ).contextoryMessages.some((message) => message.type === "agentAction"),
    ),
  ).toBe(false);
  await expect(
    agents.getByRole("button", { name: "Send prompt" }),
  ).toBeEnabled();
});

test("queues a separate request while the current conversation is busy", async ({
  page,
}) => {
  await page.goto("/sidebar.html");
  const tab = await openTool(page, "Agents");
  await tab.evaluate(() =>
    window.postMessage(
      {
        type: "agentState",
        projectId: "demo",
        agent: {
          id: "running",
          provider: "codex",
          status: "running",
          permissions: [],
          messages: [
            { id: "work", role: "agent", text: "Working on the first job." },
          ],
        },
      },
      location.origin,
    ),
  );
  const composer = tab.getByLabel("Prompt", { exact: true });
  const queue = tab.getByLabel("Request for later");
  const transcript = tab.getByRole("region", { name: "Agent conversation" });
  await expect(composer).toBeDisabled();
  await queue.fill("Add a keyword filter after this job.");
  await tab.getByRole("button", { name: "Queue request" }).click();
  await expect(queue).toBeDisabled();
  const actions = await tab.evaluate(() =>
    (
      window as unknown as { contextoryMessages: { type: string }[] }
    ).contextoryMessages.filter((message) => message.type === "agentAction"),
  );
  expect(actions).toEqual([
    expect.objectContaining({
      action: "queue",
      projectId: "demo",
      prompt: "Add a keyword filter after this job.",
    }),
  ]);
  await tab.evaluate(() =>
    window.postMessage(
      {
        type: "agentIntakeAccepted",
        projectId: "demo",
      },
      location.origin,
    ),
  );
  await expect(queue).toBeEnabled();
  await expect(queue).toHaveValue("");
  await expect(composer).toBeDisabled();
  await expect(transcript).toContainText("Working on the first job.");
  await expect(transcript).not.toContainText("Add a keyword filter");
});
