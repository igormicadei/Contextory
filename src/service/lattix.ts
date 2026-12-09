import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { realpath } from "node:fs/promises";
import { dirname, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { sameProjectPath } from "../storage/project-location";

const path = z.string().max(4096).refine(isAbsolute);
export const lattixLaunch = z.object({
  node: path,
  script: path,
  descriptor: path,
});
const project = z.object({
  id: z.string().uuid(),
  metadata: z.record(z.string(), z.unknown()),
  targets: z.array(z.object({ kind: z.string(), uri: z.string() })),
});
const projects = z.object({
  projects: z.array(project),
  total: z.number().int().nonnegative(),
});
const dependency = z.object({
  id: z.string(),
  consumerId: z.string().optional(),
  root: z.string(),
  providerId: z.string(),
  source: z.object({ manager: z.string(), name: z.string().optional() }),
  status: z.string(),
  declared: z.string().optional(),
  locked: z.string().optional(),
  installed: z.string().optional(),
  available: z.string().optional(),
});

export class LattixLink {
  private readonly editors = new Map<string, z.infer<typeof lattixLaunch>>();
  constructor(private readonly root: string) {}

  configure(
    clientId: string,
    launch: z.infer<typeof lattixLaunch> | undefined,
  ) {
    if (launch) this.editors.set(clientId, launch);
    else this.editors.delete(clientId);
  }

  async get() {
    const launch = [...this.editors.values()].at(-1);
    if (!launch) return { status: "unavailable" };
    const client = new Client({ name: "contextory-lattix", version: "1" });
    const transport = new StdioClientTransport({
      command: launch.node,
      args: [launch.script, launch.descriptor],
      cwd: dirname(launch.script),
      stderr: "ignore",
    });
    const options = { timeout: 5000 };
    const call = async (name: string, arguments_: Record<string, unknown>) => {
      const response = await client.callTool(
        { name, arguments: arguments_ },
        undefined,
        options,
      );
      const content = response.content;
      const text =
        Array.isArray(content) &&
        content.find((item) => item.type === "text")?.text;
      if (
        response.isError ||
        typeof text !== "string" ||
        text.length > 1_000_000
      )
        throw new Error("Unusable Lattix result.");
      return JSON.parse(text) as unknown;
    };
    try {
      await client.connect(transport, options);
      const advertised = (await client.listTools(undefined, options)).tools.map(
        ({ name }) => name,
      );
      if (!advertised.includes("lattix_projects_list"))
        return { status: "unsupported" };
      const root = await realpath(this.root);
      for (let offset = 0; offset < 500; offset += 50) {
        const page = projects.parse(
          await call("lattix_projects_list", { offset, limit: 50 }),
        );
        for (const item of page.projects) {
          const match = (
            await Promise.all(
              item.targets
                .filter(
                  ({ kind, uri }) =>
                    kind === "folder" && uri.startsWith("file:"),
                )
                .map(({ uri }) =>
                  Promise.resolve()
                    .then(() => realpath(fileURLToPath(uri)))
                    .catch(() => undefined),
                ),
            )
          ).some(
            (folder) => folder !== undefined && sameProjectPath(root, folder),
          );
          if (!match) continue;
          const own = { id: item.id, root, metadata: item.metadata };
          if (!advertised.includes("lattix_dependencies_list"))
            return { status: "connected", project: own, partial: true };
          try {
            const dependencies = z
              .array(dependency)
              .parse(
                await call("lattix_dependencies_list", { projectId: item.id }),
              )
              .filter(
                (dep) =>
                  dep.consumerId === item.id &&
                  isAbsolute(dep.root) &&
                  sameProjectPath(dep.root, root),
              );
            return {
              status: "connected",
              project: own,
              dependencies: dependencies.slice(0, 40),
              partial: dependencies.length > 40,
            };
          } catch {
            return { status: "connected", project: own, partial: true };
          }
        }
        if (offset + 50 >= page.total) return { status: "project-not-found" };
      }
      return { status: "project-not-found", partial: true };
    } catch {
      return { status: "unavailable" };
    } finally {
      await transport.close().catch(() => {});
    }
  }
}
