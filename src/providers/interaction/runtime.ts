import { access, realpath, stat } from "node:fs/promises";
import { constants } from "node:fs";
import { delimiter, extname, isAbsolute, join, relative, sep } from "node:path";
import { clients } from "../clients";
import { bobConnection } from "./bob";
import { claudeConnection } from "./claude";
import { codexConnection } from "./codex";
import type { AgentProvider } from "./types";

export const agentConnections = {
  bob: bobConnection,
  claude: claudeConnection,
  codex: codexConnection,
};

async function file(path: string, script: boolean) {
  try {
    const resolved = await realpath(path);
    const info = await stat(resolved);
    if (!info.isFile()) return undefined;
    await access(resolved, script ? constants.R_OK : constants.X_OK);
    return resolved;
  } catch {
    return undefined;
  }
}

function inProject(root: string, path: string) {
  const child = relative(root, path);
  return !isAbsolute(child) && child !== ".." && !child.startsWith(`..${sep}`);
}

export async function findAgentLaunch(options: {
  provider: AgentProvider;
  cwd: string;
  node: string;
  configured?: string;
  bundled?: string;
  searchPath?: string;
  commandName?: string;
}) {
  const {
    provider,
    cwd,
    node,
    configured,
    bundled,
    searchPath = process.env.PATH ?? "",
  } = options;
  const name = clients[provider].label;
  const locate = async (path: string, explicit = false) => {
    const script = provider === "bob" && /^\.[cm]?js$/i.test(extname(path));
    if (process.platform === "win32" && !script && !/\.exe$/i.test(path))
      return;
    const resolved = await file(path, script);
    if (!resolved || (!explicit && inProject(cwd, resolved))) return;
    return {
      executable: script ? node : resolved,
      args: script ? [resolved] : [],
      cwd,
    };
  };
  if (configured) {
    if (isAbsolute(configured)) {
      const result = await locate(configured, true);
      if (result) return result;
    }
    throw new Error(
      `${name}: invalid executable in Contextory's user settings.`,
    );
  }
  if (bundled) {
    const result = await locate(bundled);
    if (result) return result;
  }
  const commandName = options.commandName ?? provider;
  if (!/^[a-zA-Z0-9_-]+(?:\.exe)?$/.test(commandName))
    throw new Error("Invalid native executable name.");
  const cli = `${commandName}${process.platform === "win32" && !commandName.toLowerCase().endsWith(".exe") ? ".exe" : ""}`;
  for (const path of [...new Set(searchPath.split(delimiter))]) {
    if (!isAbsolute(path) || inProject(cwd, path)) continue;
    const result = await locate(join(path, cli));
    if (result) return result;
    if (provider === "bob" && process.platform === "win32") {
      const npm = await locate(join(path, "node_modules/@ibm/bob/dist/bob.js"));
      if (npm) return npm;
    }
  }
  throw new Error(
    `${name}: runtime unavailable. Install ${provider === "bob" ? "Bob Shell" : name} or set its executable in Contextory's user settings.`,
  );
}
