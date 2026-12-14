---
name: project-hygiene
description: Audit project documentation, tests, build output, artifacts, deployment files and Git worktrees, then plan safe cleanup for Python, Rust, web and other repositories, including projects that do not use Contextory.
metadata:
  version: "9"
---

<!-- contextory-managed-project-hygiene -->

# Audit and organize a project

Use this skill when reviewing a repository's folder conventions, generated output, cleanup candidates or worktrees. Start from the requested project root and read its `AGENTS.md`, `README`, build manifests, ignore rules, CI and deployment configuration.

## Audit first

If this skill is installed, run its read-only inventory script:

```powershell
node <project-hygiene-skill>/scripts/project-layout.mjs --root <project-root>
```

Add `--full` when file counts and logical sizes are needed for larger output directories. If a Contextory CLI is available, the equivalent command is:

```powershell
node <contextory-install>/dist/contextory.mjs project-layout --root <project-root> [--full]
```

The target project does not need Contextory installed. If neither command is available, inspect the same information with the target project's normal tools and read-only Git commands.

Report the language/toolchain markers, command documentation and manifests, recognized package scripts and task names, documentation and test locations, tool-native build paths, retained package paths, deployment configuration, ignore rules and registered worktrees. The audit recognizes npm scripts, Make, just, Task, Cargo aliases and common Python task sections; inspect the reported files for commands it cannot parse. For each worktree it reports the head, tracked/untracked/ignored status, commits reachable only from that checkout, and its ancestry relation to the checkout being audited. Size totals stop at nested Git checkouts, which are listed separately as worktrees; they do not include another checkout's files. Separate observed paths from recommendations. Names like `dist/`, `artifacts/`, `.artifacts/` or `target/` do not prove that their contents are disposable. Check tracked files, ignored rules, active consumers, worktree status, references and retained evidence before recommending cleanup.

## Defaults for new work

Use the project's existing conventions first. For a new workflow without established paths, prefer:

- Authored documentation in `docs/` or the project's established documentation source.
- Reusable tests and small deterministic fixtures beside the test suite, commonly `tests/` and `tests/fixtures/`.
- Disposable per-run output in ignored `.artifacts/runs/<run-id>/{results,fixtures,scratch}/`.
- Tool-required build output in its native `dist/`, `build/`, `target/`, `out/` or framework directory.
- The latest verified local package in ignored `artifacts/releases/<version>/`, outside disposable build output.
- Deployment configuration and infrastructure definitions tracked with source; provider state and credentials remain with the provider.
- New linked worktrees under ignored `.worktrees/<purpose>/`, attached to a meaningful branch.

Do not create duplicate output aliases, scratchpads at the repository root, or scratchpads inside documentation folders. Do not move existing project paths solely to match these defaults. Treat a migration as a separate, authorized change with verified tooling and rollback details.

## Worktrees and untracked files

Reuse the current checkout by default. Reuse an existing named worktree when it already provides the needed isolation. Create one only when a concrete isolation need exists; avoid detached worktrees for convenience. Keep a single named worktree for an ongoing task.

Whenever any project cleanup is authorized, reconcile every linked checkout before cleaning files, and include inactive detached task worktrees by default even when the request names generated output. Inspect `git worktree list --porcelain`, each exact HEAD/ref, commits, full tracked/untracked/ignored status, active consumers, evidence and local-only data. For each detached checkout, prove which commits are already reachable; do not merge those twice. Treat every unique commit and necessary uncommitted file change as in scope by default, and integrate it into the current authorized checkout through the project's normal Git process: Contextory's tracked request/readiness/merge workflow when available, or the repository's documented branch and merge workflow otherwise. Account for every changed or untracked path, including ignored paths: record whether it is already present, integrated, retained in the current checkout or approved evidence/data store, or is generated output covered by the user's exact cleanup authorization. Do not assume a differing file is obsolete because the current version looks newer; compare its contents and purpose, and preserve or integrate relevant information. If history is unrelated, integration conflicts, ownership is ambiguous, or any path is unknown or not safely retained, keep that checkout and report the blocker. After reconciliation, retire every reconciled inactive detached checkout once its required content, evidence and data are retained and it is no longer active; do not leave a redundant copy solely because it is detached. Retire other inactive attached checkouts when their branch/ref and local data are preserved and no consumer remains. Keep active checkouts and live service/deployment worktrees; keep independent deployment branches separate from the source branch. Remove each retired checkout only when its status is clean; run `git worktree remove <path>` and verify the registration and folder are gone. Never delete its folder directly or bypass workflow gates.

Review stale registrations with `git worktree prune --dry-run --verbose` before pruning. Do not delete linked worktree folders directly with filesystem commands.

Unrelated untracked files do not need to be moved or deleted just to create or switch a branch. Preserve them. Let Git refuse a branch switch when an untracked path would be overwritten, then report that exact conflict and keep the file intact. Do not relocate a user's cleanup script, evidence or working files to satisfy a broad cleanliness check.

## Cleanup handoff

Clean only paths the user authorized and the project configuration identifies as generated. Inspect the exact target and its owner first. Prefer the project's normal clean command. Check process holders before traversing and before removing the target. When the user explicitly authorizes stopping consumers, stop a process only if the operating system confirms its exact PID is using that target; recheck its executable, command line and start time immediately before stopping, report its identity, and request a graceful exit. Require exact-PID confirmation before any forced stop, then repeat the identity and exact-target holder checks immediately before terminating the original process object; never act on a reused PID. If Windows cannot verify the holder, do not stop a process. Then repeat the process and path checks. Protect the active editor, a shared-ledger owner, the project application/service, shell and system processes. If process identity or target ownership is incomplete, leave it running and ask the user to close it. `Access denied` while listing a path is not proof of a process lock; never stop a process without a verified holder. Do not change ACLs, elevate or switch tools.

If a native executor or ordinary permissions still block an already-authorized cleanup, leave files in place and write a reviewable script outside every target path. Limit the script to exact resolved paths, default to a dry run, require `-Apply` or `--apply` for deletion, and refuse tracked files, active worktrees, private state, pinned evidence and user data. Inspect process holders before traversing the path so a locked directory can still identify a consumer. When the user explicitly authorizes stopping processes, the script may offer a separate stop option for PIDs the operating system confirms are using the exact target, with identity rechecks, exact-PID confirmation and a fresh post-stop probe. After confirmation, repeat the identity and exact-target holder checks immediately before terminating the original process object; never act on a reused PID. If Windows cannot verify the holder, do not stop a process. Protect the editor, project service/application, shared-ledger owner, shell and system processes; incomplete identification blocks the script. Access denied without a verified holder remains a permissions blocker; do not try another executor or weaken checks. Give the user the script path and exact command; confirm cleanup only after the command succeeds and a fresh audit verifies the result.

Keep a concise report of the paths inspected, commands used, retained evidence, output volume, exclusions and remaining uncertainties. The layout audit is read-only and does not authorize cleanup or deployment.
