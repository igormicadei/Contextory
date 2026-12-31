import { t } from "./i18n";
import { randomUUID } from "node:crypto";
import { version } from "../../../package.json";
import { readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { pathKey, inside, smallText } from "./host";
import { errorText, record, string } from "./agent-wire";
import type { Packet } from "./agent-wire";

export const contextoryId = "contextory-local.contextory-workspace";
type Connection = { extensionRoot: string; storage: string; node: string };
const DEFAULT_MCP_TIMEOUT_MS = 5_000;
// Documentation reads can be slower than ordinary Contextory calls.
const CONTEXTORY_DOCS_TIMEOUT_MS = 45_000;
type Project = { id: string; name: string; root: string };
type Scope = { projectId: string; workspaceId?: string };
type Tools = {
  scope: Scope;
  project: Project;
  projects: Project[];
  has(name: string): boolean;
  call(name: string, args: Packet): Promise<Packet>;
};

function project(value: unknown): Project | undefined {
  const { id, name, root } = record(value);
  return typeof id === "string" &&
    id &&
    typeof root === "string" &&
    path.isAbsolute(root)
    ? { id, root, name: string(name) || path.basename(root) }
    : undefined;
}

async function canonical(value: string): Promise<string | undefined> {
  try {
    return pathKey(await realpath(value));
  } catch {
    return undefined;
  }
}

async function descriptorFor(
  projects: string,
  root: string,
): Promise<string | undefined> {
  const folders = await readdir(projects, { withFileTypes: true }).catch(
    () => [],
  );
  const matches: { descriptor: string; modified: number }[] = [];
  for (const folder of folders) {
    if (!folder.isDirectory()) continue;
    try {
      const descriptor = await inside(
        projects,
        path.join(folder.name, "generic.json"),
      );
      const data = record(JSON.parse(await smallText(descriptor, 16_000)));
      const url = new URL(string(data.url));
      if (
        data.schema !== 1 ||
        data.role !== "generic" ||
        url.protocol !== "http:" ||
        url.hostname !== "127.0.0.1" ||
        url.pathname !== "/rpc" ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !/^[a-f0-9]{64}$/.test(string(data.token))
      )
        continue;
      if (
        typeof data.root === "string" &&
        path.isAbsolute(data.root) &&
        (await canonical(data.root)) === root
      ) {
        matches.push({
          descriptor,
          modified: (await stat(descriptor)).mtimeMs,
        });
      }
    } catch {
      /* An unattached project, older record, or stale descriptor may remain on disk. */
    }
  }
  return matches.sort((a, b) => b.modified - a.modified)[0]?.descriptor;
}

export class ContextoryBridge {
  constructor(
    private readonly connection: () => Connection | undefined,
    private readonly locale: () => "en" | "pt-BR",
    private readonly direct?: (
      root: string,
      name: string,
      args: Packet,
    ) => Promise<Packet>,
  ) {}

  async documentation(root: string, signal?: AbortSignal, offset = 0) {
    try {
      return await this.withProject(
        root,
        async ({ project, call }) => {
          const result = await call("contextory_docs_get", {
            section: "sections",
            limit: 8,
            offset,
            locale: this.locale(),
            query: "",
          });
          const nextOffset =
            typeof result.nextOffset === "number" &&
            Number.isSafeInteger(result.nextOffset) &&
            result.nextOffset > offset
              ? result.nextOffset
              : undefined;
          return {
            projectId: project.id,
            root: project.root,
            documentation: Array.isArray(result.sections)
              ? result.sections
              : [],
            nextOffset,
          };
        },
        signal,
        CONTEXTORY_DOCS_TIMEOUT_MS,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        /(?:-32001[^\n]*(?:request timed out|request timeout)|request timed out|(?:contextory )?operation exceeded (?:its )?request timeout|exceeded its request timeout)/i.test(
          message,
        )
      ) {
        throw new Error(
          t(
            "Contextory documentation timed out. The service may still be working. Check the Contextory connection before retrying.",
          ),
        );
      }
      throw error;
    }
  }

  async draftEvidence(root: string, signal: AbortSignal) {
    return this.withProject(
      root,
      async ({ project, call, has }) => {
        const optional = (name: string, args: Packet) =>
          has(name)
            ? call(name, args).catch(() => ({}) as Packet)
            : Promise.resolve({} as Packet);
        const [docs, source] = await Promise.all([
          optional("contextory_docs_get", {
            section: "sections",
            limit: 5,
            offset: 0,
            locale: this.locale(),
            query: "",
          }),
          optional("contextory_code_context_get", {
            query:
              "Identify the project purpose, entry points, main components, and supported distribution from saved source.",
            paths: [],
            budgetTokens: 1500,
          }),
        ]);
        const documentation = Array.isArray(docs.sections)
          ? docs.sections.slice(0, 5).map((section) => {
              const entry = record(section);
              return {
                id: string(entry.id).slice(0, 200),
                title: string(entry.title).slice(0, 180),
                text: string(entry.text).slice(0, 800),
                freshness: string(record(entry.freshness).state),
                sources: Array.isArray(entry.sources)
                  ? entry.sources
                      .slice(0, 4)
                      .map((source) =>
                        string(record(source).path).slice(0, 200),
                      )
                  : [],
              };
            })
          : [];
        const symbols = Array.isArray(source.symbols)
          ? source.symbols.slice(0, 8).map((symbol) => {
              const entry = record(symbol);
              return {
                path: string(entry.path).slice(0, 200),
                name: string(entry.name).slice(0, 200),
                excerpt: string(entry.excerpt).slice(0, 400),
              };
            })
          : [];
        return { name: project.name, documentation, symbols };
      },
      signal,
      CONTEXTORY_DOCS_TIMEOUT_MS,
    );
  }

  async projects(root: string): Promise<Project[] | undefined> {
    return this.withProject(root, async (workspace) => workspace.projects);
  }

  async reference(owner: string, target: string, name: string): Promise<void> {
    const targetRoot = await canonical(target);
    if (!targetRoot)
      throw new Error(t("The selected reference folder is unavailable."));
    const result = await this.withProject(
      owner,
      async ({ project, call, has }) => {
        if ((await canonical(project.root)) === targetRoot)
          throw new Error(
            t("Choose a different folder for the Contextory reference."),
          );
        if (has("contextory_codebase_list")) {
          const list = await call("contextory_codebase_list", {});
          const references = Array.isArray(list.references)
            ? list.references
            : Array.isArray(list.codebases)
              ? list.codebases
              : [];
          for (const reference of references) {
            const root = string(record(reference).root);
            if (root && (await canonical(root)) === targetRoot) return true;
          }
        }
        await call("contextory_codebase_change", {
          action: "add",
          root: target,
          name,
          operationId: randomUUID(),
        });
        return true;
      },
    );
    if (!result)
      throw new Error(
        t("Open the consumer folder in Contextory before adding a reference."),
      );
  }

  private async withProject<T>(
    root: string,
    work: (tools: Tools) => Promise<T>,
    signal?: AbortSignal,
    timeoutMs = DEFAULT_MCP_TIMEOUT_MS,
  ): Promise<T | undefined> {
    if (this.direct) {
      signal?.throwIfAborted();
      const workspace = await this.direct(root, "contextory_workspace_get", {});
      const primary = project(workspace.project);
      if (
        !primary ||
        (await canonical(primary.root)) !== (await canonical(root))
      )
        return;
      const scope: Scope = {
        projectId: primary.id,
        ...(typeof workspace.id === "string"
          ? { workspaceId: workspace.id }
          : {}),
      };
      return work({
        scope,
        project: primary,
        projects: Array.isArray(workspace.projects)
          ? workspace.projects
              .map(project)
              .filter((item): item is Project => !!item)
          : [primary],
        has: () => true,
        call: (name, args) => this.direct!(root, name, { ...args, ...scope }),
      });
    }
    const config = this.connection();
    if (!config || signal?.aborted) return;
    const resolved = await canonical(root);
    if (!resolved) return;
    let storage: string;
    let proxy: string;
    try {
      storage = await inside(config.storage, "projects");
      proxy = await inside(config.extensionRoot, "dist/mcp-proxy.mjs");
    } catch {
      return;
    }
    const descriptor = await descriptorFor(storage, resolved);
    if (!descriptor || signal?.aborted) return;

    const transport = new StdioClientTransport({
      command: config.node,
      args: [proxy, descriptor],
      cwd: root,
      stderr: "pipe",
    });
    transport.stderr?.on("data", () => {});
    const client = new Client({ name: "lattix-contextory", version });
    try {
      const request = { timeout: timeoutMs, signal };
      await client.connect(transport, request);
      const advertised = new Set<string>();
      let cursor: string | undefined;
      do {
        const page = await client.listTools(
          cursor ? { cursor } : undefined,
          request,
        );
        for (const tool of page.tools) advertised.add(tool.name);
        cursor = page.nextCursor;
      } while (cursor && advertised.size < 250);
      const invoke = async (name: string, args: Packet): Promise<Packet> => {
        if (!advertised.has(name))
          throw new Error(
            "The connected Contextory version does not offer " + name + ".",
          );
        const reply = (await client.callTool(
          { name, arguments: args },
          undefined,
          request,
        )) as {
          content?: { type: string; text?: string }[];
          structuredContent?: unknown;
          isError?: boolean;
        };
        const body = reply.content?.find((item) => item.type === "text")?.text;
        let data = record(reply.structuredContent);
        if (body && !Object.keys(data).length) {
          try {
            data = record(JSON.parse(body));
          } catch {
            if (reply.isError) throw new Error(errorText(body));
          }
        }
        if (
          reply.isError ||
          (typeof data.code === "string" && typeof data.message === "string")
        ) {
          throw new Error(
            errorText(data.message) || "Contextory rejected " + name + ".",
          );
        }
        return data;
      };
      const workspace = await invoke("contextory_workspace_get", {});
      const primary = project(workspace.project);
      // A descriptor matching this root is insufficient if the live service identifies a different project.
      if (!primary || (await canonical(primary.root)) !== resolved) return;
      const selected = new Map<string, Project>([[resolved, primary]]);
      const attached = Array.isArray(workspace.projects)
        ? workspace.projects
        : [];
      for (const entry of attached) {
        const item = project(entry);
        const key = item && (await canonical(item.root));
        if (item && key && !selected.has(key)) selected.set(key, item);
      }
      const scope: Scope = {
        projectId: primary.id,
        ...(typeof workspace.id === "string"
          ? { workspaceId: workspace.id }
          : {}),
      };
      return await work({
        scope,
        project: primary,
        projects: [...selected.values()],
        has: (name) => advertised.has(name),
        call: (name, args) => invoke(name, { ...args, ...scope }),
      });
    } finally {
      await client.close().catch(() => {});
    }
  }
}
