import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkRecipeIssues,
  parseCheckRecipes,
  repairCheckRecipes,
} from "../../src/verification/recipe-validation";

const validRecipe = {
  id: "unit",
  name: "Unit tests",
  executable: "node",
  args: ["--test"],
};

test("check recipe validation reports each invalid entry and field", () => {
  const issues = checkRecipeIssues([
    validRecipe,
    {
      ...validRecipe,
      id: "unit",
      name: "",
      args: "--test",
      timeoutMs: 1800001,
    },
  ]);

  assert.ok(
    issues.some((issue) => issue.includes("Check recipe 2 needs a unique id")),
  );
  assert.ok(
    issues.some((issue) =>
      issue.includes("Check recipe 2 needs a non-empty name"),
    ),
  );
  assert.ok(
    issues.some((issue) =>
      issue.includes("Check recipe 2 args must be an array"),
    ),
  );
  assert.ok(issues.some((issue) => issue.includes("Check recipe 2 timeoutMs")));
  assert.throws(() => parseCheckRecipes([{ ...validRecipe, timeout: 60 }]), {
    code: "INVALID_CHECKS",
    message: /Check recipe 1 uses timeout; use timeoutMs/,
  });
});

test("safe repair corrects metadata and shape without changing commands", () => {
  const source = [
    {
      id: "unit",
      name: "Unit tests",
      executable: "node.exe",
      args: ["--test", "test file.js"],
    },
    {
      id: "unit",
      name: "",
      executable: "python.exe",
      timeout: 45,
    },
    {
      id: "unit-2",
      name: "Later check",
      executable: "node.exe",
      args: ["--version"],
    },
    {
      executable: "npm.cmd",
    },
  ];

  const result = repairCheckRecipes(source);
  assert.deepEqual(result.value, [
    source[0],
    {
      id: "unit-3",
      name: "unit",
      executable: "python.exe",
      timeoutMs: 45000,
      args: [],
    },
    source[2],
    {
      id: "npm-cmd",
      name: "npm.cmd",
      executable: "npm.cmd",
      args: [],
    },
  ]);
  assert.deepEqual(result.issues, []);
  assert.ok(result.changes.length >= 5);
  assert.equal(
    (result.value as Array<{ args?: string[] }>)[0].args?.[1],
    "test file.js",
    "argument text containing spaces remains one unchanged argument",
  );
});

test("safe repair wraps a single recipe object and leaves ambiguous commands for review", () => {
  const source = {
    id: "manual",
    name: "Manual command",
    executable: "",
    args: "--flag value",
  };

  const result = repairCheckRecipes(source);
  assert.deepEqual(result.value, [source]);
  assert.ok(result.changes.some((change) => change.includes("Wrapped")));
  assert.ok(
    result.issues.some((issue) =>
      issue.includes("non-empty executable; choose it manually"),
    ),
  );
  assert.ok(
    result.issues.some((issue) =>
      issue.includes("args must be an array of strings"),
    ),
  );
  assert.equal(
    source.args,
    "--flag value",
    "ambiguous argument text is not split or discarded",
  );
});

test("safe repair never drops entries to satisfy the recipe limit", () => {
  const source = Array.from({ length: 257 }, (_, index) => ({
    ...validRecipe,
    id: `check-${index}`,
  }));
  const result = repairCheckRecipes(source);

  assert.equal(result.value, source);
  assert.deepEqual(result.changes, []);
  assert.match(result.issues[0], /maximum is 256/);
});
