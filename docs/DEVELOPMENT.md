<a id="maintain-agent-instructions"></a>
<a id="set-up"></a>
<a id="qualify-native-reconnection-and-setup-reload"></a>
<a id="build-and-inspect"></a>
<a id="debug-and-test-editor-hosts"></a>
<a id="package-contents-and-storage"></a>
<a id="build-and-publish-the-documentation"></a>
<a id="release-process"></a>

<!-- Generated from .documentation/project.json; edit the bilingual corpus. -->

# Build, document and contribute

<a id="development-setup"></a>

## Set up development

Build and run project checks

```powershell
npm ci
npx playwright install chromium
npm run check
```

Use Node.js 24+, npm and Python 3.10+ for analysis tests. npm run check runs portable-skill drift checks, TypeScript, production build, backend tests and UI tests. Optional real-model tests need the separately prepared embedding runtime. Host qualification remains separate.

Open the repository in VS Code. From the repository root, run npm run prepare:debug to build the source and prepare the isolated VS Code runtime. Start the Contextory Companion configuration from Run and Debug to launch the extension from source. To attach the debugger, set noDebug to false in that launch configuration, set a breakpoint and press F5. Build the distributable with npm run package:vsix and open it using Extensions > Install from VSIX.

<a id="source-layout"></a>

## Find the owning subsystem

| Path | Responsibility |
| --- | --- |
| src/codebase | Source projection, extractors, freshness and queries |
| src/service, src/contracts, src/core, src/storage | Service/tool contracts, tracked work and authoritative ledger |
| src/knowledge, src/analysis, src/editor | Governed memory, flow analysis and editor integration |
| src/releases | Git observation, release plans, adapters and recoverable tags |
| src/providers/clients.ts, src/agents/instructions.ts | Client capabilities and shared portable guidance |
| src/webview, media, tests | User interfaces, assets and backend/UI/host validation |

Edit canonical portable skills in skills/, then run npm run skills:sync. Do not edit generated provider skill-content or client copies independently. Preserve unrelated source and client configuration.

<a id="maintain-documentation"></a>

## Maintain the default documentation site

Documentation workflow

```powershell
npm run docs:map
npm run docs:validate
npm run docs:build
npm run docs:integrations
npm run docs:preview
```

Edit .documentation/project.json: page/section IDs are shared by en and pt-BR. Use source-backed plain-text blocks, translated examples/captions/alt text and actual application screenshots. The vendored software-documentation runtime renders its unchanged Carbon shell, local search, responsive navigation, Markdown, llms.txt and corpus/API exports. Python 3.11+ is required for documentation tooling.

The published root opens the default English overview directly, without a language chooser. Language switching remains available in each page header.

After reviewing changed source, set audit.reviewedSourceFingerprint to the current docs:map value. Builds refuse stale reviews; the build never approves source changes automatically. Use docs:migrate to inspect source drift. It previews supported versioned migration and refuses unknown schemas.

Generated output follows siteOutput in the authored project configuration; this checkout uses .artifacts/runs/documentation/site/. The managed manifest detects stale inputs and protects unrelated output files. Existing URLs are kept by .documentation/redirects.json; old fragments remain usable on compatibility pages. Original English guides, plans, skills and release records are preserved under .documentation/legacy and published as archive downloads. Current guides under docs/ are managed English exports of the same corpus.

The existing documentation workflow builds relevant main-branch changes and updates gh-pages. A local build does not publish it. Review current hashes and the orphan branch history before any authorized deployment, then verify the live artifact. README links describe the intended site URL until deployment is verified.

<a id="package-and-qualify"></a>

## Package and qualify changes

Build the local distributable

```powershell
npm run package:vsix
```

Packaging stages its runtime separately and leaves one versioned qualification VSIX and checksum under .contextory-local/package/. Use Extensions > Install from VSIX to test that package. Development uses the runtime under dist/. Close the development host and headless tools before running npm run build:clean. If the active VS Code window or shared ledger must remain open, use an isolated release checkout with no active consumers and run cleanup there with normal user-level write access. Resolve any pending Contextory review gate before mutating generated output; it is separate from the host filesystem prompt. If the OS denies access, preserve the output and report the exact path; do not change ACLs or stop a process unless the user authorized an exact, positively identified dedicated preview/build consumer. Never stop VS Code, the Contextory service/shared-ledger owner, the project application or an unknown process. Host smoke runs keep a JSON report and remove their temporary profiles on exit.

