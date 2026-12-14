<!-- Generated from .documentation/project.json; edit the bilingual corpus. -->

# Lattix integration and UI reference

<a id="optional-project-context"></a>

## Use optional Lattix project context

Contextory can read catalog metadata and up to 40 dependency observations from Lattix through a trusted VS Code extension host. The project setting contextory.lattixEnabled controls the optional connection. Link the exact repository folder in Lattix and ask the agent to use contextory_lattix_get. The integration validates that returned projects and dependencies belong to the active project folder and performs no Lattix mutations.

Unavailable, unsupported or partial Lattix results are reported as such. Requests, source analysis, documentation and releases continue to work without Lattix. Treat metadata as reference information and confirm it against repository sources before changing code or release documentation.

Contextory documentation and indexed source observations can enrich a Lattix draft only when the canonical project roots match. Verify claims against current project files and ignore missing, stale or partial entries. Lattix continues drafting from repository files when Contextory is unavailable; Contextory approvals do not gate Lattix's own metadata preview or user-confirmed save.

<a id="visual-reference"></a>

## Use the Lattix visual reference

Contextory uses Lattix layout and visual design as a reference for Work, Requests, Approvals and editor tool tabs while retaining its project selector, request intake, review governance and progress behavior. Shared styles use the current VS Code theme tokens for sidebar, panel and editor surfaces.

<a id="release-upkeep"></a>

## Keep Lattix documentation current

During an authorized release, review repository-owned Lattix documentation only when the project has Lattix-specific source, configuration or behavior. Update it for release-relevant changes and keep required locale pairs together. If that project has no canonical Lattix page, add one to its existing documentation corpus or create and link docs/lattix.md. Do not add Lattix documentation to unrelated projects, whether or not the Lattix extension or MCP is installed. When no Lattix behavior or configuration changes, leave the accurate page alone instead of adding duplicate content.

## Sources

- src/service/lattix.ts
- src/contracts/tools.ts
- package.json
- media/sidebar.css
