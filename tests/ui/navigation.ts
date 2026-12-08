import type { Page } from "@playwright/test";

export async function openTool(page: Page, name: string) {
  const tools = page.locator(".workspace-tools");
  if (!(await tools.getAttribute("open"))) {
    if (
      !(await tools.evaluate((element) => (element as HTMLDetailsElement).open))
    )
      await tools.locator("summary").click();
  }
  const button = tools.getByRole("button", { name, exact: true });
  const route = `/${await button.getAttribute("data-tool")}.html`;
  const existing = page
    .context()
    .pages()
    .find((p) => new URL(p.url()).pathname === route);
  if (existing) {
    await button.click();
    return existing;
  }
  const [tab] = await Promise.all([page.waitForEvent("popup"), button.click()]);
  await tab.waitForURL(`**${route}*`);
  const viewport = page.viewportSize();
  if (viewport) await tab.setViewportSize(viewport);
  return tab;
}
