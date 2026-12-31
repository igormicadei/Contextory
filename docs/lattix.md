<!-- Generated from .documentation/project.json; edit the bilingual corpus. -->

# Project portfolio and Lattix compatibility

<a id="optional-project-context"></a>

## Use optional Lattix project context

The portfolio is now bundled. The historical optional-enrichment interface below remains a compatibility read for exact-root metadata; it does not describe a required second extension.

Contextory can read catalog metadata and up to 40 dependency observations from Lattix through a trusted VS Code extension host. The project setting contextory.lattixEnabled controls the optional connection. Link the exact repository folder in Lattix and ask the agent to use contextory_lattix_get. The integration validates that returned projects and dependencies belong to the active project folder and performs no Lattix mutations.

Unavailable, unsupported or partial Lattix results are reported as such. Requests, source analysis, documentation and releases continue to work without Lattix. Treat metadata as reference information and confirm it against repository sources before changing code or release documentation.

Contextory documentation and indexed source observations can enrich a Lattix draft only when the canonical project roots match. Verify claims against current project files and ignore missing, stale or partial entries. Lattix continues drafting from repository files when Contextory is unavailable; Contextory approvals do not gate Lattix's own metadata preview or user-confirmed save.

<a id="visual-reference"></a>

## Use the Lattix visual reference

Contextory uses Lattix layout and visual design as a reference for Work, Requests, Approvals and editor tool tabs while retaining its project selector, request intake, review governance and progress behavior. Shared styles use the current VS Code theme tokens for sidebar, panel and editor surfaces.

<a id="release-upkeep"></a>

## Keep Lattix documentation current

During an authorized release, review repository-owned Lattix documentation only when the project has Lattix-specific source, configuration or behavior. Update it for release-relevant changes and keep required locale pairs together. If that project has no canonical Lattix page, add one to its existing documentation corpus or create and link docs/lattix.md. Do not add Lattix documentation to unrelated projects, whether or not the Lattix extension or MCP is installed. When no Lattix behavior or configuration changes, leave the accurate page alone instead of adding duplicate content.

<a id="collection"></a>

## One collection and project workspace

The Contextory activity view combines the project collection with Current work. Open project details for metadata, locations, documentation, dependencies, artifacts and activity; use the shared navigation for Development, Documentation, Dependencies, Storage, Releases and Worktrees. Existing request, specification, approval and release screens retain their workflows.

Contextory keeps its extension identity. There is one service, native-agent runtime, documentation pipeline and setup. The imported Lattix modules retain their source provenance and compatibility names. The standalone Lattix broker, MCP server and skill installer are not included.

Find the mapped-project collection in the Projects view beneath the Contextory activity icon, alongside Current work. If hidden, use View: Open View and select Projects. Existing Lattix entries appear after running Contextory Projects: Import Legacy Lattix Collection and confirming its preview; an empty collection before import does not mean the legacy projects were lost.

Lattix agent support includes native Codex, Claude Code and IBM Bob metadata drafts, VS Code language models, provider priority and model/effort preferences, source-backed bilingual metadata and automatic documentation refresh. Shared native discovery and JSON-lines transport live in Contextory. The canonical contextory-projects skill covers the unified lifecycle, lattix-projects preserves compatible project/dependency guidance, and contextory-project-metadata incorporates the legacy lattix-documetation rules. These adapters and skills use native client conversations; they do not create a separate coding agent.

Projects and Current work share the same Contextory sidebar tab as two native views. Expand both headings to stack them, drag the divider to resize them, and collapse either view when you need more space. If a view was moved or hidden, use View: Open View to show it, then drag its heading into Contextory or use Move View from the heading menu. Reset Location restores an individual view; View: Reset View Locations resets all view placements. Contextory preserves your saved layout and does not move views automatically.

<a id="migration"></a>

## Import an existing Lattix collection

Run Contextory Projects: Import Legacy Lattix Collection. Review the source and counts before applying. The importer fingerprints both catalogs, serializes destination writes, retains the original catalog as provenance and journals successful import. Metadata, custom fields, project IDs, placements, groups, dependency history and layout survive; the legacy catalog and project ledgers are never deleted. A populated destination or changed preview is a conflict requiring reconciliation.

New settings use contextory.projects.*. Explicit lattix.* preferences are fallback values until you choose a canonical setting. Legacy command aliases register only when the standalone extension is absent. Independently owned client files and skills are preserved. Uninstalling or disabling the other extension is a separate user action.

<a id="library-graph"></a>

## See who uses a mapped library

Open Taskwright in project details to see Uses and Used by. The directed graph follows consumer ? provider and includes transitive connections and cycles. Focus a node or select All mapped projects; Open project navigates to its details. The evidence list provides a text alternative to the graph.

lattix_dependency_graph_get combines retained install relationships with current root package.json, pyproject.toml, requirements.txt, requirements-dev.txt and .gitmodules declarations, plus explicit localPackages paths. npm aliases and normalized Python names are matched only to unique mapped providers. It never installs packages or scans arbitrary folders. Unavailable roots, ambiguous names and unsupported declarations remain coverage gaps. Historical installs and declared dependencies do not prove runtime use; unmapped libraries and unlisted monorepo paths are outside coverage.

<a id="tool-scope"></a>

## Use one MCP connection with explicit identities

The legacy lattix_* tools remain available through Contextory. Their projectId is a portfolio UUID; optional contextoryProjectId selects the Contextory service, and workspaceId disambiguates editor contexts. Contextory workflow tools retain their own projectId. Do not exchange these namespaces. Headless catalog and graph reads work without an editor; editor-only operations report their capability gap and use the existing preview/confirmation flow when connected. The canonical contextory-projects skill describes this unified lifecycle; established retrieval/workflow/storage entry points remain compatible with older clients.

## Sources

- src/service/lattix.ts
- src/contracts/tools.ts
- package.json
- media/sidebar.css
- src/projects/service.ts
- src/projects/migration.ts
- src/projects/dependency-graph.ts
- src/projects/lattix/intake-panel.ts
- src/webview/projects.ts
- src/webview/dependency-graph.ts
- src/storage/cleanup.ts
- src/worktrees/manager.ts
- src/service/application.ts
- tests/integration/unification.test.ts
- tests/integration/dependency-graph.test.ts
- tests/ui/projects.spec.ts
