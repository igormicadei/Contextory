---
name: contextory-storage
description: Measure project disk use and prevent build, validation and release artifacts from accumulating. Use before large builds, when investigating disk growth, or when finishing tests, packaging or authorized GitHub releases.
metadata:
  version: "2"
---

<!-- contextory-managed-storage -->

Inspect the intended project with `contextory_disk_usage_get`. For an older connection use `node <installation>/dist/contextory.mjs disk-usage --root <workspace>`. The report measures logical file bytes for selected workspace locations, marks partial scans and skips linked directories and nested Git checkouts. Use a narrower path when a large location is partial. For allocated bytes, deduplication and machine-wide totals use an OS disk inventory.

Use `npm run storage:audit -- --projects C:/Projetos` or `node <installation>/dist/contextory.mjs disk-audit C:/Projetos` to rank generated output across immediate project folders. Give the JSON report to the agent doing the cleanup. Have it inspect the top candidates, active consumers, Git refs, and retained evidence, then perform the user's authorized cleanup and rerun the same command to report the difference. Use `disk-usage --root <directory> <path>...` for specifically authorized app data or other locations that are outside the default generated paths.

For a thorough collection scan, append `--full` to the npm command or `full` to the packaged CLI command. This traverses all accessible files in the selected generated locations. It can take several minutes.

Use the project's documented build and test commands. Check the output volume before large jobs. Start monitoring at 80 GiB free for a warning and 50 GiB for a critical result. Compare weekly snapshots and review locations contributing to 10 GiB of sampled growth. In Contextory, `npm run storage:audit` shows current use and `npm run storage:audit -- --record` updates its rolling local baseline.

- Before creating a repeated job, record its expected output locations, size budget and required evidence. Put generated-only build and test output, downloaded runtimes and unpacked installers under the project's ignored scratch paths. Update `.gitignore` when adding such a path. Use `git check-ignore -v` and `git ls-files` to verify candidates before staging.
- Give each validation run fresh owned scratch. Reuse a lockfile-pinned environment and shared immutable fixtures. When a job needs real cases, SQLite/WAL or credentials, use an approved source or backup and retain access-controlled evidence without recording private contents in Git. Preserve a concise report, input identifiers and pinned evidence. Remove copied runtimes and disposable fixtures when the job exits. Review unpinned, inactive scratch older than 14 days and keep only what the project's retention policy requires.
- Use `git worktree list --porcelain` to identify linked checkouts, including those inside ignored directories. Check local changes, untracked files, local-only refs and required run evidence before using `git worktree remove` on a retired checkout. Use `git worktree prune --dry-run --verbose` to review stale registrations. Preserve authoritative Contextory ledgers, project identities and user data.
- Upload versioned distributables and checksums as assets on the authorized GitHub Release. For a Windows app use its executable; for Contextory use the VSIX pair. Verify the tag commit, downloadable asset names and SHA-256 before retiring local copies. Keep the latest verified stable package locally and retain older releases on GitHub. Keep unique or pinned local evidence until its retention is resolved.
- In Contextory, `npm run package:vsix` produces one rolling qualification pair in `.contextory-local/package/`. Publish that exact pair for an authorized release, close the release checkout's validation and development processes, and run `npm run release:finish` on the release workstation. It verifies the matching stable tag and downloads, keeps the stable pair in `artifacts/`, retires byte-identical obsolete copies and the matching preview, and runs the generated build cleanup. Use `npm run release:verify` for a read-only publication check and `npm run release:retain` to preview retention separately.
- `npm run build` maintains the runtime used by development and headless tools. Run `npm run build:clean` after closing consumers of the development `dist/`. Packaging uses its own staging area and cleans it on exit.
