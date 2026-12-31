---
name: contextory-project-metadata
description: Maintain Lattix project metadata and prepare authorized application version and release changes.
---

# Project metadata and release documentation

<!-- contextory-managed-project-metadata -->

Use the single Contextory service, bundled documentation runtime and canonical skills. This consolidates the legacy `lattix-documetation` guidance without replacing independently owned user skill files. No standalone Lattix MCP registration is needed.

Use this skill when updating a project's `.lattix/project.json` or when the user asks to version or release the Lattix application.

## Update project metadata

1. Identify the exact workspace folder that owns the project. In a multi-root workspace, do not assume the first folder is the project being discussed.
2. Read the existing `.lattix/project.json` and preserve its `projectId`, `slug`, translations, custom fields, and values outside the requested change. Do not replace the file with a partial manifest.
3. Keep `schemaVersion` at `1`. Use `schemas/lattix-project.schema.json` from the Contextory repository to validate changes when available. Keep `documentation[].path` relative to the project root and make sure the referenced file exists. Preserve valid locale and URL fields.
4. Treat metadata `version` as an optional display override for the project card. It is separate from the application's release version in `package.json`. Change it only when the user requests a metadata/card version update or when an authorized Lattix release explicitly includes keeping this project manifest current.
5. Before writing, compare with the latest file on disk so edits do not overwrite changes made after inspection. Validate the final JSON and report the exact path and fields changed.

Use Contextory only as optional, source-checked enrichment for the exact canonical project root. Ignore unavailable, stale, partial or unmatched Contextory data and continue from repository files. Contextory approvals do not gate Lattix's metadata preview or save; use Lattix's own preview and editor confirmation.

## Project layout and cleanup

For cross-stack layout audits and cleanup plans, follow the agent workflow guide. Use the portable project-hygiene skill when available, even if the selected repository does not use Contextory. Whenever project cleanup is authorized, inspect and reconcile every linked checkout before cleaning files; include inactive detached task checkouts by default, even when cleanup names generated output. Compare full state with the current authorized checkout, skip commits already reachable, and integrate each unique commit and necessary file change through the normal project workflow. Preserve a checkout if histories are unrelated, changes conflict, or data/evidence cannot be retained safely. When worktree cleanup is authorized, retire every reconciled, inactive detached checkout in scope after retaining required changes, evidence and data; do not keep redundant project copies solely because they are detached. Keep active or unresolved checkouts. Remove only clean, retired worktrees through Git. For generated output, inspect process holders before traversing and before removal. When the user authorizes stopping consumers, stop only PIDs the operating system confirms are using that exact reviewed output; recheck process identity, request graceful exit and require exact-PID confirmation before force-stopping. After confirmation, recheck the same process identity and exact-target holder immediately before terminating the original process object; never act on a reused PID. If Windows cannot verify the holder, do not stop it. Protect editors, project services, ledger owners, shell and system processes. If cleanup is blocked, provide a dry-run-first script restricted to the reviewed paths and leave cleanup pending until a fresh audit verifies the user's run.

## Version and release the Lattix application

- First inspect `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/releases/`, Git tags, the configured release branch, and current Contextory release records. The application version is owned by the package manifests and release workflow, not by `.lattix/project.json`.
- Prepare a version bump, changelog entry, and `docs/releases/<version>.md` only after the user explicitly requests a release. Use the requested version or bump; otherwise follow the repository's SemVer policy. Lattix's default is an official stable release. Do not create a preview unless the user asks for one.
- If the repository has the `release-project` skill, follow it. In a Contextory-managed project, use `contextory_version_get` and the recorded branch workflow; prepare and review with `contextory_release_prepare`, then apply and publish only within the user's authorization using `contextory_release_change`.
- Update all version surfaces together, including the package manifest and lockfile, changelog, release notes, install/download references, and any current-version metadata the user wants maintained. For the Lattix repository's own `.lattix/project.json`, keep `version` and the release-notes documentation entry aligned with the latest official stable release when that metadata is intentionally updated.
- Run the applicable checks and build the exact distributable using the repository's documented commands. For Contextory, `npm run build` compiles distributable runtime resources and `npm run package:vsix` produces the VSIX/checksum; `npm run dev` launches the development extension and `npm run debug` starts it with debugging enabled. Verify the package version and contents before promotion.
- Do not create or push tags, merge release branches, publish a GitHub release, or upload artifacts without explicit user authorization. A source change by itself is not authorization to release.
