export const GROUP_COLOR_NAMES = [
  "azure",
  "teal",
  "emerald",
  "ochre",
  "violet",
  "rose",
  "coral",
  "cyan",
  "crimson",
  "lime",
  "amber",
  "sapphire",
  "magenta",
  "fuchsia",
  "slate",
  "pearl",
] as const;
export type GroupColor = (typeof GROUP_COLOR_NAMES)[number];

// Persist these semantic families in the shared catalog; the webview resolves each token at runtime
// so its actual color follows the active VS Code theme instead of a bundled light/dark hex palette.
export const GROUP_THEME_TOKENS = {
  azure: "charts-blue",
  teal: "terminal-ansiCyan",
  emerald: "charts-green",
  ochre: "charts-yellow",
  violet: "charts-purple",
  rose: "charts-red",
  coral: "charts-orange",
  cyan: "terminal-ansiBrightCyan",
  crimson: "terminal-ansiBrightRed",
  lime: "terminal-ansiBrightGreen",
  amber: "terminal-ansiBrightYellow",
  sapphire: "terminal-ansiBrightBlue",
  magenta: "terminal-ansiMagenta",
  fuchsia: "terminal-ansiBrightMagenta",
  slate: "terminal-ansiBrightBlack",
  pearl: "terminal-ansiBrightWhite",
} as const satisfies Record<GroupColor, string>;

// Keep ID-based colors stable for groups created before the expanded palette existed.
const LEGACY_GROUP_COLOR_NAMES = GROUP_COLOR_NAMES.slice(0, 8);

type GroupColorEntry = { id: string; color?: string; parent?: string };

function stableHash(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function resolveGroupColor(
  group: GroupColorEntry,
  groups: readonly GroupColorEntry[] = [],
): GroupColor {
  const byId = new Map(groups.map((item) => [item.id, item]));
  const visited = new Set<string>();
  let root = group;
  while (root.parent && !visited.has(root.id)) {
    visited.add(root.id);
    const parent = byId.get(root.parent);
    if (!parent || visited.has(parent.id)) break;
    root = parent;
  }
  if (
    root.color &&
    Object.prototype.hasOwnProperty.call(GROUP_THEME_TOKENS, root.color)
  )
    return root.color as GroupColor;
  return LEGACY_GROUP_COLOR_NAMES[
    stableHash(root.id) % LEGACY_GROUP_COLOR_NAMES.length
  ];
}

export function nextGroupColor(
  groups: readonly GroupColorEntry[],
  id: string,
  parentId?: string,
): GroupColor {
  if (parentId) {
    const parent = groups.find((group) => group.id === parentId);
    if (parent) return resolveGroupColor(parent, groups);
  }

  // Subgroups inherit a root family's token, so only root groups affect palette balancing.
  const roots = groups.filter((group) => !group.parent);
  const counts = GROUP_COLOR_NAMES.map(() => 0);
  for (const group of roots) {
    const index = GROUP_COLOR_NAMES.indexOf(resolveGroupColor(group, roots));
    counts[index]++;
  }

  const start = stableHash(id) % GROUP_COLOR_NAMES.length;
  let selected = start;
  for (let offset = 1; offset < GROUP_COLOR_NAMES.length; offset++) {
    const candidate = (start + offset) % GROUP_COLOR_NAMES.length;
    if (counts[candidate] < counts[selected]) selected = candidate;
  }
  return GROUP_COLOR_NAMES[selected];
}
