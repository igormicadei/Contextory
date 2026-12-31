# Bundled portfolio provenance

The project portfolio was imported from the Lattix repository at commit
`9a1f20430a259ba7f9d497f7651bc0cb057e3fc8`, from the authorized local source
`C:/Projetos/Lattix`. Its TypeScript modules reside in `src/projects/lattix`,
assets in `media/portfolio`, and metadata schema in
`schemas/lattix-project.schema.json`. Original license notices remain applicable;
the distribution's third-party license inventory covers its runtime dependencies.

The standalone broker, MCP entry point and workspace-skill installer were not
imported. Contextory owns the shared service, native runtime, canonical skills,
workflow ledger, documentation and extension packaging. Compatibility tools keep
their `lattix_*` names and portfolio UUIDs; `contextoryProjectId` selects the
Contextory service separately.

Imported catalog, metadata, package, native-agent, refresh, Git, activity and color
regressions live in `tests/integration/portfolio-*.test.ts`. Standalone Lattix
release-script and repository-metadata assertions do not describe this extension;
Contextory's own release/package/documentation checks cover those surfaces.
The native runtime lookup test follows the shared runtime's explicit error
contract when no executable can be found.
