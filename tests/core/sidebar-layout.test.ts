import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { restoreSharedSidebar } from "../../src/editor/sidebar-layout";

test("restacking moves only the bundled views and expands both through native commands", async () => {
  const calls: unknown[][] = [];
  const run = () =>
    restoreSharedSidebar(async (...args) => {
      calls.push(args);
    });
  await run();
  assert.deepEqual(calls, [
    [
      "vscode.moveViews",
      {
        viewIds: ["contextory.projects", "contextory.tasks"],
        destinationId: "workbench.view.extension.contextory",
      },
    ],
    ["contextory.projects.focus"],
    ["contextory.tasks.focus"],
  ]);
  await run();
  assert.deepEqual(calls.slice(3), calls.slice(0, 3));
});

test("a native movement error is propagated without pretending both views were revealed", async () => {
  const calls: string[] = [];
  const error = new Error("Move unavailable");
  await assert.rejects(
    restoreSharedSidebar(async (command) => {
      calls.push(command);
      throw error;
    }),
    error,
  );
  assert.deepEqual(calls, ["vscode.moveViews"]);
});

test("a detached Projects view carries a distinct Lattix identity in the same extension", async () => {
  const manifest = JSON.parse(await readFile("package.json", "utf8"));
  assert.equal(manifest.name, "contextory-workspace");
  const views = manifest.contributes.views.contextory;
  assert.deepEqual(
    views.map((view: { id: string }) => view.id),
    ["contextory.projects", "contextory.tasks"],
  );
  assert.equal(views[0].contextualTitle, "Lattix");
  assert.equal(views[0].icon, "media/portfolio/lattix.png");
  await readFile(views[0].icon);
  assert.ok(
    manifest.contributes.menus["view/title"].some(
      (item: { command: string }) =>
        item.command === "contextory.restoreSidebar",
    ),
  );
});
