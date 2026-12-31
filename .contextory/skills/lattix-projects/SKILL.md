---
name: lattix-projects
description: Use when working with Lattix to register or organize a VS Code project, fill missing .lattix/project.json metadata, or install and upgrade tracked npm, pip, and Git dependencies between projects.
---

# Project portfolio and dependencies

<!-- contextory-managed-projects -->

This compatibility-named skill ships in the single Contextory extension. Use the existing Contextory connection and setup; do not install a second broker, MCP server or skill pipeline. The Projects activity view owns the collection; project pages share Development, Documentation, Dependencies, Storage, Worktrees and Releases. Import an existing collection with **Contextory Projects: Import Legacy Lattix Collection**, reviewing its exact preview first. Existing metadata and project ledgers remain in place. Explicit legacy `lattix.*` settings remain fallback preferences for `contextory.projects.*`.

Portfolio `projectId` values are Lattix UUIDs. The optional `contextoryProjectId` selects the Contextory ledger/service separately; never substitute one for the other. Headless reads work from the shared catalog; editor-only mutations report unavailable capabilities explicitly.

Resolve the selected project and target IDs before making changes. If the Lattix MCP tools are available, start with `lattix_projects_list` and `lattix_project_get`. Use the editor catalog or repository files directly when the tools are unavailable.

## Register a project or fill missing metadata

- Identify the exact folder to describe, especially in a saved workspace or monorepo. Read `.lattix/project.json` if present and preserve its existing identity. An invalid or unsupported file needs review before replacement.
- For metadata gaps, Contextory is optional enrichment: use `contextory_workspace_get` and match its canonical project root to the selected folder before reading `contextory_docs_get` sections with explicit `projectId` and `workspaceId` where needed. Verify relevant claims against current source files. Ignore missing, stale, partial, unsupported or unmatched results and continue from the README, entry points, package and workspace manifests, release configuration, and Git origin. Contextory approvals do not gate Lattix's metadata preview or save; use Lattix's own review and editor confirmation.
- Draft `schemaVersion: 1`, `slug`, `title`, and `description`. Supply the title and description in both `translations.en` and `translations["pt-BR"]` and include the English values at the top level. For a combined draft, return the summary in both languages too.
- Add evidence-backed tags, repository, localized documentation, project links, changelog, version, install methods, and VSIX paths when applicable. Use `localPackages` for local source or built packages. Record the provider or tool, language or framework, relative source path, and confirmed artifact. Use `install` for verified npm or pip registry installs and Git sources.
- Show each uncertain field and cite the source for proposed values. Use `lattix_metadata_preview` to validate changes for a registered project. Use `lattix_operation_plan` with `add`, `edit`, or `saveMetadata` as appropriate. Keep the full source evidence alongside the proposal.

## Install or upgrade a dependency

- Resolve the provider, consumer root, and the exact npm workspace package, Python interpreter, or Git checkout destination. Use `lattix_dependencies_list` and `lattix_change_context_get` to retrieve observed versions, upstream references, and prior install history.
- Plan the dependency operation with the selected version or Git policy. Name the intended manifest, lockfile, environment, or checkout changes. When a Git comparison is available, connect upstream changes to actual consumer imports, call sites, configuration, and tests.
- Use `lattix_operation_apply` for the reviewed operation. It requests confirmation in the active VS Code window. Poll `lattix_operation_get` with the same plan ID and inspect the resulting version or commit before adapting the consumer. If the operation fails or the destination changed, reconcile the current state before creating a new plan.
- Verify the consumer using its existing checks. Record before and after versions or commits, change links, files adapted, checks and observed results, and any compatibility gaps.

## Map providers and consumers

Use `lattix_dependency_graph_get` to inspect both directions across all mapped projects. Arrows mean consumer → provider; project details show Uses and Used by, with a focusable graph, transitive connections and per-edge evidence. Current root npm, Python and Git manifests plus explicitly declared `localPackages` supplement retained install relationships. Ambiguous package identities, unavailable roots and unsupported declarations remain coverage gaps. Declarations are not proof of runtime use; historical install observations retain their provenance. Do not invent consumers or run package managers to discover them.