[Review qualification evidence](VALIDATION.md)

For request merges, required production milestones must be verified, merged and free of blocking findings. A nonempty canceled milestone is an archival exception only when every child remains canceled with no active lease or job, its branch is not checked out, local/remote refs agree and are already reachable from the request, and every recorded spec or failed-push commit is preserved. The original canceled criteria and findings remain unchanged in history and do not count as verified work. At least one completed merged milestone is still required, and the conditions are checked again during the merge.

<a id="generated-storage"></a>

## Measure and clean generated storage

Audit locally and across projects

```powershell
npm run storage:audit
npm run storage:audit -- --record
npm run storage:audit -- --projects C:/Projetos --full
npm run release:retain
npm run release:finish
node <project-hygiene-skill>/scripts/project-layout.mjs --root <project-root>
```

Keep reusable tests and small deterministic fixtures with the test sources. For new disposable run output, use ignored .artifacts/runs/<run-id>/{results,fixtures,scratch}/ in the owning worktree. Keep each ecosystem's disposable build output in its tool-required dist/, build/, target/, out/ or similar path; do not create duplicate aliases. For new projects, retain the latest verified local package in ignored artifacts/releases/<version>/ and use ignored .worktrees/<purpose>/ for new linked worktrees. Keep authored documentation with its established sources and regenerate checked-in docs from those sources. Keep a concise check or deployment result in the run's results/ or approved evidence store before cleaning the run. For a project outside Contextory, use the portable project-hygiene skill and its read-only layout audit to inventory toolchains, documentation, tests, build and retained outputs, deployment configuration and worktrees. Keep existing layouts until an intentional migration is authorized; only clean exact generated paths after checking ownership, users and evidence.

Before cleaning generated output, inspect exact process holders separately from permissions, before traversal and again before removal. If the user authorizes stopping a consumer, stop only the operating-system-verified PID using the exact target after checking its executable, command line and start time. Request a graceful exit first; force-stop only after exact-PID confirmation. After confirmation, repeat the process identity and exact-target holder checks immediately before terminating the original process object; never act on a reused PID. If Windows cannot verify the holder, do not stop it. Never stop the active editor, project application/service, Contextory shared-ledger owner, shell, system process or unidentified process. Access denied alone is not proof of a process lock and cannot authorize termination; failed holder inspection blocks cleanup.

Whenever project cleanup is authorized, inspect every linked checkout; inactive detached task worktrees are included by default, even when the request targets generated output. Verify each HEAD/ref, commits, complete tracked/untracked/ignored status, consumers, evidence and local-only data. Skip commits already reachable and integrate each unique commit and necessary file change into the current authorized checkout through Contextory's workflow or the repository's documented Git workflow. Record an explicit disposition for every changed path and preserve any checkout with unknown, conflicting or unretained content. After reconciliation, retire every inactive detached checkout once its required content, evidence and data are retained. Retire other inactive checkouts when their branch/ref and data remain preserved and no consumer remains; keep live service/deployment branches separate from source branches. Remove clean retired worktrees with Git without --force and verify their registration and folder are gone.

A read-only survey of 66 immediate C:/Projetos child folders on 2026-12-13 found 43 distinct Git repositories, 9 linked worktree directories and 14 non-Git folders. At their roots, .artifacts appeared in 7 folders, artifacts in 14, dist in 21 and build in 9; none used .worktrees. This supports defaults for new work, not forced migrations. Include dot-prefixed folders in native searches with rg --hidden. For cleanup, inspect ignored output paths such as .artifact/ explicitly. The audit discovers dot-prefixed folders and projects, skips Git metadata and links, and reports .contextory-local/ as one location. Pass a narrower workspace-relative path to inspect that location in detail. Keep authored documentation, private workspace state and files that still serve a project or test.

Reuse tool-managed download caches across projects. For new projects, use uv for Python or pnpm for Node where supported. Keep each checkout’s installed dependencies and build outputs scoped to its lockfile. Reuse Playwright browser downloads, Cargo registry downloads and compatible model files in their shared caches. Verify an existing project’s locked environment before retiring a previous installation.

Include related changes to docs/, authored .documentation/ sources, shared Contextory settings and portable skills in each worktree commit. Add these paths to the spec along with implementation and reusable test files before the final checks. Inspect new paths and keep raw output and machine-local state ignored.

