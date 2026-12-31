import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GROUP_COLOR_NAMES,
  GROUP_THEME_TOKENS,
  nextGroupColor,
  resolveGroupColor,
} from "../../src/projects/lattix/group-colors";

test("persisted palette names resolve through VS Code semantic theme colors", () => {
  assert.ok(
    GROUP_COLOR_NAMES.length >= 16,
    "new root groups need enough choices to stay visually distinct",
  );
  assert.deepEqual(Object.keys(GROUP_THEME_TOKENS), GROUP_COLOR_NAMES);
  assert.equal(
    new Set(Object.values(GROUP_THEME_TOKENS)).size,
    GROUP_COLOR_NAMES.length,
  );
  assert.ok(
    Object.values(GROUP_THEME_TOKENS).every((token) =>
      /^(charts-|terminal-ansi)/.test(token),
    ),
  );
  assert.ok(
    Object.values(GROUP_THEME_TOKENS).every((token) => !token.startsWith("#")),
  );
});

test("root colors and legacy fallbacks remain stable while subgroups inherit the root family", () => {
  const root = { id: "root-work", color: "rose" };
  const child = { id: "nested-libraries", parent: root.id, color: "teal" };
  const grandchild = { id: "deeper-tools", parent: child.id };
  const groups = [root, child, grandchild];
  assert.equal(resolveGroupColor(root, groups), "rose");
  assert.equal(resolveGroupColor(child, groups), "rose");
  assert.equal(resolveGroupColor(grandchild, groups), "rose");

  const legacy = { id: "legacy-group-3" };
  const color = resolveGroupColor(legacy);
  assert.equal(resolveGroupColor(legacy), color);
  assert.equal(
    color,
    "violet",
    "expanding the palette must not change existing legacy group assignments",
  );
  assert.ok(GROUP_COLOR_NAMES.includes(color));
  const saved = GROUP_COLOR_NAMES.find((value) => value !== color)!;
  assert.equal(
    resolveGroupColor({ id: "renamed-or-moved-group", color: saved }),
    saved,
  );
  assert.equal(resolveGroupColor({ id: legacy.id, color: "unknown" }), color);
});

test("root groups balance across the palette and child groups do not affect balancing", () => {
  const groups: { id: string; color: string; parent?: string }[] = [];
  for (let index = 0; index < GROUP_COLOR_NAMES.length; index++) {
    const id = `group-${index}`;
    const color = nextGroupColor(groups, id);
    assert.ok(!groups.some((group) => !group.parent && group.color === color));
    groups.push({ id, color });
  }
  assert.deepEqual(
    new Set(groups.map((group) => group.color)),
    new Set(GROUP_COLOR_NAMES),
  );
  const withChildren = [
    ...groups,
    { id: "nested-a", color: groups[0].color, parent: groups[0].id },
    { id: "nested-b", color: groups[0].color, parent: groups[0].id },
  ];
  assert.equal(
    nextGroupColor(groups, "ninth-group"),
    nextGroupColor(withChildren, "ninth-group"),
  );
  assert.equal(
    nextGroupColor(groups, "ninth-group"),
    nextGroupColor(groups, "ninth-group"),
  );
  assert.equal(
    nextGroupColor(groups, "new-child", groups[0].id),
    groups[0].color,
  );
});
