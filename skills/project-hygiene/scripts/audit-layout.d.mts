export function inspectProjectLayout(
  root: string,
  options?: { full?: boolean },
): Promise<Record<string, unknown>>;

export function runProjectLayoutCli(
  args: string[],
): Promise<Record<string, unknown>>;