Record the local baseline weekly. Free-space status warns below 80 GiB and becomes critical below 50 GiB. The baseline compares completed samples and flags growth of at least 10 GiB. Share the collection report with the agent performing the cleanup. Its ranked paths are sampled logical sizes. Check active jobs, linked worktrees and pinned evidence before authorized cleanup, then run the same audit again.

Keep generated binaries, copied runtimes and validation payloads in Git-ignored locations. For an authorized release, upload the exact qualified VSIX and checksum to the matching GitHub Release and close development and validation processes in the release checkout. Run npm run release:finish on the release workstation. It verifies the published tag, downloadable assets and documentation, keeps the latest stable pair in artifacts/, retires byte-identical obsolete copies and the matching qualification copy, and cleans generated build output. Use npm run release:verify to check publication read-only or npm run release:retain to preview local retention separately.

<a id="localize-interface"></a>

## Maintain interface translations safely

Use package.nls.json and package.nls.pt-br.json for extension contributions; keep command IDs and setting keys unchanged. Source-owned webview/host messages use tx for controlled labels or the ui template tag for HTML and interpolated messages. The helper translates the static skeleton before substituting values. Do not apply translation to stored record titles, descriptions, reasons, code or paths. Machine IDs, selectors, CSS classes and SVG coordinates are not localized.

Translate the label, preserve the record

```typescript
import { ui } from "../i18n";
// escape preserves the existing HTML-escaping boundary.
return ui`<h1>Requests</h1><p>${escape(record.title)}</p>`;
```

Add the matching Portuguese message to src/i18n/pt-BR.json and preserve numbered numbered substitution markers. npm run i18n:check extracts declared messages and checks Portuguese coverage, substitution marker parity and manifest catalogs; npm run check includes it. New UI-facing agent prose follows contextory_context_get.uiLanguage. English source keys and protocol/schema identifiers remain stable. Activity presentation separates the localized action from the untouched record subject.

<a id="root-commands"></a>

## Launch, debug and distribute from the repository root

Use npm ci, then npm run dev to compile and launch an isolated Extension Development Host. npm run debug launches with extension-host inspection on localhost:9333; attach a Node debugger there. Both use the pinned portable editor and separate user/extension directories under .contextory-local. Add -- --dry-run to verify the launch command without opening a window. Existing F5 and npm run prepare:debug remain available.

npm run build produces dist runtime resources. npm run package:vsix builds the distributable and SHA-256 file in .contextory-local/package. To launch the built extension after explicit installation authorization, run code --install-extension <verified-vsix> and reopen VS Code. Development and host checks do not install into the live editor. Stable releases are published separately through the verified release workflow.

The documentation corpus explicitly selects .artifacts/runs/documentation/site as an independent managed build output. The previous inaccessible .documentation/site is preserved. Generator, reader, preview and consumer-bundle checks use the selected output without changing vendored runtime bytes or filesystem permissions.

## Sources

- package.json
- scripts/build.mjs
- scripts/package-vsix.mjs
- scripts/documentation/build.py
- .github/workflows/documentation.yml
- .gitattributes
- .vscodeignore
- tests/documentation/site.test.mjs
- skills/contextory-workflow/references/approvals-and-regressions.md
- src/i18n/index.ts
- src/i18n/pt-BR.json
- package.nls.json
- package.nls.pt-br.json
- src/extension.ts
- src/webview/document.ts
- src/service/application.ts
- src/service/server.ts
- src/hooks/launcher.ts
- tests/core/i18n.test.ts
- tests/integration/i18n.test.ts
- tests/ui/i18n.spec.ts
- scripts/check-localization.mjs
- scripts/localization-catalog.mjs
- tests/host/smoke.cjs
- .vscode/launch.json
- scripts/prepare-debug.mjs
- src/storage/disk-usage.mts
- scripts/storage.mjs
- scripts/build-paths.mjs
- scripts/retain-release.mjs
- scripts/host-smoke.ps1
- skills/contextory-storage/SKILL.md
- .gitignore
- scripts/verify-release.mjs
- skills/project-hygiene/SKILL.md
- skills/project-hygiene/scripts/audit-layout.mjs
- tests/integration/project-hygiene.test.ts
- AGENTS.md
- scripts/dev.mjs
- scripts/documentation/build.py
- contextory.storage.json
- package.json
