---
name: contextory-storage
description: Measure project disk use and prevent build, validation and release artifacts from accumulating. Use before large builds, when investigating disk growth, or when finishing tests, packaging or authorized GitHub releases.
metadata:
  version: "3"
---

<!-- contextory-managed-storage -->

## Default project layout

Use the project's documented paths for existing tooling. Apply these defaults when introducing a job or setting up a project.

| Purpose | Default location and retention |
| --- | --- |
| Project sources and documentation | Track implementation, build and check configuration, and authored Contextory documentation such as `docs/` and `.documentation/` sources. Track shared Contextory configuration, instructions and portable skills. |
| Reusable tests and fixtures | Track test code in `tests/` and small, deterministic fixtures, mocks and expected results in `tests/fixtures/` or the test framework's established source directory. |
| Per-run artifacts | Use ignored `.artifacts/runs/<run-id>/` inside the owning worktree. Put logs, traces, coverage and screenshots in `results/`, generated or copied fixture data in `fixtures/`, and transient work files in `scratch/`. Add the output path to `.gitignore` before running the job. |
| Retained evidence | Keep the check command, commit, input identifiers and result in the Contextory outcome or a concise approved report. Link pinned evidence in its approved storage. Keep sensitive or production data and private ledgers in their existing access-controlled locations. |
| Build and release outputs | Use the project's ignored build output. Publish qualified versioned distributables and checksums as release assets. Keep the latest verified stable pair in the project's documented local location. |

Give simultaneous runs distinct directories. Reuse lockfile-pinned tooling and immutable fixtures. Record the output scope and evidence before a large or repeated job. Once its processes finish, keep the required evidence and clean its owned disposable output. Review inactive unpinned scratch older than 14 days under the project's retention policy.

## Audit and clean

Inspect the project with `contextory_disk_usage_get` or `node <installation>/dist/contextory.mjs disk-usage --root <workspace>`. Default scans include common generated paths and top-level dot-prefixed directories such as `.artifact/` and `.artifacts/`. The report measures logical bytes, marks partial scans and skips Git metadata, linked directories and nested checkouts. Use explicit narrower paths when a directory such as `.contextory-local/` needs a breakdown. Use an OS inventory for allocated bytes, deduplication or machine-wide totals.

Include dot-prefixed directories in native searches with `rg --files --hidden -g '!.git'` or `rg --hidden -g '!.git'`. For cleanup inventory, inspect ignored candidates with `rg --files --hidden --no-ignore -- <existing-output-path>` or a scoped `Get-ChildItem -Force`. Measure legacy scratch wherever it exists. Determine what each directory stores before cleanup and preserve authored documentation, tracked files, private state and pinned evidence.

Use `npm run storage:audit -- --projects C:/Projetos` or `node <installation>/dist/contextory.mjs disk-audit C:/Projetos` to rank generated output across immediate project folders. Give the JSON report to the agent doing the cleanup. Have it inspect the top candidates, active consumers, Git refs, and retained evidence, then perform the user's authorized cleanup and rerun the same command to report the difference. Use `disk-usage --root <directory> <path>...` for specifically authorized app data or other locations that are outside the default generated paths.

For a thorough collection scan, append `--full` to the npm command or `full` to the packaged CLI command. This traverses all accessible files in the audited locations. It can take several minutes.

Use the project's documented build and test commands. Check the output volume before large jobs. Start monitoring at 80 GiB free for a warning and 50 GiB for a critical result. Compare weekly snapshots and review locations contributing to 10 GiB of sampled growth. In Contextory, `npm run storage:audit` shows current use and `npm run storage:audit -- --record` updates its rolling local baseline.

- Use `git check-ignore -v` and `git ls-files` to verify generated paths and portable source before staging. Keep temporary runtime copies, private test inputs and raw output out of Git.
- Use `git worktree list --porcelain` to identify linked checkouts, including those inside ignored directories. Check local changes, untracked files, local-only refs and required run evidence before using `git worktree remove` on a retired checkout. Use `git worktree prune --dry-run --verbose` to review stale registrations. Preserve authoritative Contextory ledgers, project identities and user data.
- Upload versioned distributables and checksums as assets on the authorized GitHub Release. For a Windows app use its executable; for Contextory use the VSIX pair. Verify the tag commit, downloadable asset names and SHA-256 before retiring local copies. Keep the latest verified stable package locally and retain older releases on GitHub. Keep unique or pinned local evidence until its retention is resolved.
- In Contextory, `npm run package:vsix` produces one rolling qualification pair in `.contextory-local/package/`. Publish that exact pair for an authorized release, close the release checkout's validation and development processes, and run `npm run release:finish` on the release workstation. It verifies the matching stable tag and downloads, keeps the stable pair in `artifacts/`, retires byte-identical obsolete copies and the matching preview, and runs the generated build cleanup. Use `npm run release:verify` for a read-only publication check and `npm run release:retain` to preview retention separately.
- `npm run build` maintains the runtime used by development and headless tools. Run `npm run build:clean` after closing consumers of the development `dist/`. Packaging uses its own staging area and cleans it on exit.
