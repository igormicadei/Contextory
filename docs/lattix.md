<!-- Generated from .documentation/project.json; edit the bilingual corpus. -->

# Lattix integration and UI reference

<a id="optional-project-context"></a>

## Use optional Lattix project context

Contextory can read catalog metadata and up to 40 dependency observations from Lattix through a trusted VS Code extension host. The project setting contextory.lattixEnabled controls the optional connection. Link the exact repository folder in Lattix and ask the agent to use contextory_lattix_get. The integration validates that returned projects and dependencies belong to the active project folder and performs no Lattix mutations.

Unavailable, unsupported or partial Lattix results are reported as such. Requests, source analysis, documentation and releases continue to work without Lattix. Treat metadata as reference information and confirm it against repository sources before changing code or release documentation.

<a id="visual-reference"></a>

## Use the Lattix visual reference

Contextory uses Lattix layout and visual design as a reference for Work, Requests, Approvals and editor tool tabs while retaining its project selector, request intake, review governance and progress behavior. Shared styles use the current VS Code theme tokens for sidebar, panel and editor surfaces.

<a id="release-upkeep"></a>

## Keep Lattix documentation current

During each authorized release, review the repository-owned Lattix documentation against current integration behavior, settings and shared styles. Update it for behavior, configuration or supported-version changes and keep required locale pairs together. If no Lattix page exists, create docs/lattix.md and link it from the documentation index whether or not the Lattix extension, MCP or service is installed. If there are no Lattix changes, confirm the current page remains accurate without adding duplicate content.

## Sources

- src/service/lattix.ts
- src/contracts/tools.ts
- package.json
- media/sidebar.css
