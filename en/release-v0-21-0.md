# Release v0.21.0

## Release summary

Contextory 0.21.0 brings the Lattix project collection and daily development workflow into one extension. Browse mapped projects, follow library dependencies, review project storage and keep track of work across requests, milestones and Git worktrees.

## Projects and development together

- Find mapped projects in Projects beside Current work. Project Details editor tabs show the project name. Follow Uses and Used by to explore direct and transitive dependencies between mapped projects.
- Associate requests, milestones, specifications and native chat sessions with verified worktrees. Review finished worktree integration before release and retire completed checkouts through cleanup once their content is preserved.
- Analyze project garbage in Storage, review the classified folder tree, select eligible items and preview the exact cleanup. Agents use the same cleanup routine; unknown, retained and active content stays protected.
- Use one MCP setup, documentation pipeline and portable skill collection. The bundled Lattix metadata agents retain native provider preferences and source-backed bilingual drafts.

## Clearer daily progress

- Work shows completed, active and remaining planned steps, current work and actionable blockers. Expand Milestones for compact progress cards covering current and upcoming work; milestones needing a plan stay visible without an invented percentage.
- Completed milestones remain visible for ten minutes, then hide automatically. Their history stays available, and drafts, disclosure state and keyboard focus are preserved as cards expire.
- Run Contextory: Restore Shared Sidebar to bring Projects and Current work into one sidebar tab. A separated Projects view has a distinct Lattix title and icon.

## Reliability and usability

- Editor windows share saved project updates and background ownership so only one worker updates a project at a time.
- Idle service streams stay alive, interrupted responses report a recoverable connection error, and cleanup recognizes opened Windows folders despite path-casing differences.
- Sort Project Details storage tables by folder, size or share using the mouse or keyboard.
- Release readiness preserves fully canceled, inactive design history when all its Git work is already retained. Required production blockers and verified merge requirements remain enforced.

## Upgrading

Download the VSIX and matching SHA-256 file from this release, verify the checksum and install through Extensions > Install from VSIX. Reload participating VS Code windows so they use the same coordination protocol. Node.js 24+ and VS Code 1.96+ or IBM Bob remain required; the qualified environment is Windows with trusted local folders.

Contextory keeps its extension identity. Import an existing collection with Contextory Projects: Import Legacy Lattix Collection and review the preview; the legacy catalog remains preserved. If the views were moved apart, run Contextory: Restore Shared Sidebar after updating.

Progress counts recorded planned specifications; it does not estimate time or work size. Dependency graphs show mapped projects and observed declarations, rather than proof of runtime use. No breaking changes are introduced.

[Download the v0.21.0 release](https://github.com/igormicadei/Contextory/releases/tag/v0.21.0)

## Sources

- docs/releases/v0.21.0.md

