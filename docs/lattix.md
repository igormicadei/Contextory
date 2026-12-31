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

Projects and Current work share one Contextory sidebar tab. Run Contextory: Restore Shared Sidebar from the Command Palette or either view title, or Keep Projects and Work together in Work, to restore saved split/hidden placements. The command moves only these two native views and expands both. Drag the divider to resize them. When Projects is moved to its own activity entry, its contextual title and icon identify it as Lattix while it remains part of the Contextory extension. Other view locations and the running service are preserved.

A Project Details editor tab starts with the mapped project name, followed by Project Details. Reopening the same project reveals its existing panel. Saved project-name changes update the native tab title while the form preserves unsaved edits and its reload warning.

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

<a id="shared-window-workers"></a>

## Share updates across VS Code windows

VS Code windows on the same extension host using the same Contextory collection share automatic project updates. One worker owns each canonical project for the complete metadata/documentation or dependency check, including its save. Other windows skip that job while it is owned; unrelated projects can progress independently. The existing per-project service continues to share tracked work, checks and ledger events with its attached windows.

Ownership renews while a job runs. A live or unverifiable owner is preserved even when a heartbeat is old, so a slow worker is not duplicated. Cancellation releases ownership after the running job unwinds; an exited owner can be replaced, with abandoned locks expiring after 30 seconds. Automatic source scans share a 30-second interval. Completed input fingerprints stay coalesced; failed or interrupted documentation attempts can retry after the existing five-minute cooldown. Drafts still verify their source snapshot and current metadata before saving.

Every window observes saved collection changes, including atomic replacement and the first legacy import. Collections and mapped dependency graphs refresh automatically; periodic details checks also pick up direct project-manifest edits. An open editable Project Details form keeps its input and offers Reload project when its saved data changes. Reloading asks for confirmation before replacing unsaved fields; ordinary saves retain optimistic conflict checks. Closing one window does not disconnect the others from their shared project service.

Install the updated extension and reload every participating VS Code window so they all use this coordination protocol. Existing collection data and old refresh receipts remain readable. Different profiles need the same collection storage, and remote windows must connect to the same extension host; this is local coordination, not cloud replication. Workspace selection, native conversations and unsaved forms remain scoped to their own window.

1. Open Contextory in two VS Code windows that share the same collection, and keep automatic documentation or dependency checks enabled in an eligible trusted window.
2. Change a mapped project source or save its metadata. One eligible worker handles the update; observe the saved result appear in the other window.
3. If Project Details is open, keep your unsaved input or choose Reload project and confirm replacement when ready to load the new saved values.

![Project Details with an unsaved local title and a persistent notice offering Reload project.](../.documentation/assets/project-window-sync.png)

The actual Project Details webview retains an unsaved title while showing a shared-data change notice; records are test examples.

<a id="folder-storage"></a>

## Sort project storage and open cleanup

In Projects, open Project Details and choose Folder storage. Click Folder, Size or Share in either table to sort ascending; click the same header again to reverse the order. Tab to a header and press Enter or Space to use the keyboard. The arrow and screen-reader sort state identify the selected order.

Folder names use natural ordering, such as cache2 before cache10. Sizes and shares use the original byte values, so MiB and GiB sort correctly; equal values keep their previous scan order. Each linked folder and table keeps its own choice when results refresh or you return to the project while this details view remains open. Sorting applies to the displayed rows; the omitted-folder count still describes the scan limits.

Choose Analyze cleanup to open the project’s reviewed storage routine. Contextory recognizes the workspace folder despite Windows drive-letter casing or a canonical folder alias. Distinct projects and worktrees stay separate. An unknown folder is never redirected to another project. Sorting does not select files or run cleanup.

![Project Details storage tables with Share sorted descending](../.documentation/assets/project-storage-sort.png)

Rendered sample data: the first table keeps descending numeric share order after refresh; the nested and linked-folder tables keep independent orders.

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
- src/editor/workspace-folders.ts
- src/extension.ts
- src/projects/lattix/intake-view.ts
- tests/integration/workspace-folders.test.ts
- tests/ui/portfolio-storage.spec.ts
