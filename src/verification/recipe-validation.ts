import {
  ContextoryError,
  type CheckCategory,
  type CheckRecipe,
} from "../contracts/model";

const idPattern = /^[A-Za-z0-9_-]{1,100}$/;
const categories = new Set<CheckCategory>([
  "test",
  "documentation",
  "security",
  "integrity",
  "migration",
  "release",
  "storage",
  "other",
]);
const knownFields = new Set([
  "id",
  "name",
  "executable",
  "args",
  "timeoutMs",
  "category",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const issueSummary = (issues: string[]) => {
  const visible = issues.slice(0, 12);
  const rest = issues.length - visible.length;
  return `${visible.join(" ")}${rest ? ` ${rest} more check setting issue(s).` : ""}`;
};

export function checkRecipeIssues(value: unknown): string[] {
  if (!Array.isArray(value))
    return ["contextory.checks must be an array of check recipes."];
  if (value.length > 256)
    return [`Configure at most 256 check recipes (received ${value.length}).`];

  const issues: string[] = [];
  const ids = new Set<string>();
  value.forEach((candidate, index) => {
    const label = `Check recipe ${index + 1}`;
    if (!isRecord(candidate)) {
      issues.push(`${label} must be an object.`);
      return;
    }

    const { id, name, executable, args, timeoutMs, category } = candidate;
    if (typeof id !== "string" || !idPattern.test(id))
      issues.push(
        `${label} needs an id of 1–100 letters, numbers, underscores, or hyphens.`,
      );
    else if (ids.has(id))
      issues.push(`${label} needs a unique id; "${id}" is already used.`);
    else ids.add(id);

    if (typeof name !== "string" || !name.trim())
      issues.push(`${label} needs a non-empty name.`);
    if (typeof executable !== "string" || !executable.trim())
      issues.push(`${label} needs a non-empty executable; choose it manually.`);
    if (!Array.isArray(args))
      issues.push(`${label} args must be an array of strings.`);
    else if (args.length > 100)
      issues.push(`${label} args cannot contain more than 100 items.`);
    else if (args.some((arg) => typeof arg !== "string"))
      issues.push(`${label} args must contain only strings.`);

    if (
      timeoutMs !== undefined &&
      (!Number.isInteger(timeoutMs) ||
        (timeoutMs as number) < 1000 ||
        (timeoutMs as number) > 1800000)
    )
      issues.push(
        `${label} timeoutMs must be an integer from 1000 to 1800000 (1–1800 seconds).`,
      );

    if (
      category !== undefined &&
      (typeof category !== "string" || !categories.has(category as CheckCategory))
    )
      issues.push(
        `${label} category must be one of: ${[...categories].join(", ")}.`,
      );

    const unknownFields = Object.keys(candidate).filter(
      (key) => !knownFields.has(key),
    );
    if (unknownFields.includes("timeout"))
      issues.push(
        `${label} uses timeout; use timeoutMs in milliseconds from 1000 to 1800000.`,
      );
    const unsupportedFields = unknownFields.filter((key) => key !== "timeout");
    if (unsupportedFields.length)
      issues.push(
        `${label} has unsupported field(s): ${unsupportedFields.join(", ")}.`,
      );
  });
  return issues;
}

export function parseCheckRecipes(value: unknown): CheckRecipe[] {
  const issues = checkRecipeIssues(value);
  if (issues.length)
    throw new ContextoryError("INVALID_CHECKS", issueSummary(issues));

  return (value as Record<string, unknown>[]).map((recipe) => ({
    id: recipe.id as string,
    name: recipe.name as string,
    executable: recipe.executable as string,
    args: recipe.args as string[],
    timeoutMs: recipe.timeoutMs as number | undefined,
    category: (recipe.category as CheckCategory | undefined) ?? "other",
  }));
}

export interface CheckRecipeRepairResult {
  value: unknown;
  changes: string[];
  issues: string[];
}

function idBase(value: string) {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return slug || "check";
}

function uniqueId(base: string, used: Set<string>, reserved: Set<string>) {
  const stem = idBase(base);
  let candidate = stem;
  let suffix = 2;
  while (used.has(candidate) || reserved.has(candidate)) {
    const tail = `-${suffix++}`;
    candidate = `${stem.slice(0, 100 - tail.length)}${tail}`;
  }
  used.add(candidate);
  return candidate;
}

function displayName(recipe: Record<string, unknown>, index: number) {
  if (typeof recipe.name === "string" && recipe.name.trim())
    return recipe.name.trim();
  if (typeof recipe.id === "string" && recipe.id.trim())
    return recipe.id.trim();
  if (typeof recipe.executable === "string" && recipe.executable.trim()) {
    const executable = recipe.executable.replace(/\\/g, "/");
    return executable.split("/").at(-1) || executable;
  }
  return `Check ${index + 1}`;
}

/**
 * Repair only settings whose correction is deterministic and retains the
 * configured command. Incomplete or ambiguous values stay intact for review.
 */
export function repairCheckRecipes(value: unknown): CheckRecipeRepairResult {
  const changes: string[] = [];
  let recipes: unknown[];
  if (Array.isArray(value)) recipes = value;
  else if (isRecord(value)) {
    recipes = [value];
    changes.push("Wrapped the single recipe object in an array.");
  } else {
    return {
      value,
      changes,
      issues: ["contextory.checks must be an array; no safe repair was found."],
    };
  }

  if (recipes.length > 256)
    return {
      value,
      changes: [],
      issues: [
        `There are ${recipes.length} recipes; the maximum is 256. No entries were removed.`,
      ],
    };

  const repaired: unknown[] = [];
  const ids = new Set<string>();
  const reservedIds = new Set<string>();
  recipes.forEach((candidate) => {
    if (
      isRecord(candidate) &&
      typeof candidate.id === "string" &&
      idPattern.test(candidate.id)
    )
      reservedIds.add(candidate.id);
  });
  recipes.forEach((candidate, index) => {
    const number = index + 1;
    if (!isRecord(candidate)) {
      repaired.push(candidate);
      return;
    }

    const recipe: Record<string, unknown> = { ...candidate };
    const originalId = recipe.id;
    if (typeof recipe.timeout === "number" && recipe.timeoutMs === undefined) {
      if (
        Number.isInteger(recipe.timeout) &&
        recipe.timeout >= 1 &&
        recipe.timeout <= 1800
      ) {
        recipe.timeoutMs = recipe.timeout * 1000;
        delete recipe.timeout;
        changes.push(
          `Converted recipe ${number} timeout seconds to timeoutMs.`,
        );
      }
    }

    const validOriginalId =
      typeof originalId === "string" && idPattern.test(originalId);
    const duplicate = validOriginalId && ids.has(originalId);
    if (!validOriginalId || duplicate) {
      const base =
        (typeof originalId === "string" && originalId) ||
        (typeof recipe.name === "string" && recipe.name) ||
        (typeof recipe.executable === "string" && recipe.executable) ||
        `check-${number}`;
      recipe.id = uniqueId(base, ids, reservedIds);
      changes.push(
        duplicate
          ? `Assigned recipe ${number} a unique id.`
          : `Generated a valid id for recipe ${number}.`,
      );
    } else {
      ids.add(originalId);
    }

    if (typeof recipe.name !== "string" || !recipe.name.trim()) {
      recipe.name = displayName(candidate, number - 1);
      changes.push(`Generated a name for recipe ${number}.`);
    }

    if (recipe.args === undefined) {
      recipe.args = [];
      changes.push(`Added an empty args list to recipe ${number}.`);
    }

    repaired.push(recipe);
  });

  return {
    value: repaired,
    changes: [...new Set(changes)],
    issues: checkRecipeIssues(repaired),
  };
}
