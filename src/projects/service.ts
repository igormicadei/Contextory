import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { realpath } from "node:fs/promises";
import { Catalog, validatedMetadata } from "./lattix/catalog";
import { projectById } from "./lattix/model";
import { projectMatches } from "./lattix/i18n";
import { ContextoryError } from "../contracts/model";
import { dependencyGraph } from "./dependency-graph";
import type { Ledger } from "../storage/ledger";

/** Portfolio calls use the existing project service; there is no second MCP server. */
export class ProjectPortfolio {
  readonly editors = new Map<string, string>();
  editorInvoke?: (
    clientId: string,
    name: string,
    args: Record<string, unknown>,
  ) => Promise<unknown>;
  private directory: string;
  constructor(
    storage: string,
    private ledger?: Ledger,
  ) {
    this.directory =
      ledger?.meta("portfolio.directory") ?? join(storage, "portfolio");
  }
  configure(clientId: string, directory?: string) {
    if (directory) {
      this.editors.set(clientId, directory);
      this.directory = directory;
      this.ledger?.setMeta("portfolio.directory", directory);
    } else this.editors.delete(clientId);
  }
  async data() {
    return new Catalog(this.directory).read();
  }
  async match(root: string) {
    const canonical = (s: string) =>
      realpath(s).then(
        (p) => (process.platform === "win32" ? p.toLowerCase() : p),
        () => undefined,
      );
    const expected = await canonical(root);
    if (!expected) return;
    for (const project of (await this.data()).projects)
      for (const target of project.targets) {
        if (target.kind !== "folder" || !target.uri.startsWith("file:"))
          continue;
        if ((await canonical(fileURLToPath(target.uri))) === expected)
          return project;
      }
  }
  async call(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (name === "lattix_dependency_graph_get")
      return dependencyGraph(await this.data());
    const editor = [...this.editors.keys()].at(-1);
    if (editor && this.editorInvoke)
      return this.editorInvoke(editor, name, args);
    const data = await this.data();
    switch (name) {
      case "lattix_projects_list": {
        const projects = data.projects.filter(
          (p) =>
            !args.query ||
            projectMatches(p.metadata, String(args.query).toLowerCase()),
        );
        const offset = Number(args.offset ?? 0),
          limit = Number(args.limit ?? 30);
        return {
          projects: projects.slice(offset, offset + limit),
          total: projects.length,
          offset,
          groups: data.groups,
          placements: data.placements,
        };
      }
      case "lattix_project_get": {
        const project = projectById(data, String(args.projectId));
        return {
          project,
          sources: project.metadata.install ?? [],
          artifacts: [],
          capabilities: { editor: false, artifactInspection: false },
        };
      }
      case "lattix_metadata_preview":
        return {
          current: projectById(data, String(args.projectId)).metadata,
          proposed: validatedMetadata(
            data,
            args.metadata,
            String(args.projectId),
          ),
          evidence: args.evidence,
        };
      case "lattix_dependencies_list":
        return data.dependencies.filter(
          (d) => !args.projectId || d.consumerId === args.projectId,
        );
      case "lattix_change_context_get": {
        const record = data.dependencies.find(
          (d) => d.id === args.relationshipId,
        );
        if (!record)
          throw new ContextoryError("NOT_FOUND", "Relationship not found.");
        return record;
      }
      default:
        throw new ContextoryError(
          "EDITOR_UNAVAILABLE",
          "Connect the portfolio editor to preview or confirm this operation. No mutation was applied.",
        );
    }
  }
}
