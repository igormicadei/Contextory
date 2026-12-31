import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdir, realpath, symlink } from "node:fs/promises";
import { join } from "node:path";
import { fixture } from "../helpers";
import { workspaceFolderForRoot } from "../../src/editor/workspace-folders";

test("project routing resolves normalized and Windows-cased roots to the actual workspace entry", async (t) => {
  const { root } = await fixture(t);
  const folder = { uri: { fsPath: root }, name: "Selected" };
  assert.equal(await workspaceFolderForRoot([folder], root), folder);
  assert.equal(
    await workspaceFolderForRoot([folder], join(root, "child", "..") + "/"),
    folder,
  );
  if (process.platform === "win32") {
    assert.equal(
      await workspaceFolderForRoot([folder], root.toUpperCase()),
      folder,
    );
    assert.equal(
      await workspaceFolderForRoot(
        [folder],
        root.toLowerCase().replaceAll("\\", "/"),
      ),
      folder,
    );
  }
});

test("project routing recognizes a canonical alias without accepting a nested checkout or another project", async (t) => {
  const { root, directory } = await fixture(t);
  const alias = join(directory, "workspace-alias");
  await symlink(root, alias, process.platform === "win32" ? "junction" : "dir");
  const opened = { uri: { fsPath: alias }, name: "Opened alias" };
  const otherRoot = join(directory, "another-project");
  const checkout = join(root, ".worktrees", "task");
  await mkdir(otherRoot);
  await mkdir(checkout, { recursive: true });
  const other = { uri: { fsPath: otherRoot }, name: "Other" };
  assert.equal(
    await workspaceFolderForRoot([other, opened], await realpath(root)),
    opened,
  );
  assert.equal(
    await workspaceFolderForRoot([other, opened], checkout),
    undefined,
  );
  assert.equal(
    await workspaceFolderForRoot([other, opened], directory),
    undefined,
  );
  assert.equal(await workspaceFolderForRoot([opened], otherRoot), undefined);
  assert.equal(
    await workspaceFolderForRoot([opened], join(directory, "missing")),
    undefined,
  );
  assert.equal(await workspaceFolderForRoot([opened], "."), undefined);
  assert.equal(await workspaceFolderForRoot(undefined, root), undefined);
  assert.equal(await workspaceFolderForRoot([other, opened], otherRoot), other);
});
