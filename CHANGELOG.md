# Changelog

## 0.21.0 (2026-12-31)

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


## 0.20.0 (2026-12-14)

Contextory 0.20.0 adds a portable, read-only project layout audit and cleanup workflow for Python, Rust, web and other projects. It reports documentation, tests, generated and retained outputs, deployment configuration and worktrees without moving files. Managed Git operations preserve unrelated untracked files and reconcile an external merge only when its source, parents and resulting tree can be verified. Cleanup guidance reuses the current checkout, reconciles detached changes and evidence into it, and retires safe inactive worktrees through Git. The cleanup script checks for consumers before traversing generated output and stops only operating-system-verified processes after explicit PID confirmation, while protecting editors, services and ledger owners. The v0.19.5 bilingual release page and redirects are restored. Existing project paths are not migrated automatically.


## 0.19.5 (2026-12-14)

Release guidance checks now use explicit types for the bilingual documentation corpus. The latest stable and version-specific historical release links remain covered by passing assertions. This update does not change application behavior or require a migration.


## 0.19.4 (2026-12-14)

Contextory now gives projects clearer defaults for disposable run output, stable packages, and linked worktrees while preserving established layouts. When an already-authorized cleanup is blocked by the native executor, agents can provide a dry-run-first script with exact-path and protected-data checks for the user to run. Requests with an empty cancelled milestone can reach merge readiness; cancelled milestones that still contain work continue to block. The README installation links follow the latest stable release, historical release pages point to their own tags, and Lattix context remains optional enrichment that does not block Lattix metadata workflows. No breaking changes or migration steps are required.


## 0.19.3 (2026-12-12)

Contextory adds audited test-only skips, clarifies release history, and preserves branch history when recovering completed milestone merges. It also updates release and cleanup guidance for current downloads and Lattix documentation.


## 0.19.2 (2026-12-11)

### Commits

- 1ff573fb10f54eabfed4c09a982b5a5bab70ae6b: docs: record verified v0.19.1 Pages deployment
- f99956552423bd89af76a4129e318dfbdaa135e7: SPEC-b01574c1: Restyle Work, Requests, Approvals and project context \[generation 11\]
- c9a1f382614d0386f470c9234e8dbc646e5d8a3f: Merge MS-86765b3d into REQ-d8a643d1
- a62e2c848a1c4f51bc8071350ed643de90d1b3af: Merge REQ-d8a643d1 into main
- a9daedca72199cb5445d36ee4187bb554640cc1d: docs: compact MCP API reference JSON indentation
- 95fbb1f746353ef9b79e683447877e445d8b1ee8: SPEC-ffaa9981: Accept schema 2 documentation manifests during release planning \[generation 7\]
- 54ba93bee3c98ea7111aad311adb6dd4608cee7f: Merge MS-56b9fc0e into REQ-a834c939
- f4e59b5855b5fe336f8e5817383b77d8de2808f0: Merge REQ-a834c939 into main
- 6c17517159294b0d0d7034a70e10549b044cfa87: SPEC-e38c49ce: Reconcile verified release history \[generation 10\]
- efaeccf85ac3fca7ceeaa6f79741ec8411a6a683: SPEC-dce979ac: Clear setup reload notice on activation \[generation 4\]
- 19d2dab14b6921eac2d1d188239104ec8d9f0901: SPEC-e38c49ce: Document release branch planning order \[generation 12\]
- 36c713607cfe28f7101e0da46618762998408601: SPEC-dce979ac: Assert later setup changes raise a new notice \[generation 5\]
- dfcd5abb591c9c4863e2d48175505f4809e99c3a: SPEC-e38c49ce: Refresh reviewed docs fingerprint \[generation 12\]
- 2547996b4acd5e053b301017c20b4d3546e26793: SPEC-36460c32: Refresh vulnerable runtime dependency locks before release \[generation 1\]
- 340664058ede8a89e7ce96e02bf172dff49631e1: SPEC-e38c49ce: Add audited reconciliation for an already published moved release tag \[generation 13\]
- ad0b42bd4275a34899dc664e19ab4475be31a694: SPEC-dce979ac: Clear the setup reload notice after Extension Host activation \[generation 6\]
- fb9950292d60ec74f0ce324b6c884c36ff074835: SPEC-12da4bde: Keep Lattix docs and release artifacts aligned \[generation 2\]
- 583d4212d6fa990180ef6796f3ad5d7bb7d52894: Merge MS-d09c9b19 into REQ-200637ba
- e060e35e0d53f55383cf2e0d0c43cca2539e3f28: Merge REQ-200637ba into main

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-29fdbe02@1 (decision, active): Share documentation project schema support
- ISS-61096c6b@2 (finding, resolved): Manual Extension Host activation kept the old setup reload notice
- ISS-7967819d@1 (finding, resolved): Release planner rejected schema 2 documentation manifests
- ISS-cff754ba@2 (finding, resolved): Shallow panel clipping in the responsive layout
- KCH-0a3f3d4e@2 (knowledge_change, auto_approved): revise: Workspace console and editor-tool theme styles
- KCH-1591ae46@2 (knowledge_change, auto_approved): revise: Automatic editor service recovery and independent recipe validation
- KCH-18b4964c@2 (knowledge_change, auto_approved): revise: Responsive Contextory editor tool layouts
- KCH-2bca621e@2 (knowledge_change, auto_approved): revise: Lattix theme system for Contextory workspace surfaces
- KCH-3a91868a@2 (knowledge_change, auto_approved): revise: Lattix theme system for Contextory workspace surfaces
- KCH-4d196d64@2 (knowledge_change, auto_approved): revise: Workspace tools in reusable editor tabs
- KCH-4ff44436@2 (knowledge_change, auto_approved): revise: Preserve documentation audits through release version changes
- KCH-5263f948@2 (knowledge_change, auto_approved): revise: Workspace console and editor-tool theme styles
- KCH-6e6e6e69@2 (knowledge_change, auto_approved): revise: Project documentation reader
- KCH-7098ed3d@2 (knowledge_change, auto_approved): revise: Lattix UI integration guide
- KCH-a8ccd29d@2 (knowledge_change, auto_approved): revise: Workspace console layout and theme styles
- KCH-acd8a8a8@2 (knowledge_change, auto_approved): revise: Lattix theme system for Contextory workspace surfaces
- KCH-b49ee726@2 (knowledge_change, auto_approved): revise: Native hook reload is distinct from service health and managed-file repair
- KCH-bca2dc37@2 (knowledge_change, auto_approved): revise: Release documentation fingerprint planner
- KN-02832820@9 (knowledge, observed): Audited automatic approval of implementation maintenance and conflicts
- KN-02954b4b@3 (knowledge, observed): Native chat priority and independent request routing
- KN-053f4a2f@18 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-060204e8@26 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-07312e93@20 (knowledge, policy_approved): Focused workspace console in sidebar and horizontal panel
- KN-0b720aa8@15 (knowledge, observed): Native connection user guidance
- KN-0fbe28be@4 (knowledge, observed): Default run output and portable worktree commits
- KN-10f33ab1@2 (knowledge, observed): Ready request handoff to visible native conversations
- KN-14c2f9cd@15 (knowledge, observed): Project-scoped managed hook recovery
- KN-157f7351@9 (knowledge, observed): Request and milestone Git lifecycle
- KN-17b55d4f@8 (knowledge, observed): Project agent approval policy switch
- KN-1a2608c8@4 (knowledge, observed): Canonical Contextory workflow skill
- KN-20f55f67@13 (knowledge, observed): Locked package metadata
- KN-2818130e@6 (knowledge, policy_approved): Preserve documentation audits through release version changes
- KN-2a8cccd9@20 (knowledge, policy_approved): Extension package metadata
- KN-2cde575f@11 (knowledge, observed): Contextory follows English or Brazilian Portuguese editor language
- KN-2d08b05c@6 (knowledge, observed): Service-owned hook repair and retained results
- KN-2d76b8a3@2 (knowledge, observed): Audited reconciliation of published release history
- KN-2f368442@8 (knowledge, policy_approved): Responsive Contextory editor tool layouts
- KN-2f3a7207@8 (knowledge, policy_approved): Open and manage local release files
- KN-30a88e9a@2 (knowledge, observed): Project-wide release manager
- KN-342ebc2c@6 (knowledge, observed): Audited criterion waivers and truthful completion
- KN-347e0de1@8 (knowledge, policy_approved): Browse bundled Contextory Help and available agent capabilities
- KN-3a2034ea@3 (knowledge, observed): Local release completion verifies publication and cleans generated output
- KN-3a434696@4 (knowledge, policy_approved): Project documentation reader
- KN-3b54a914@3 (knowledge, policy_approved): Lattix UI integration guide
- KN-3c7491b5@4 (knowledge, policy_approved): Project disk measurement
- KN-3d9c6b50@16 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-411757ef@16 (knowledge, observed): Shared native and headless project workflow guidance
- KN-456a5f5a@3 (knowledge, observed): Isolated documentation runtime bridge
- KN-4b871155@23 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-4c82c869@5 (knowledge, observed): Correlated native approval decisions and durable audit
- KN-4fb2b39f@1 (knowledge, observed): Release configuration and version-file validation
- KN-54e12752@3 (knowledge, observed): Bind agent prompts and permission decisions to a project and conversation
- KN-55b13738@10 (knowledge, observed): Independent documentation and Carbon runtime linked to project changes
- KN-59912fa7@2 (knowledge, observed): GitHub Pages deployment metadata
- KN-6202b69f@26 (knowledge, policy_approved): Portable tool schemas and project scope
- KN-66e941b0@18 (knowledge, observed): Rebuild hooks from the selected project
- KN-67330941@12 (knowledge, observed): Current release overview and installation
- KN-6ba0d336@6 (knowledge, policy_approved): Repeatable storage review
- KN-6d548c6a@16 (knowledge, observed): Version 0.11.0 package, release notes and publication qualification
- KN-707ace6c@4 (knowledge, observed): Recover a saved Codex chat after a verified project move
- KN-71fd416e@14 (knowledge, observed): Within-spec recorded progress and provenance
- KN-753db2a2@2 (knowledge, observed): Keep Lattix documentation and release files aligned
- KN-77e7df33@12 (knowledge, observed): Project explanations in Documentation with contextual entry points
- KN-787dd5ed@13 (knowledge, policy_approved): Native hook reload is distinct from service health and managed-file repair
- KN-79441e4a@16 (knowledge, policy_approved): Multi-folder editor services and project-scoped navigation
- KN-7b091862@11 (knowledge, observed): Automatic review snapshots without comments or implicit approval
- KN-7d0ff4b2@8 (knowledge, policy_approved): Workspace console and editor-tool theme styles
- KN-7d9e9bf7@12 (knowledge, observed): Managed project changelog
- KN-8028a73d@9 (knowledge, observed): Repair or review invalid check settings
- KN-803cc5e9@11 (knowledge, observed): Review notification navigation is confined to the workspace console
- KN-84afac00@12 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-85f84837@19 (knowledge, observed): Project selector, ownership badges and cross-project branch navigation
- KN-88c1bfc0@2 (knowledge, observed): Project documentation schema versions
- KN-8a572b8d@10 (knowledge, observed): Human source refresh without implicit knowledge approval
- KN-8aabec0e@4 (knowledge, observed): Read release notes at the recorded Git commit
- KN-91fdf5da@4 (knowledge, observed): Verified documentation resource packaging
- KN-9cb331fd@10 (knowledge, observed): Source-linked history for regression investigation
- KN-a37f3ea2@17 (knowledge, observed): Recoverable cross-project requests with independently verified local branches
- KN-a4b4c4b4@16 (knowledge, policy_approved): Brazilian Portuguese runtime message catalog
- KN-aa55407e@5 (knowledge, observed): Plan and implement tracked work with separate portable skills
- KN-ad8c24fe@5 (knowledge, observed): Portable project documentation workflow
- KN-adc365a7@4 (knowledge, policy_approved): Release documentation fingerprint planner
- KN-aecdbe22@11 (knowledge, observed): Canonical bilingual documentation corpus
- KN-af30d4ff@3 (knowledge, observed): Vendored documentation resources preserve exact upstream Git bytes
- KN-b65188ed@16 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-ba31325c@11 (knowledge, observed): Timeout-aware service diagnostics and usable panel work actions
- KN-bb8b1335@8 (knowledge, observed): Exact-session approval continuation and auto-approval hints
- KN-bb9f9beb@16 (knowledge, observed): Project-owned application and tool dispatch
- KN-bd31c018@13 (knowledge, observed): New agent-authored UI content uses the project editor language
- KN-beae20ae@7 (knowledge, observed): New specifications retrieve relevant explanations before record linking
- KN-bf321cfd@13 (knowledge, observed): Plain-language approval and requested changes
- KN-c3298ff0@13 (knowledge, observed): Primary Approvals queue separate from Knowledge browsing
- KN-c47f2a55@2 (knowledge, observed): Work console and connection recovery guide
- KN-cbcd54c3@12 (knowledge, observed): Catalog pending-only query before pagination
- KN-cceeb3b9@7 (knowledge, observed): Repository-wide Git mutation lock
- KN-d0bf74d2@9 (knowledge, observed): Localized controls around unchanged historical project entries
- KN-d2cc8346@12 (knowledge, observed): Recoverable knowledge review with pending items first
- KN-d42a6f6a@20 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-d530694f@3 (knowledge, observed): Maintain Lattix documentation from repository sources
- KN-d5b0210c@9 (knowledge, policy_approved): Lattix theme system for Contextory workspace surfaces
- KN-d680aa6c@3 (knowledge, observed): Scoped pickup of independently submitted requests
- KN-daf148c0@16 (knowledge, observed): Native connection setup feedback
- KN-dba05cbb@18 (knowledge, observed): Runtime version and shared model contracts
- KN-dc553876@4 (knowledge, observed): Request queue in the Agents editor
- KN-dd938bd3@19 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-dfeb1d86@3 (knowledge, observed): Optional read-only Lattix project context
- KN-e0cb1ae9@7 (knowledge, observed): Owner-scoped approval gate and feedback revision loop
- KN-e58031b2@21 (knowledge, policy_approved): Automatic editor service recovery and independent recipe validation
- KN-e7479217@5 (knowledge, observed): Preserve an editor project when its folder moves
- KN-e7fc261e@11 (knowledge, observed): Explicit project scope preserves independent ownership and native roles
- KN-eb29cdfa@4 (knowledge, observed): Headless CLI and explicit project selection
- KN-ebf11eac@8 (knowledge, observed): View version changes and open local release files
- KN-eeee8127@6 (knowledge, observed): Native chat approval question and free-text review
- KN-f203521a@1 (knowledge, observed): Bound release inputs by file purpose
- KN-f8ecedcd@14 (knowledge, policy_approved): Workspace tools in reusable editor tabs
- KN-fb79a7d6@3 (knowledge, observed): Bundled documentation operations and guidance
- KN-fbae0c2b@6 (knowledge, observed): Project release version adapters
- KN-fca87b4c@5 (knowledge, observed): Check recipe auto-fix preserves configured command intent
- KN-fd09867e@12 (knowledge, observed): Visibility-independent background startup and readiness recovery
- OUT-2f9395e9@1 (outcome, submitted): Validated the bilingual Lattix documentation and release-artifact workflow checkpoint.
- OUT-32faefea@1 (outcome, submitted): Implemented and verified exact-ref historical tag reconciliation and schema-aware, purpose-bounded release input handling.
- OUT-598fbd70@1 (outcome, submitted): Applied the Lattix visual system across the Contextory workspace console and editor tools while preserving project scoping, intake, review, progress, service recovery and keyboard workflows. Added bil
- OUT-5d1fc48a@1 (outcome, submitted): Manual Extension Host activation clears the stale setup reload notice before the UI reads it, keeps provider fingerprints, and allows later setup changes to trigger a new offer.
- OUT-68058d69@1 (outcome, submitted): Release planning accepts schema 2 documentation project manifests through a shared schema guard while preserving schema 1 audit behavior.
- OUT-71b4110a@1 (outcome, submitted): Validated audited release reconciliation and schema 2 manifest planning in the isolated suite.
- OUT-75347165@1 (outcome, submitted): Refreshed vulnerable transitive dependency locks and verified clean install, build, and audits.
- OUT-9101ea56@1 (outcome, submitted): Verified the reload notice lifecycle and documented its activation behavior.
- OUT-ac496cf3@1 (outcome, submitted): Implemented the Lattix visual system across Contextory’s workspace console and editor tools, then fixed clipping in shallow horizontal panels.
- OUT-ae1520e2@1 (outcome, submitted): Added audited, append-only reconciliation for an already published release tag and bounded only the reviewed schema 2 documentation manifest to 2 MiB.
- OUT-d5ff7f5f@1 (outcome, submitted): Refreshed vulnerable transitive runtime dependency locks with compatible fixed versions and verified a clean build and audit.
- OUT-d9ae71f4@1 (outcome, submitted): Added and validated the Lattix documentation and release-file checkpoint across bilingual project guidance and managed workflow skills.
- REQ-200637ba@6 (request, completed): Fix persistent reload notice and prepare release history
- REQ-a834c939@5 (request, completed): Allow schema 2 documentation manifests in release planning
- REQ-d8a643d1@5 (request, completed): Apply the Lattix layout and design system to Contextory UI
- SPEC-12da4bde@7 (spec, completed): Keep Lattix docs and release artifacts aligned
- SPEC-36460c32@5 (spec, completed): Refresh vulnerable runtime dependency locks before release
- SPEC-b01574c1@22 (spec, completed): Restyle Work, Requests, Approvals and project context
- SPEC-dce979ac@18 (spec, completed): Clear the setup reload notice after Extension Host activation
- SPEC-e38c49ce@30 (spec, completed): Add audited reconciliation for an already published moved release tag
- SPEC-ffaa9981@13 (spec, completed): Accept schema 2 documentation manifests during release planning


## 0.19.1 (2026-12-10)

### Commits

- 010a182d06029fe7941dd16668e82fe915b4d3ac: SPEC-30859dd1: Refresh reviewed docs fingerprints \[generation 7\]
- aeb6d18aa8217d393c76a49bf2211357f575e8c7: SPEC-30859dd1: Configure docs source-map check \[generation 9\]
- 6503b0a6b059b1ebb92f1c6930dc29e36a0ae9b3: Merge MS-2d5ba331 into REQ-32c8b27e
- d5059472ba405073adc06bf38dc2f11a576bffbc: Merge REQ-32c8b27e into main
- 336049a1770d6b30fb45f0ed6dc35b2139a2ba88: docs: prepare Contextory 0.19.1 release
- 650a075d5fbc579e4601a599d97ab66b6e8c1847: docs: keep release manifest within tooling limits

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- KCH-e0df35ee@2 (knowledge_change, auto_approved): revise: Extension package metadata
- KCH-fabfb51e@2 (knowledge_change, auto_approved): revise: Workspace independent qualification recipes
- KN-053f4a2f@12 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-060204e8@24 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-157f7351@6 (knowledge, observed): Request and milestone Git lifecycle
- KN-20f55f67@8 (knowledge, observed): Locked package metadata
- KN-2818130e@2 (knowledge, observed): Preserve documentation audits through release version changes
- KN-2a8cccd9@18 (knowledge, policy_approved): Extension package metadata
- KN-4b871155@19 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-6d548c6a@11 (knowledge, observed): Version 0.11.0 package, release notes and publication qualification
- KN-7d9e9bf7@8 (knowledge, observed): Managed project changelog
- KN-8aabec0e@2 (knowledge, observed): Read release notes at the recorded Git commit
- KN-adc365a7@2 (knowledge, observed): Release documentation fingerprint planner
- KN-aecdbe22@8 (knowledge, observed): Canonical bilingual documentation corpus
- KN-cceeb3b9@5 (knowledge, observed): Repository-wide Git mutation lock
- KN-d42a6f6a@14 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-dba05cbb@14 (knowledge, observed): Runtime version and shared model contracts
- KN-ebf11eac@5 (knowledge, observed): View version changes and open local release files
- KN-ed5920b1@13 (knowledge, policy_approved): Workspace independent qualification recipes
- KN-fbae0c2b@3 (knowledge, observed): Project release version adapters
- OUT-11d8e978@1 (outcome, submitted): Verified documentation source auditing and release planning for the pushed spec head.
- OUT-29a2241f@1 (outcome, submitted): Refreshed the documentation source fingerprint and verified release planning against the exact planned version and changelog state. All four criteria passed on pushed commit aeb6d18aa8217d393c76a49bf2
- REQ-32c8b27e@6 (request, completed): Refresh documentation audit fingerprints through releases
- SPEC-30859dd1@18 (spec, completed): Refresh and preserve reviewed documentation source fingerprints


## 0.19.0 (2026-12-10)

### Commits

- 45d0d5a9c41285c824207e8614103bc620660a8d: SPEC-73b976c9: Document project file defaults and discover dot-prefixed folders in audits \[generation 2\]
- d8b9ee92dcd3b487faf7e12f12eebfa820fe76a9: Merge MS-520d9370 into REQ-b5590d2a
- d8d3ee15ce4ebf29bddd8a3a9bdef8396bae5341: Merge REQ-b5590d2a into main
- 618e200c1edd8a341f3c05f363ecf60c28919563: SPEC-b2bd63e7: Route native queue intake and serve previous release assets safely \[generation 9\]
- 2abaf8e09d26625583a0fe3e7299f0d2c74e3113: Merge MS-e6305761 into REQ-13435690
- 5f64b5ed9a9b0e4c2e28b9b0bcec9f738ebd2825: Merge REQ-13435690 into main
- f5b64e1530097db5500330da40d910ccceb0d3f1: SPEC-c4599cab: Maintain Lattix docs from repository evidence \[generation 5\]
- 1fcc8c5413af6b022caa6c9ae48f7ce8817f604f: Merge MS-997e36e3 into REQ-734f4427
- c5c8255fa7ef189f800ba26200da535f6f308453: Merge REQ-734f4427 into main
- 8c670b07261b2c82729a5b749cdd840e2b125122: SPEC-2cdeee1f: Read oversized context brief pages \[generation 1\]
- 71afcb9d364b5c4322f91ea6d51e9900a628bf40: Merge MS-7e420fdd into REQ-efd846b0
- b18b1d7d463289bb9454c44b1e8d5f3a2fcd38b6: Merge REQ-efd846b0 into main

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-a97b4327@1 (decision, active): Give each artifact run an owned output directory
- ISS-171eb0c4@1 (finding, resolved): Oversized native context handle lost project identity
- ISS-e322af82@1 (finding, resolved): Native context test did not read oversized result artifacts
- KCH-0b161fa6@2 (knowledge_change, auto_approved): revise: Generated output stays out of Git
- KCH-35e5b896@2 (knowledge_change, auto_approved): revise: Human review and Git-governed request completion
- KCH-acc313aa@2 (knowledge_change, auto_approved): revise: Project disk measurement
- KCH-e7ba2dba@2 (knowledge_change, auto_approved): revise: src/verification/workspace.ts
- KCH-ec2d2366@2 (knowledge_change, auto_approved): revise: Workspace independent qualification recipes
- KCH-f46f39b8@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-ff56c7cc@2 (knowledge_change, auto_approved): revise: Repeatable storage review
- KN-02832820@8 (knowledge, observed): Audited automatic approval of implementation maintenance and conflicts
- KN-02954b4b@1 (knowledge, observed): Native chat priority and independent request routing
- KN-03b14e11@7 (knowledge, observed): Patch 0.5.1 release notes
- KN-053f4a2f@10 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-05a8d1c2@2 (knowledge, observed): Build the bundled Help directory
- KN-060204e8@23 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-07312e93@18 (knowledge, policy_approved): Focused workspace console in sidebar and horizontal panel
- KN-0b720aa8@13 (knowledge, observed): Native connection user guidance
- KN-0c4efc56@3 (knowledge, observed): Published package retention
- KN-0fbe28be@2 (knowledge, observed): Default run output and portable worktree commits
- KN-10f33ab1@1 (knowledge, observed): Ready request handoff to visible native conversations
- KN-14c2f9cd@14 (knowledge, observed): Project-scoped managed hook recovery
- KN-157f7351@5 (knowledge, observed): Request and milestone Git lifecycle
- KN-17b55d4f@7 (knowledge, observed): Project agent approval policy switch
- KN-18a8306b@11 (knowledge, observed): Native approval decision policy
- KN-1a2608c8@3 (knowledge, observed): Canonical Contextory workflow skill
- KN-20f55f67@7 (knowledge, observed): Locked package metadata
- KN-256312d9@5 (knowledge, observed): Large source files remain covered by independent verification
- KN-26b91bb9@2 (knowledge, observed): Agent executable discovery
- KN-28afc132@6 (knowledge, observed): 0.5.1 IBM Bob package qualification
- KN-2a8cccd9@17 (knowledge, policy_approved): Extension package metadata
- KN-2cde575f@10 (knowledge, observed): Contextory follows English or Brazilian Portuguese editor language
- KN-2d08b05c@5 (knowledge, observed): Service-owned hook repair and retained results
- KN-2d6ce110@15 (knowledge, policy_approved): Sidebar connection rendering and actions
- KN-2f368442@4 (knowledge, observed): Responsive Contextory editor tool layouts
- KN-2f3a7207@7 (knowledge, policy_approved): Open and manage local release files
- KN-342ebc2c@5 (knowledge, observed): Audited criterion waivers and truthful completion
- KN-347e0de1@7 (knowledge, policy_approved): Browse bundled Contextory Help and available agent capabilities
- KN-391f8bdf@2 (knowledge, observed): Owned agent stdio transport
- KN-3a2034ea@2 (knowledge, observed): Local release completion verifies publication and cleans generated output
- KN-3c7491b5@3 (knowledge, policy_approved): Project disk measurement
- KN-3d9c6b50@14 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-3f2dc92e@4 (knowledge, observed): Native stdio MCP proxy and service handshake
- KN-411757ef@15 (knowledge, observed): Shared native and headless project workflow guidance
- KN-44d4ab8a@9 (knowledge, observed): Native connection qualification documentation
- KN-47c24c79@1 (knowledge, observed): Verified GitHub release download from Versions
- KN-4b871155@17 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-4c82c869@4 (knowledge, observed): Correlated native approval decisions and durable audit
- KN-4e288e67@10 (knowledge, observed): Native lifecycle hook launcher
- KN-54e12752@2 (knowledge, observed): Bind agent prompts and permission decisions to a project and conversation
- KN-55b13738@9 (knowledge, observed): Independent documentation and Carbon runtime linked to project changes
- KN-58e45c09@4 (knowledge, observed): Native MCP startup readiness
- KN-5e22c767@4 (knowledge, policy_approved): Generated output stays out of Git
- KN-6202b69f@25 (knowledge, policy_approved): Portable tool schemas and project scope
- KN-63e3ce90@4 (knowledge, observed): Version 0.7.0 extracted VS Code qualification
- KN-6492faee@2 (knowledge, observed): Durable project request intake
- KN-66e941b0@16 (knowledge, observed): Rebuild hooks from the selected project
- KN-67330941@11 (knowledge, observed): Current release overview and installation
- KN-69070260@1 (knowledge, observed): Shared package caches with isolated project environments
- KN-6ba0d336@5 (knowledge, policy_approved): Repeatable storage review
- KN-6d548c6a@9 (knowledge, observed): Version 0.11.0 package, release notes and publication qualification
- KN-7063a5e9@5 (knowledge, observed): Reconcile managed hooks when a workspace changes location
- KN-707ace6c@3 (knowledge, observed): Recover a saved Codex chat after a verified project move
- KN-71fd416e@12 (knowledge, observed): Within-spec recorded progress and provenance
- KN-77e7df33@9 (knowledge, observed): Project explanations in Documentation with contextual entry points
- KN-787dd5ed@10 (knowledge, observed): Native hook reload is distinct from service health and managed-file repair
- KN-79441e4a@15 (knowledge, policy_approved): Multi-folder editor services and project-scoped navigation
- KN-79bd55f9@15 (knowledge, observed): Native-agent footer retries gray connections
- KN-7b091862@10 (knowledge, observed): Automatic review snapshots without comments or implicit approval
- KN-7d9e9bf7@7 (knowledge, observed): Managed project changelog
- KN-7e00cd43@7 (knowledge, policy_approved): Editor tool registry
- KN-8028a73d@6 (knowledge, observed): Repair or review invalid check settings
- KN-803cc5e9@10 (knowledge, observed): Review notification navigation is confined to the workspace console
- KN-84afac00@11 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-85f84837@15 (knowledge, observed): Project selector, ownership badges and cross-project branch navigation
- KN-886c7347@1 (knowledge, observed): Contextory documentation build and Markdown export
- KN-8a572b8d@9 (knowledge, observed): Human source refresh without implicit knowledge approval
- KN-91fdf5da@3 (knowledge, observed): Verified documentation resource packaging
- KN-937bb419@4 (knowledge, observed): Bounded native approval waiting
- KN-9a6d5517@7 (knowledge, observed): Later failed checks revoke earlier passing progress for their recipe
- KN-9cb331fd@9 (knowledge, observed): Source-linked history for regression investigation
- KN-a0ed7942@3 (knowledge, observed): Version 0.7.0 hook recovery release notes
- KN-a2fee8b0@4 (knowledge, observed): Isolated editor startup scenario launcher
- KN-a37f3ea2@14 (knowledge, observed): Recoverable cross-project requests with independently verified local branches
- KN-a4b4c4b4@15 (knowledge, policy_approved): Brazilian Portuguese runtime message catalog
- KN-a5867748@2 (knowledge, observed): Agent conversation state and lifecycle
- KN-aa55407e@3 (knowledge, observed): Plan and implement tracked work with separate portable skills
- KN-ab44fdf4@6 (knowledge, policy_approved): Navigate Help guides and search the command reference
- KN-ad405216@3 (knowledge, observed): Default extension contribution messages
- KN-ad8c24fe@4 (knowledge, observed): Portable project documentation workflow
- KN-aecdbe22@6 (knowledge, observed): Canonical bilingual documentation corpus
- KN-af30d4ff@2 (knowledge, observed): Vendored documentation resources preserve exact upstream Git bytes
- KN-b084b3bc@4 (knowledge, observed): Version 0.7.0 extracted IBM Bob qualification
- KN-b16ee319@5 (knowledge, policy_approved): src/verification/workspace.ts
- KN-b65188ed@14 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-b9c6303e@2 (knowledge, observed): Version 0.8.0 package checksum
- KN-ba31325c@9 (knowledge, observed): Timeout-aware service diagnostics and usable panel work actions
- KN-bae604bf@4 (knowledge, observed): Automatic recovery when the native client starts before Contextory
- KN-bb8b1335@7 (knowledge, observed): Exact-session approval continuation and auto-approval hints
- KN-bb9f9beb@15 (knowledge, observed): Project-owned application and tool dispatch
- KN-bd31c018@12 (knowledge, observed): New agent-authored UI content uses the project editor language
- KN-beae20ae@6 (knowledge, observed): New specifications retrieve relevant explanations before record linking
- KN-bf321cfd@12 (knowledge, observed): Plain-language approval and requested changes
- KN-c131d930@4 (knowledge, observed): Project documentation presentation
- KN-c26043ab@5 (knowledge, observed): Background startup qualification entry point
- KN-c3298ff0@10 (knowledge, observed): Primary Approvals queue separate from Knowledge browsing
- KN-ca887227@1 (knowledge, observed): Independent request intake in Requests
- KN-cbcd54c3@11 (knowledge, observed): Catalog pending-only query before pagination
- KN-cceeb3b9@4 (knowledge, observed): Repository-wide Git mutation lock
- KN-cd597472@7 (knowledge, observed): Sidebar connection action regression coverage
- KN-cdbd1f84@6 (knowledge, policy_approved): Recorded specification progress projection
- KN-d0bb2583@16 (knowledge, policy_approved): Authenticated service transport and scoped dispatch
- KN-d0bf74d2@8 (knowledge, observed): Localized controls around unchanged historical project entries
- KN-d2cc8346@9 (knowledge, observed): Recoverable knowledge review with pending items first
- KN-d2fadaeb@3 (knowledge, observed): Native hook and usage event contracts
- KN-d42a6f6a@12 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-d530694f@2 (knowledge, observed): Maintain Lattix documentation from repository sources
- KN-d680aa6c@2 (knowledge, observed): Scoped pickup of independently submitted requests
- KN-d7d960e6@2 (knowledge, observed): Editor project location and storage ownership
- KN-daf148c0@15 (knowledge, observed): Native connection setup feedback
- KN-dba05cbb@13 (knowledge, observed): Runtime version and shared model contracts
- KN-dc553876@3 (knowledge, observed): Request queue in the Agents editor
- KN-dd938bd3@17 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-dfeb1d86@2 (knowledge, observed): Optional read-only Lattix project context
- KN-e096f0b4@2 (knowledge, observed): Disposable multi-root editor host qualification
- KN-e0cb1ae9@6 (knowledge, observed): Owner-scoped approval gate and feedback revision loop
- KN-e58031b2@20 (knowledge, policy_approved): Automatic editor service recovery and independent recipe validation
- KN-e63e7f8e@4 (knowledge, observed): Version 0.7.0 package qualification
- KN-e7479217@4 (knowledge, observed): Preserve an editor project when its folder moves
- KN-e7fc261e@10 (knowledge, observed): Explicit project scope preserves independent ownership and native roles
- KN-e9a1c43e@9 (knowledge, observed): Delayed dashboard restores cannot change a settled project selection
- KN-eb763793@3 (knowledge, observed): Portuguese extension contribution messages
- KN-ebf11eac@4 (knowledge, observed): View version changes and open local release files
- KN-ed5920b1@11 (knowledge, policy_approved): Workspace independent qualification recipes
- KN-eeee8127@5 (knowledge, observed): Native chat approval question and free-text review
- KN-f02b97a0@3 (knowledge, observed): Patch 0.5.1 package checksum
- KN-f5ad8faa@3 (knowledge, observed): Patch 0.5.1 package inspection
- KN-f6d011ed@6 (knowledge, observed): 0.5.1 VS Code package qualification
- KN-f8ecedcd@11 (knowledge, policy_approved): Workspace tools in reusable editor tabs
- KN-f976a9dd@4 (knowledge, observed): Bounded atomic file replacement
- KN-fab5cebc@5 (knowledge, observed): Project knowledge review presentation
- KN-fbae0c2b@2 (knowledge, observed): Project release version adapters
- KN-fca87b4c@4 (knowledge, observed): Check recipe auto-fix preserves configured command intent
- KN-fd09867e@11 (knowledge, observed): Visibility-independent background startup and readiness recovery
- KN-fd94848d@3 (knowledge, observed): Workspace selector and cross-project request UI qualification
- KN-ff771f7c@10 (knowledge, observed): Collapsible optional baseline review
- OUT-1c8c7303@1 (outcome, submitted): Added a source-backed, availability-independent Lattix documentation rule to Contextory's canonical documentation skill, shared runtime instructions and bilingual project documentation guide. Synchron
- OUT-48e09bd5@1 (outcome, submitted): Corrected the native MCP discovery integration test to read oversized workspace-context artifacts while preserving all complete guidance assertions.
- OUT-7aafd4a3@1 (outcome, submitted): Standardized test and artifact locations, dot-folder storage scans, and documentation staging for worktree commits.
- OUT-92a82636@1 (outcome, submitted): Added repository-owned, availability-independent Lattix documentation guidance across the canonical skill, shared agent instructions and the bilingual Contextory project guide. Synchronized managed sk
- OUT-b4d07f5c@1 (outcome, submitted): Corrected the native MCP discovery integration test to read oversized workspace-context artifacts while preserving complete guidance assertions.
- OUT-e2598a66@1 (outcome, submitted): Moved independent request drafting to Requests and native chat, added queue and priority commands, verified historical GitHub downloads, and documented shared caches and release cleanup.
- REQ-13435690@5 (request, completed): Route queued work from Requests and native chat and download prior releases on demand
- REQ-3e5b2d38@1 (request, active): Maintain repository Lattix documentation independently of installed integration
- REQ-4d881511@1 (request, active): Handle paged MCP context responses in integration tests
- REQ-734f4427@5 (request, completed): Maintain repository Lattix documentation independently of installed integration
- REQ-b5590d2a@5 (request, completed): Standardize agent output, hidden-folder discovery, and worktree commits
- REQ-efd846b0@5 (request, completed): Handle paged MCP context responses in integration tests
- SPEC-2cdeee1f@6 (spec, completed): Read oversized context brief pages in the native MCP test
- SPEC-73b976c9@5 (spec, completed): Document project file defaults and discover dot-prefixed folders in audits
- SPEC-b2bd63e7@16 (spec, completed): Route native queue intake and serve previous release assets safely
- SPEC-c4599cab@10 (spec, completed): Maintain Lattix docs from repository evidence


## 0.18.0 (2026-12-09)

### Commits

- 176737723485b7ae420cf92f5b238491b21f2f57: chore: record Contextory 0.17.0 VSIX checksum
- 31e667ed7195da87a56f51353edfdc534814f977: SPEC-41c35f68: Add storage diagnostics, disposable build output and verified retention \[generation 5\]
- f85cab9c67b33ef01741b00df320cf20e5498d8a: Merge MS-6d250b30 into REQ-8c68ff8f
- f6050c0e4bc058032aa9eaf2e1b844bdc233710e: Merge REQ-8c68ff8f into main
- 804efb3bc527b340a7c9108d0992d20b5a9f8b2f: SPEC-41d97dc9: Finalize a published release and clean its local outputs \[generation 1\]
- f436664ff7c3918b92200d13b871cdcf077b7d42: Merge MS-9302624d into REQ-cb60c934
- afd21d3e2a07455f512cf2c2baafd99242e0b091: Merge REQ-cb60c934 into main
- 51c5569a73f41a1ee60eeb5a0754e62697633045: SPEC-2cd6310c: Document requests in isolation and offer scoped next work \[generation 3\]
- eeb72602b2e2df60fa55423643cb1b26ffe6d15f: Merge MS-d714f40f into REQ-9d860ac2
- 1a8bf5aa4430b1b242a3625c114648920c045d54: Merge REQ-9d860ac2 into main
- fde222a1caef26834b2f042bfeb4c4612bd2ede2: docs: prepare Contextory 0.18.0 release

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-5aba25f2@1 (decision, active): Separate prompt intake and optional companion lookup
- DEC-90da911f@1 (decision, active): Use reported storage candidates and verify artifact provenance before cleanup
- DEC-946ba7e7@1 (decision, active): Run verified cleanup on the release workstation
- ISS-36b1b776@1 (finding, resolved): Run profiles and versioned packages accumulated in ignored paths
- KCH-027796e5@2 (knowledge_change, auto_approved): revise: Open and manage local release files
- KCH-4af873dc@2 (knowledge_change, auto_approved): revise: Sidebar connection rendering and actions
- KCH-506a5a03@2 (knowledge_change, auto_approved): revise: Extension package metadata
- KCH-518070a8@2 (knowledge_change, auto_approved): revise: Workspace tools in reusable editor tabs
- KCH-56e65424@2 (knowledge_change, auto_approved): revise: Automatic editor service recovery and independent recipe validation
- KCH-5cf6ee46@2 (knowledge_change, auto_approved): revise: Automatic editor service recovery and independent recipe validation
- KCH-638ef7f4@2 (knowledge_change, auto_approved): revise: Authenticated service transport and scoped dispatch
- KCH-65c55d90@2 (knowledge_change, auto_approved): revise: Navigate Help guides and search the command reference
- KCH-7d5dbf04@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-8a348a35@2 (knowledge_change, auto_approved): revise: Multi-folder editor services and project-scoped navigation
- KCH-a362d51a@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-ab8cf3d1@2 (knowledge_change, auto_approved): revise: Extension package metadata
- KCH-b3806bdb@2 (knowledge_change, auto_approved): revise: Browse bundled Contextory Help and available agent capabilities
- KCH-ba0db6f7@2 (knowledge_change, auto_approved): revise: Brazilian Portuguese runtime message catalog
- KCH-befbbbdc@2 (knowledge_change, auto_approved): revise: Human review and Git-governed request completion
- KCH-d375cd92@2 (knowledge_change, auto_approved): revise: Automatic editor service recovery and independent recipe validation
- KCH-d8539ea9@2 (knowledge_change, auto_approved): revise: Workspace independent qualification recipes
- KCH-dff19105@2 (knowledge_change, auto_approved): revise: Browse bundled Contextory Help and available agent capabilities
- KCH-e5fefe6c@2 (knowledge_change, auto_approved): revise: Focused workspace console in sidebar and horizontal panel
- KCH-f25060ed@2 (knowledge_change, auto_approved): revise: Extension package metadata
- KN-02832820@7 (knowledge, observed): Audited automatic approval of implementation maintenance and conflicts
- KN-053f4a2f@9 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-060204e8@20 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-07312e93@16 (knowledge, policy_approved): Focused workspace console in sidebar and horizontal panel
- KN-0c4efc56@2 (knowledge, observed): Published package retention
- KN-14c2f9cd@12 (knowledge, observed): Project-scoped managed hook recovery
- KN-157f7351@4 (knowledge, observed): Request and milestone Git lifecycle
- KN-18a8306b@10 (knowledge, observed): Native approval decision policy
- KN-20f55f67@6 (knowledge, observed): Locked package metadata
- KN-2a8cccd9@16 (knowledge, policy_approved): Extension package metadata
- KN-2cde575f@9 (knowledge, observed): Contextory follows English or Brazilian Portuguese editor language
- KN-2d08b05c@4 (knowledge, observed): Service-owned hook repair and retained results
- KN-2d6ce110@14 (knowledge, policy_approved): Sidebar connection rendering and actions
- KN-2e0a3855@2 (knowledge, observed): Published release verification
- KN-2f3a7207@6 (knowledge, policy_approved): Open and manage local release files
- KN-342ebc2c@4 (knowledge, observed): Audited criterion waivers and truthful completion
- KN-347e0de1@6 (knowledge, policy_approved): Browse bundled Contextory Help and available agent capabilities
- KN-3a2034ea@1 (knowledge, observed): Local release completion verifies publication and cleans generated output
- KN-3c7491b5@1 (knowledge, observed): Project disk measurement
- KN-3d9c6b50@13 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-411757ef@13 (knowledge, observed): Shared native and headless project workflow guidance
- KN-44d4ab8a@6 (knowledge, observed): Native connection qualification documentation
- KN-4b871155@15 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-55b13738@7 (knowledge, observed): Independent documentation and Carbon runtime linked to project changes
- KN-5e22c767@2 (knowledge, observed): Generated output stays out of Git
- KN-6202b69f@22 (knowledge, policy_approved): Portable tool schemas and project scope
- KN-6492faee@1 (knowledge, observed): Durable project request intake
- KN-66e941b0@15 (knowledge, observed): Rebuild hooks from the selected project
- KN-67330941@9 (knowledge, observed): Current release overview and installation
- KN-6ba0d336@2 (knowledge, observed): Repeatable storage review
- KN-6d548c6a@8 (knowledge, observed): Version 0.11.0 package, release notes and publication qualification
- KN-71fd416e@11 (knowledge, observed): Within-spec recorded progress and provenance
- KN-79441e4a@14 (knowledge, policy_approved): Multi-folder editor services and project-scoped navigation
- KN-79bd55f9@12 (knowledge, observed): Native-agent footer retries gray connections
- KN-7b091862@9 (knowledge, observed): Automatic review snapshots without comments or implicit approval
- KN-7d9e9bf7@6 (knowledge, observed): Managed project changelog
- KN-84afac00@10 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-85f84837@13 (knowledge, observed): Project selector, ownership badges and cross-project branch navigation
- KN-8a572b8d@7 (knowledge, observed): Human source refresh without implicit knowledge approval
- KN-9cb331fd@7 (knowledge, observed): Source-linked history for regression investigation
- KN-a37f3ea2@12 (knowledge, observed): Recoverable cross-project requests with independently verified local branches
- KN-a4b4c4b4@13 (knowledge, policy_approved): Brazilian Portuguese runtime message catalog
- KN-aa55407e@2 (knowledge, observed): Plan and implement tracked work with separate portable skills
- KN-ab44fdf4@5 (knowledge, policy_approved): Navigate Help guides and search the command reference
- KN-ab4f7e14@2 (knowledge, observed): Source-owned interface localization and language guidance
- KN-ad8c24fe@3 (knowledge, observed): Portable project documentation workflow
- KN-aecdbe22@5 (knowledge, observed): Canonical bilingual documentation corpus
- KN-aeece84e@2 (knowledge, observed): Documentation and Carbon provenance manifest
- KN-b65188ed@12 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-bb8b1335@5 (knowledge, observed): Exact-session approval continuation and auto-approval hints
- KN-bb9f9beb@13 (knowledge, observed): Project-owned application and tool dispatch
- KN-bc4d1927@7 (knowledge, observed): Owned native provider registration and setup guidance
- KN-bd31c018@10 (knowledge, observed): New agent-authored UI content uses the project editor language
- KN-beae20ae@5 (knowledge, observed): New specifications retrieve relevant explanations before record linking
- KN-bf321cfd@11 (knowledge, observed): Plain-language approval and requested changes
- KN-cbcd54c3@9 (knowledge, observed): Catalog pending-only query before pagination
- KN-d0bb2583@14 (knowledge, policy_approved): Authenticated service transport and scoped dispatch
- KN-d42a6f6a@10 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-d680aa6c@1 (knowledge, observed): Scoped pickup of independently submitted requests
- KN-d9a7e2ef@4 (knowledge, observed): Native provider approval capabilities
- KN-daf148c0@14 (knowledge, observed): Native connection setup feedback
- KN-dba05cbb@11 (knowledge, observed): Runtime version and shared model contracts
- KN-dc553876@1 (knowledge, observed): Request queue in the Agents editor
- KN-dd938bd3@14 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-dfeb1d86@1 (knowledge, observed): Optional read-only Lattix project context
- KN-e0cb1ae9@5 (knowledge, observed): Owner-scoped approval gate and feedback revision loop
- KN-e58031b2@19 (knowledge, policy_approved): Automatic editor service recovery and independent recipe validation
- KN-e63e7f8e@3 (knowledge, observed): Version 0.7.0 package qualification
- KN-e7fc261e@9 (knowledge, observed): Explicit project scope preserves independent ownership and native roles
- KN-eb29cdfa@3 (knowledge, observed): Headless CLI and explicit project selection
- KN-ed5920b1@8 (knowledge, policy_approved): Workspace independent qualification recipes
- KN-eeee8127@4 (knowledge, observed): Native chat approval question and free-text review
- KN-f8ecedcd@10 (knowledge, policy_approved): Workspace tools in reusable editor tabs
- KN-fbab4f4d@1 (knowledge, observed): Independent editor request drafting
- KN-fd09867e@10 (knowledge, observed): Visibility-independent background startup and readiness recovery
- OUT-2ff26bab@1 (outcome, submitted): Implemented independent project request intake and optional read-only Lattix context.
- OUT-8b370e3c@1 (outcome, submitted): The release routine now runs verified local artifact retention and generated build cleanup after publication.
- OUT-e0778da6@1 (outcome, submitted): Added repeatable storage audits, isolated build and smoke-test output, Git exclusions and verified release retention.
- REQ-8c68ff8f@5 (request, completed): Prevent build and validation artifacts from accumulating
- REQ-9d860ac2@5 (request, completed): Queue independently documented requests and connect optional Lattix
- REQ-cb60c934@5 (request, completed): Run local cleanup at the end of release-project
- SPEC-2cd6310c@7 (spec, completed): Document requests in isolation and offer scoped next work
- SPEC-41c35f68@12 (spec, completed): Add storage diagnostics, disposable build output and verified retention
- SPEC-41d97dc9@4 (spec, completed): Finalize a published release and clean its local outputs


## 0.17.0 (2026-12-09)

### Commits

- 85208c6dc811c39077880adcb726a52cf718109d: chore: record Contextory 0.16.0 VSIX checksum
- 9ef2f0a23c43fe4460a59788e50ecaa7d6a1af9b: SPEC-f8751e85: Send a project-scoped prompt to Codex, Claude Code and IBM Bob \[generation 5\]
- 9d932eefdde122d2d8a8d9b344232cdb05e85ee7: Merge MS-b47f3cba into REQ-7167c569
- f64fb9eea7074dee5997345f9b9344b581a9658b: Merge REQ-7167c569 into main
- 798c252867de4cd6cc8faa1326ab7b77b4356395: docs: prepare Contextory 0.17.0 release

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-3daaa603@1 (decision, active): Use provider-owned conversations inside the Agents tab
- ISS-5fb88e58@1 (finding, deferred): Bob Shell requires its own sign-in for a model turn
- KN-053f4a2f@8 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-060204e8@17 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-07312e93@15 (knowledge, policy_approved): Focused workspace console in sidebar and horizontal panel
- KN-0b720aa8@10 (knowledge, observed): Native connection user guidance
- KN-14c2f9cd@9 (knowledge, observed): Project-scoped managed hook recovery
- KN-17b55d4f@6 (knowledge, observed): Project agent approval policy switch
- KN-26b91bb9@1 (knowledge, observed): Agent executable discovery
- KN-28afc132@4 (knowledge, observed): 0.5.1 IBM Bob package qualification
- KN-2a8cccd9@13 (knowledge, policy_approved): Extension package metadata
- KN-2cde575f@8 (knowledge, observed): Contextory follows English or Brazilian Portuguese editor language
- KN-2d6ce110@13 (knowledge, policy_approved): Sidebar connection rendering and actions
- KN-2f368442@3 (knowledge, observed): Responsive Contextory editor tool layouts
- KN-2f3a7207@5 (knowledge, policy_approved): Open and manage local release files
- KN-342ebc2c@3 (knowledge, observed): Audited criterion waivers and truthful completion
- KN-347e0de1@4 (knowledge, policy_approved): Browse bundled Contextory Help and available agent capabilities
- KN-391f8bdf@1 (knowledge, observed): Owned agent stdio transport
- KN-3d9c6b50@10 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-4b871155@13 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-54e12752@1 (knowledge, observed): Bind agent prompts and permission decisions to a project and conversation
- KN-63e3ce90@3 (knowledge, observed): Version 0.7.0 extracted VS Code qualification
- KN-66e941b0@12 (knowledge, observed): Rebuild hooks from the selected project
- KN-6d548c6a@7 (knowledge, observed): Version 0.11.0 package, release notes and publication qualification
- KN-7063a5e9@3 (knowledge, observed): Reconcile managed hooks when a workspace changes location
- KN-707ace6c@2 (knowledge, observed): Recover a saved Codex chat after a verified project move
- KN-71fd416e@9 (knowledge, observed): Within-spec recorded progress and provenance
- KN-77e7df33@8 (knowledge, observed): Project explanations in Documentation with contextual entry points
- KN-787dd5ed@8 (knowledge, observed): Native hook reload is distinct from service health and managed-file repair
- KN-79441e4a@13 (knowledge, policy_approved): Multi-folder editor services and project-scoped navigation
- KN-79bd55f9@11 (knowledge, observed): Native-agent footer retries gray connections
- KN-7e00cd43@6 (knowledge, policy_approved): Editor tool registry
- KN-8028a73d@5 (knowledge, observed): Repair or review invalid check settings
- KN-803cc5e9@9 (knowledge, observed): Review notification navigation is confined to the workspace console
- KN-84afac00@9 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-85f84837@12 (knowledge, observed): Project selector, ownership badges and cross-project branch navigation
- KN-9a6d5517@6 (knowledge, observed): Later failed checks revoke earlier passing progress for their recipe
- KN-9d5c8c1b@1 (knowledge, observed): Prepare release notes in an agent conversation
- KN-a2fee8b0@3 (knowledge, observed): Isolated editor startup scenario launcher
- KN-a4b4c4b4@12 (knowledge, policy_approved): Brazilian Portuguese runtime message catalog
- KN-a5867748@1 (knowledge, observed): Agent conversation state and lifecycle
- KN-ab44fdf4@4 (knowledge, policy_approved): Navigate Help guides and search the command reference
- KN-ad405216@2 (knowledge, observed): Default extension contribution messages
- KN-aecdbe22@4 (knowledge, observed): Canonical bilingual documentation corpus
- KN-b084b3bc@3 (knowledge, observed): Version 0.7.0 extracted IBM Bob qualification
- KN-b4564b3f@1 (knowledge, observed): Start and continue a conversation in Agents
- KN-b65188ed@8 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-ba31325c@8 (knowledge, observed): Timeout-aware service diagnostics and usable panel work actions
- KN-bc4d1927@6 (knowledge, observed): Owned native provider registration and setup guidance
- KN-bd31c018@7 (knowledge, observed): New agent-authored UI content uses the project editor language
- KN-bf321cfd@10 (knowledge, observed): Plain-language approval and requested changes
- KN-c26043ab@4 (knowledge, observed): Background startup qualification entry point
- KN-c3298ff0@9 (knowledge, observed): Primary Approvals queue separate from Knowledge browsing
- KN-d0bf74d2@7 (knowledge, observed): Localized controls around unchanged historical project entries
- KN-d2cc8346@8 (knowledge, observed): Recoverable knowledge review with pending items first
- KN-d42a6f6a@8 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-daf148c0@11 (knowledge, observed): Native connection setup feedback
- KN-dd938bd3@10 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-e58031b2@16 (knowledge, policy_approved): Automatic editor service recovery and independent recipe validation
- KN-e7479217@2 (knowledge, observed): Preserve an editor project when its folder moves
- KN-e9a1c43e@8 (knowledge, observed): Delayed dashboard restores cannot change a settled project selection
- KN-eb763793@2 (knowledge, observed): Portuguese extension contribution messages
- KN-ebf11eac@3 (knowledge, observed): View version changes and open local release files
- KN-f6d011ed@4 (knowledge, observed): 0.5.1 VS Code package qualification
- KN-f8ecedcd@9 (knowledge, policy_approved): Workspace tools in reusable editor tabs
- KN-fca87b4c@3 (knowledge, observed): Check recipe auto-fix preserves configured command intent
- KN-fd09867e@9 (knowledge, observed): Visibility-independent background startup and readiness recovery
- KN-ff771f7c@9 (knowledge, observed): Collapsible optional baseline review
- OUT-e8a49b72@1 (outcome, submitted): Added an Agents editor tab for project-scoped Codex, Claude Code and IBM Bob conversations and an editable release preparation prompt from Versions & Releases.
- REQ-7167c569@5 (request, completed): Start project-scoped agent interactions from Contextory
- SPEC-f8751e85@10 (spec, completed): Send a project-scoped prompt to Codex, Claude Code and IBM Bob


## 0.16.0 (2026-12-09)

### Commits

- 07ea914b09b2f60a6346b34b8c070e50b5d73b66: chore: record Contextory 0.15.0 VSIX checksum
- ad6440fe3585979c8a8c91d64a372c446f0ee15b: SPEC-c568a982: Improve tool layouts and show release changes with version files \[generation 3\]
- b6524ac9bd03ac51344884d363f9d2f7eaac6ff6: Merge MS-cae62f6f into REQ-9422b132
- de6ee24f204498316f55e3681429796a3505c479: Merge REQ-9422b132 into main
- d54c7091e58250ca17513304b60a76fc56f58f73: SPEC-2aa59699: Group the Contextory Help guide list \[generation 1\]
- 212d6de4db318eccfc84eb46e66efd4eabceea7b: Merge MS-df3ebfb8 into REQ-cb28ee84
- bb780b5ee418fd359514ae98b69596fa7e081f79: Merge REQ-cb28ee84 into main
- 1229850b28b191d5440c3199d642627a49629262: docs: prepare Contextory 0.16.0 release

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-8f3ab1ef@1 (decision, active): Use the recorded release commit as the source of release notes
- ISS-355b6057@1 (finding, resolved): Generated documentation markup appeared in rendered release notes
- KCH-1282596a@2 (knowledge_change, auto_approved): revise: Editor tool registry
- KCH-2ef52ea8@2 (knowledge_change, auto_approved): revise: Brazilian Portuguese runtime message catalog
- KCH-321ca80f@2 (knowledge_change, auto_approved): revise: Open and manage local release files
- KCH-368c66f8@2 (knowledge_change, auto_approved): revise: Multi-folder editor services and project-scoped navigation
- KCH-38955fbf@2 (knowledge_change, auto_approved): revise: Multi-folder editor services and project-scoped navigation
- KCH-4d5451d7@2 (knowledge_change, auto_approved): revise: Human review and Git-governed request completion
- KCH-548ff76a@2 (knowledge_change, auto_approved): revise: Automatic editor service recovery and independent recipe validation
- KCH-5871ec96@2 (knowledge_change, auto_approved): revise: Open or reveal local release files
- KCH-6aecfbe2@2 (knowledge_change, auto_approved): revise: Browse bundled Contextory Help and available agent capabilities
- KCH-79639969@2 (knowledge_change, auto_approved): revise: Navigate Help guides and search the command reference
- KCH-7eb4b87f@2 (knowledge_change, auto_approved): revise: Workspace tools in reusable editor tabs
- KCH-7eef18d1@2 (knowledge_change, auto_approved): revise: Workspace tools in reusable editor tabs
- KCH-7f98b234@2 (knowledge_change, auto_approved): revise: Focused workspace console in sidebar and horizontal panel
- KCH-9ac70007@2 (knowledge_change, auto_approved): revise: Sidebar connection rendering and actions
- KCH-a5db4fbe@2 (knowledge_change, auto_approved): revise: Extension package metadata
- KCH-aa4f09e5@2 (knowledge_change, auto_approved): revise: Browse bundled Contextory Help and available agent capabilities
- KCH-bc7c6033@2 (knowledge_change, auto_approved): revise: Editor tool registry
- KCH-d7406762@2 (knowledge_change, auto_approved): revise: Focused workspace console in sidebar and horizontal panel
- KCH-da42c0f7@2 (knowledge_change, auto_approved): revise: Automatic editor service recovery and independent recipe validation
- KCH-e16aa95c@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-f2b028e6@2 (knowledge_change, auto_approved): revise: Human review and Git-governed request completion
- KCH-ff6d2689@2 (knowledge_change, auto_approved): revise: Sidebar connection rendering and actions
- KN-05a8d1c2@1 (knowledge, observed): Build the bundled Help directory
- KN-060204e8@15 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-07312e93@13 (knowledge, policy_approved): Focused workspace console in sidebar and horizontal panel
- KN-0b720aa8@9 (knowledge, observed): Native connection user guidance
- KN-17b55d4f@4 (knowledge, observed): Project agent approval policy switch
- KN-20f55f67@5 (knowledge, observed): Locked package metadata
- KN-2a8cccd9@12 (knowledge, policy_approved): Extension package metadata
- KN-2d6ce110@11 (knowledge, policy_approved): Sidebar connection rendering and actions
- KN-2f368442@1 (knowledge, observed): Responsive Contextory editor tool layouts
- KN-2f3a7207@4 (knowledge, policy_approved): Open and manage local release files
- KN-347e0de1@3 (knowledge, policy_approved): Browse bundled Contextory Help and available agent capabilities
- KN-3d9c6b50@8 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-44d4ab8a@4 (knowledge, observed): Native connection qualification documentation
- KN-6202b69f@19 (knowledge, policy_approved): Portable tool schemas and project scope
- KN-67330941@8 (knowledge, observed): Current release overview and installation
- KN-77e7df33@6 (knowledge, observed): Project explanations in Documentation with contextual entry points
- KN-79441e4a@12 (knowledge, policy_approved): Multi-folder editor services and project-scoped navigation
- KN-79bd55f9@9 (knowledge, observed): Native-agent footer retries gray connections
- KN-7d9e9bf7@5 (knowledge, observed): Managed project changelog
- KN-7e00cd43@5 (knowledge, policy_approved): Editor tool registry
- KN-803cc5e9@6 (knowledge, observed): Review notification navigation is confined to the workspace console
- KN-84afac00@7 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-8aabec0e@1 (knowledge, observed): Read release notes at the recorded Git commit
- KN-a4b4c4b4@11 (knowledge, policy_approved): Brazilian Portuguese runtime message catalog
- KN-ab44fdf4@2 (knowledge, policy_approved): Navigate Help guides and search the command reference
- KN-bc4d1927@4 (knowledge, observed): Owned native provider registration and setup guidance
- KN-bf321cfd@8 (knowledge, observed): Plain-language approval and requested changes
- KN-c131d930@3 (knowledge, observed): Project documentation presentation
- KN-c3298ff0@7 (knowledge, observed): Primary Approvals queue separate from Knowledge browsing
- KN-d0bf74d2@5 (knowledge, observed): Localized controls around unchanged historical project entries
- KN-d2cc8346@6 (knowledge, observed): Recoverable knowledge review with pending items first
- KN-dba05cbb@10 (knowledge, observed): Runtime version and shared model contracts
- KN-e58031b2@14 (knowledge, policy_approved): Automatic editor service recovery and independent recipe validation
- KN-ebf11eac@1 (knowledge, observed): View version changes and open local release files
- KN-f8ecedcd@7 (knowledge, policy_approved): Workspace tools in reusable editor tabs
- KN-fab5cebc@4 (knowledge, observed): Project knowledge review presentation
- KN-ff771f7c@7 (knowledge, observed): Collapsible optional baseline review
- OUT-968f7684@1 (outcome, submitted): Organized all bundled Help guides into seven expandable, localized topics.
- OUT-b8a76927@1 (outcome, submitted): Redesigned seven dedicated editor tools and combined Versions & Releases with tagged notes, exact commit changes, and matching local package actions.
- REQ-9422b132@5 (request, completed): Refine editor tool layouts and unify releases with version changes
- REQ-cb28ee84@5 (request, completed): Organize the bundled Help guides into topics
- SPEC-2aa59699@4 (spec, completed): Group the Contextory Help guide list
- SPEC-c568a982@7 (spec, completed): Improve tool layouts and show release changes with version files


## 0.15.0 (2026-12-09)

### Commits

- b7ca846cc95fd24f710caa389efe14c4eb8a68df: chore: record Contextory 0.14.0 VSIX checksum
- 6510d3bf068920a0bd006fde61c469a67a3719fe: SPEC-bcd7dee1: Recover Codex workspace trust and saved chats and add a Releases tab \[generation 3\]
- 558aa316268ad0a8aa11b759486af1c75c93bb56: Merge MS-5130f8a7 into REQ-fc45353e
- 6e4fc0ba29e9ddcf96155fda918cacce73d8a370: Merge REQ-fc45353e into main
- 8a6e138db583cab6fecd7d2fd18d22c2704a8c5c: docs: prepare Contextory 0.15.0 release
- fecb4feba2a3022d1f9ecb66ab6d438764f3e097: SPEC-e6f8621c: Plan and implement changes with separate portable skills and discoverable Help \[generation 1\]
- df917f7b3a8c932052787fe4dd49b525c9e90ce7: Merge MS-73b048a2 into REQ-39f3d21a
- ef4f535dded3f23985e0d35b30d879169abad094: Merge REQ-39f3d21a into main
- 5f18aedab5a16221fd82500be797bcfa8b5903bc: docs: qualify the Contextory 0.15.0 source audit

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-f204749b@1 (decision, active): Restore Codex folder trust and select the saved chat through native APIs
- ISS-0bdf5618@1 (finding, resolved): Codex folder trust and saved threads still used the original path
- KCH-c13df59c@2 (knowledge_change, auto_approved): revise: Workspace tools in reusable editor tabs
- KCH-c9b7d5f2@2 (knowledge_change, auto_approved): revise: Workspace tools in reusable editor tabs
- KN-03b14e11@6 (knowledge, observed): Patch 0.5.1 release notes
- KN-060204e8@13 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-07312e93@11 (knowledge, policy_approved): Focused workspace console in sidebar and horizontal panel
- KN-0b720aa8@8 (knowledge, observed): Native connection user guidance
- KN-14c2f9cd@7 (knowledge, observed): Project-scoped managed hook recovery
- KN-20f55f67@4 (knowledge, observed): Locked package metadata
- KN-28afc132@3 (knowledge, observed): 0.5.1 IBM Bob package qualification
- KN-2a8cccd9@11 (knowledge, policy_approved): Extension package metadata
- KN-2d08b05c@3 (knowledge, observed): Service-owned hook repair and retained results
- KN-2d6ce110@9 (knowledge, policy_approved): Sidebar connection rendering and actions
- KN-2f3a7207@1 (knowledge, observed): Open or reveal local release files
- KN-347e0de1@1 (knowledge, observed): Browse bundled Contextory Help and available agent capabilities
- KN-3f2dc92e@3 (knowledge, observed): Native stdio MCP proxy and service handshake
- KN-44d4ab8a@3 (knowledge, observed): Native connection qualification documentation
- KN-4b871155@11 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-525e8f49@4 (knowledge, observed): Exact-session native conversation recovery
- KN-58e45c09@3 (knowledge, observed): Native MCP startup readiness
- KN-6202b69f@18 (knowledge, policy_approved): Portable tool schemas and project scope
- KN-66e941b0@9 (knowledge, observed): Rebuild hooks from the selected project
- KN-67330941@7 (knowledge, observed): Current release overview and installation
- KN-707ace6c@1 (knowledge, observed): Recover a saved Codex chat after a verified project move
- KN-79441e4a@10 (knowledge, policy_approved): Multi-folder editor services and project-scoped navigation
- KN-79bd55f9@8 (knowledge, observed): Native-agent footer retries gray connections
- KN-7d9e9bf7@4 (knowledge, observed): Managed project changelog
- KN-7e00cd43@3 (knowledge, observed): Editor tool registry
- KN-a4b4c4b4@10 (knowledge, policy_approved): Brazilian Portuguese runtime message catalog
- KN-aa55407e@1 (knowledge, observed): Plan and implement tracked work with separate portable skills
- KN-b65188ed@7 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-bae604bf@3 (knowledge, observed): Automatic recovery when the native client starts before Contextory
- KN-bc4d1927@3 (knowledge, observed): Owned native provider registration and setup guidance
- KN-bd31c018@6 (knowledge, observed): New agent-authored UI content uses the project editor language
- KN-cbcd54c3@5 (knowledge, observed): Catalog pending-only query before pagination
- KN-cd597472@6 (knowledge, observed): Sidebar connection action regression coverage
- KN-d0bb2583@13 (knowledge, policy_approved): Authenticated service transport and scoped dispatch
- KN-daf148c0@8 (knowledge, observed): Native connection setup feedback
- KN-dba05cbb@9 (knowledge, observed): Runtime version and shared model contracts
- KN-dd938bd3@8 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-e58031b2@12 (knowledge, policy_approved): Automatic editor service recovery and independent recipe validation
- KN-f6d011ed@3 (knowledge, observed): 0.5.1 VS Code package qualification
- KN-f8ecedcd@5 (knowledge, policy_approved): Workspace tools in reusable editor tabs
- OUT-398e6b8e@1 (outcome, submitted): Added complementary planning and implementation skills plus a reusable offline product Help tab.
- OUT-5594bc05@1 (outcome, submitted): Verified Codex folder trust and same-chat recovery after a project move, and added the Releases file browser.
- REQ-39f3d21a@5 (request, completed): Add planning and implementation skills and an in-editor Help tab
- REQ-fc45353e@5 (request, completed): Keep Codex chats connected after moves and expose release files
- SPEC-bcd7dee1@8 (spec, completed): Recover Codex workspace trust and saved chats and add a Releases tab
- SPEC-e6f8621c@5 (spec, completed): Plan and implement changes with separate portable skills and discoverable Help


## 0.14.0 (2026-12-08)

### Commits

- bf3fca706f739826fc34d38ada2143937f77d421: docs: refresh 0.13.0 source audit
- d3cc822da72efcf57cdfbad9acd80cd6d996d467: chore: prepare Contextory 0.13.1
- 2c1ea38077e66f6ae2dc3483701e5626d9e7698c: chore: record Contextory 0.13.1 VSIX checksum
- 0ea6692c0b5155150d2aff4bfae3d4e311c7e60d: SPEC-fc96bee0: Dedicated tool tabs with responsive page layouts \[generation 3\]
- 94c9bda8e0df2f1a94d2514747b9abec99ef121f: Merge MS-14b5cd0a into REQ-c66277f1
- 4018cbeb5aed5e3a8bb76550b2fb5b4d882db703: Merge REQ-c66277f1 into main
- 2bb61ba5ef7dfdf8f71f313aac0f761e65effb95: SPEC-9644da90: Move editor projects without resetting storage or duplicating hooks \[generation 3\]
- 99a990b180a188b6bda52d3a54c380e81a23a46f: Merge MS-fa664c7d into REQ-78ec5dd0
- dff4e91d25277ae28cec856b559391869a56bdc4: Merge REQ-78ec5dd0 into main
- 46a94b6d33ed227e0dc6c72743f1ea67710d1e89: docs: prepare Contextory 0.14.0 release

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-8d5a7365@1 (decision, active): Use native editor tabs for workspace tools
- DEC-e8394595@1 (decision, active): Authenticate folder relocation while retaining editor storage
- ISS-ebce0027@1 (finding, resolved): Windows file watchers held the folder after editor detach
- ISS-f5ed9a39@1 (finding, resolved): Browser captures made passing UI checks stale
- KN-03b14e11@5 (knowledge, observed): Patch 0.5.1 release notes
- KN-053f4a2f@7 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-060204e8@11 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-07312e93@9 (knowledge, policy_approved): Focused workspace console in sidebar and horizontal panel
- KN-0b720aa8@6 (knowledge, observed): Native connection user guidance
- KN-14c2f9cd@6 (knowledge, observed): Project-scoped managed hook recovery
- KN-256312d9@4 (knowledge, observed): Large source files remain covered by independent verification
- KN-2a8cccd9@10 (knowledge, policy_approved): Extension package metadata
- KN-2cde575f@6 (knowledge, observed): Contextory follows English or Brazilian Portuguese editor language
- KN-2d6ce110@7 (knowledge, policy_approved): Sidebar connection rendering and actions
- KN-3d9c6b50@7 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-411757ef@10 (knowledge, observed): Shared native and headless project workflow guidance
- KN-4b871155@10 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-6202b69f@16 (knowledge, policy_approved): Portable tool schemas and project scope
- KN-66e941b0@8 (knowledge, observed): Rebuild hooks from the selected project
- KN-67330941@6 (knowledge, observed): Current release overview and installation
- KN-69f4cad3@5 (knowledge, observed): Versioned qualification record
- KN-6d548c6a@6 (knowledge, observed): Version 0.11.0 package, release notes and publication qualification
- KN-7063a5e9@1 (knowledge, observed): Reconcile managed hooks when a workspace changes location
- KN-71fd416e@7 (knowledge, observed): Within-spec recorded progress and provenance
- KN-77e7df33@5 (knowledge, observed): Project explanations in Documentation with contextual entry points
- KN-79441e4a@8 (knowledge, policy_approved): Multi-folder editor services and project-scoped navigation
- KN-79bd55f9@6 (knowledge, observed): Native-agent footer retries gray connections
- KN-7e00cd43@1 (knowledge, observed): Editor tool registry
- KN-84afac00@6 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-85f84837@8 (knowledge, observed): Project selector, ownership badges and cross-project branch navigation
- KN-8adaabd9@5 (knowledge, observed): Workspace membership and coordinated request routing
- KN-95fe96fe@7 (knowledge, policy_approved): Tracked implementation and catalog reports
- KN-a37f3ea2@10 (knowledge, observed): Recoverable cross-project requests with independently verified local branches
- KN-a4b4c4b4@8 (knowledge, policy_approved): Brazilian Portuguese runtime message catalog
- KN-b65188ed@6 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-bb9f9beb@11 (knowledge, observed): Project-owned application and tool dispatch
- KN-bf321cfd@7 (knowledge, observed): Plain-language approval and requested changes
- KN-c26043ab@3 (knowledge, observed): Background startup qualification entry point
- KN-c3298ff0@6 (knowledge, observed): Primary Approvals queue separate from Knowledge browsing
- KN-cd597472@5 (knowledge, observed): Sidebar connection action regression coverage
- KN-cdbd1f84@5 (knowledge, policy_approved): Recorded specification progress projection
- KN-d0bb2583@12 (knowledge, policy_approved): Authenticated service transport and scoped dispatch
- KN-d0bf74d2@4 (knowledge, observed): Localized controls around unchanged historical project entries
- KN-d42a6f6a@7 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-d7d960e6@1 (knowledge, observed): Editor project location and storage ownership
- KN-daf148c0@7 (knowledge, observed): Native connection setup feedback
- KN-dba05cbb@8 (knowledge, observed): Runtime version and shared model contracts
- KN-dd938bd3@6 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-e58031b2@10 (knowledge, policy_approved): Automatic editor service recovery and independent recipe validation
- KN-e7479217@1 (knowledge, observed): Preserve an editor project when its folder moves
- KN-e7fc261e@7 (knowledge, observed): Explicit project scope preserves independent ownership and native roles
- KN-e9a1c43e@6 (knowledge, observed): Delayed dashboard restores cannot change a settled project selection
- KN-ed5920b1@6 (knowledge, policy_approved): Workspace independent qualification recipes
- KN-f8ecedcd@1 (knowledge, observed): Workspace tools in reusable editor tabs
- KN-fd09867e@7 (knowledge, observed): Visibility-independent background startup and readiness recovery
- KN-ff771f7c@6 (knowledge, observed): Collapsible optional baseline review
- OUT-add8a087@1 (outcome, submitted): Six Contextory tools open in reusable editor tabs with responsive layouts.
- OUT-ed8806f0@1 (outcome, submitted): VS Code project folders can move while keeping their existing Contextory storage and valid managed hooks.
- REQ-78ec5dd0@5 (request, completed): Preserve Contextory projects across folder moves
- REQ-c66277f1@5 (request, completed): Open Contextory tools in editor tabs
- SPEC-9644da90@7 (spec, completed): Move editor projects without resetting storage or duplicating hooks
- SPEC-fc96bee0@7 (spec, completed): Dedicated tool tabs with responsive page layouts


## 0.13.1 (local preview)

- Synchronized the extension, lockfile, runtime and documentation versions.
- Refreshed the bilingual documentation and rebuilt the versioned VSIX from source.

## 0.13.0 (2026-12-07)

### Commits

- 269c6f4ba1bc1e5ce529ac11fea8a269d912a2e1: chore: qualify 0.12.0 documentation and VSIX
- b5e1878531401ff0e67cfbf90a662870e964f7ab: docs: sync Pages deployment metadata
- c893d3b2b85890714cb827023d004863158858e7: SPEC-e71585d9: Resume agents after approval
- 7d4078dd4c11ce9d92aeccad221c4e521881bdf7: Merge ms-65f2b78a into req-15b13491
- b290b6086b7f909fc75b74de69744339cf850d74: feat: add safe check repair and tracked workflow safeguards
- e7f3a774ae139921b29ca3b8b44563d99d38240c: SPEC-2ac004bc: Create and reconcile request and milestone Git branches with spec commits \[generation 6\]
- f0f4be9222d7091dc55cdc876a6a716a62dfd388: Merge MS-ba408db2 into REQ-15b13491
- 432ca7790d4a71b2f8a01877d8645acebcc5dc17: SPEC-b1beaf86: Add auditable criterion waivers and separate cancellation from completion \[generation 4\]
- 788cd12583adde403c35522421c6a52ad1e6b818: Merge MS-46a16f69 into REQ-15b13491
- 97937088aa75184a7eb2d0912f276d713d00ab7b: SPEC-2ac004bc: Create and reconcile request and milestone Git branches with spec commits \[generation 8\]
- 1b982d180471eaef241db7c1fba03d42215ae69d: Merge MS-ba408db2 into REQ-15b13491
- 74b1c1f9922933c421ae6de625dc672644b55e34: SPEC-e71585d9: Resume the originating agent after approval and report auto-approval \[generation 4\]
- 16c13709a6dff1969945e7ef52fb2e1e60544ca1: Merge MS-65f2b78a into REQ-15b13491
- 2abcb8e348c49ac6f43da2480ab77eddfcfec7eb: Merge REQ-15b13491 into main

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-f1104827@1 (decision, active): Recover exact existing milestone merges without moving refs
- ISS-cd041be0@1 (finding, resolved): Previously merged milestone sync failed without stored Git metadata
- KCH-0b1f017e@2 (knowledge_change, auto_approved): revise: Authenticated service transport and scoped dispatch
- KCH-250f6a4c@2 (knowledge_change, approved): revise: Human review by default with explicit agent delegation
- KCH-260c28d7@2 (knowledge_change, auto_approved): revise: Conversation-scoped review response queue
- KCH-29fcf9e1@2 (knowledge_change, auto_approved): revise: Tracked implementation and catalog reports
- KCH-2ffee461@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-39121458@2 (knowledge_change, auto_approved): revise: Shared native and headless project workflow guidance
- KCH-41d2030d@2 (knowledge_change, auto_approved): revise: Workspace independent qualification recipes
- KCH-4e6ad048@2 (knowledge_change, auto_approved): revise: Request and milestone Git workflow
- KCH-56fec5f4@2 (knowledge_change, auto_approved): revise: Human review and Git-governed request completion
- KCH-5bda45c5@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-6cef478e@2 (knowledge_change, auto_approved): revise: Brazilian Portuguese runtime message catalog
- KCH-834444fb@2 (knowledge_change, auto_approved): revise: Workspace independent qualification recipes
- KCH-85438435@2 (knowledge_change, auto_approved): revise: Brazilian Portuguese runtime message catalog
- KCH-8d34ecc1@2 (knowledge_change, auto_approved): revise: Brazilian Portuguese runtime message catalog
- KCH-9494d74a@2 (knowledge_change, auto_approved): revise: Native lifecycle hook launcher
- KCH-982b367a@2 (knowledge_change, auto_approved): revise: Recorded specification progress projection
- KCH-9c694188@2 (knowledge_change, auto_approved): revise: Project-owned application and tool dispatch
- KCH-a7a90165@2 (knowledge_change, auto_approved): revise: Authenticated service transport and scoped dispatch
- KCH-aafc32d0@2 (knowledge_change, auto_approved): revise: Automatic editor service recovery and independent recipe validation
- KCH-adc8d54f@2 (knowledge_change, auto_approved): revise: Human review and Git-governed request completion
- KCH-b4ef8ce4@2 (knowledge_change, auto_approved): revise: Native approval decision policy
- KCH-b794bc02@2 (knowledge_change, auto_approved): revise: Extension package metadata
- KCH-bdc157dc@2 (knowledge_change, auto_approved): revise: Project-owned tracked workflow lifecycle
- KCH-c1d45a2a@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-c953fd96@2 (knowledge_change, auto_approved): revise: Request and milestone Git workflow
- KCH-cfb55f87@2 (knowledge_change, auto_approved): revise: Sidebar connection rendering and actions
- KCH-d4ee3108@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-e2d22f02@2 (knowledge_change, auto_approved): revise: Extension package metadata
- KCH-e98b8edc@2 (knowledge_change, auto_approved): revise: Focused workspace console in sidebar and horizontal panel
- KCH-f5e939a3@2 (knowledge_change, auto_approved): revise: Multi-folder editor services and project-scoped navigation
- KCH-f6575876@2 (knowledge_change, auto_approved): revise: Human review and Git-governed request completion
- KN-02832820@4 (knowledge, observed): Audited automatic approval of implementation maintenance and conflicts
- KN-03b14e11@4 (knowledge, observed): Patch 0.5.1 release notes
- KN-053f4a2f@6 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-060204e8@9 (knowledge, policy_approved): Human review and Git-governed request completion
- KN-07312e93@7 (knowledge, policy_approved): Focused workspace console in sidebar and horizontal panel
- KN-0b720aa8@5 (knowledge, observed): Native connection user guidance
- KN-12a7fd3e@3 (knowledge, observed): Bounded native hook metadata and answer extraction
- KN-14c2f9cd@5 (knowledge, observed): Project-scoped managed hook recovery
- KN-157f7351@3 (knowledge, observed): Request and milestone Git lifecycle
- KN-17b55d4f@3 (knowledge, observed): Project agent approval policy switch
- KN-18a8306b@8 (knowledge, observed): Native approval decision policy
- KN-1a2608c8@2 (knowledge, observed): Canonical Contextory workflow skill
- KN-20f55f67@3 (knowledge, observed): Locked package metadata
- KN-256312d9@3 (knowledge, observed): Large source files remain covered by independent verification
- KN-2a8cccd9@7 (knowledge, policy_approved): Extension package metadata
- KN-2cde575f@5 (knowledge, observed): Contextory follows English or Brazilian Portuguese editor language
- KN-2d6ce110@6 (knowledge, policy_approved): Sidebar connection rendering and actions
- KN-342ebc2c@1 (knowledge, observed): Audited criterion waivers and truthful completion
- KN-35acc3de@4 (knowledge, policy_approved): Project-owned tracked workflow lifecycle
- KN-3a434696@2 (knowledge, observed): Project documentation reader
- KN-3d9c6b50@6 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-411757ef@9 (knowledge, observed): Shared native and headless project workflow guidance
- KN-43f52b52@7 (knowledge, observed): Conversation-scoped review response queue
- KN-456a5f5a@2 (knowledge, observed): Isolated documentation runtime bridge
- KN-4b871155@9 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-4c82c869@3 (knowledge, observed): Correlated native approval decisions and durable audit
- KN-4e288e67@8 (knowledge, observed): Native lifecycle hook launcher
- KN-525e8f49@3 (knowledge, observed): Exact-session native conversation recovery
- KN-55b13738@4 (knowledge, observed): Independent documentation and Carbon runtime linked to project changes
- KN-59912fa7@1 (knowledge, observed): GitHub Pages deployment metadata
- KN-5b08dd27@2 (knowledge, observed): Check recipe validation and safe repair
- KN-6202b69f@14 (knowledge, policy_approved): Portable tool schemas and project scope
- KN-66e941b0@5 (knowledge, observed): Rebuild hooks from the selected project
- KN-67330941@5 (knowledge, observed): Current release overview and installation
- KN-69f4cad3@4 (knowledge, observed): Versioned qualification record
- KN-6d548c6a@5 (knowledge, observed): Version 0.11.0 package, release notes and publication qualification
- KN-71fd416e@6 (knowledge, observed): Within-spec recorded progress and provenance
- KN-77e7df33@4 (knowledge, observed): Project explanations in Documentation with contextual entry points
- KN-787dd5ed@5 (knowledge, observed): Native hook reload is distinct from service health and managed-file repair
- KN-79441e4a@6 (knowledge, policy_approved): Multi-folder editor services and project-scoped navigation
- KN-79bd55f9@5 (knowledge, observed): Native-agent footer retries gray connections
- KN-7b091862@7 (knowledge, observed): Automatic review snapshots without comments or implicit approval
- KN-7d9e9bf7@3 (knowledge, observed): Managed project changelog
- KN-8028a73d@3 (knowledge, observed): Repair or review invalid check settings
- KN-803cc5e9@5 (knowledge, observed): Review notification navigation is confined to the workspace console
- KN-84afac00@5 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-85279736@7 (knowledge, observed): Knowledge catalog review and source freshness
- KN-85f84837@6 (knowledge, observed): Project selector, ownership badges and cross-project branch navigation
- KN-8a572b8d@4 (knowledge, observed): Human source refresh without implicit knowledge approval
- KN-8adaabd9@4 (knowledge, observed): Workspace membership and coordinated request routing
- KN-91fdf5da@2 (knowledge, observed): Verified documentation resource packaging
- KN-937bb419@3 (knowledge, observed): Bounded native approval waiting
- KN-95fe96fe@6 (knowledge, policy_approved): Tracked implementation and catalog reports
- KN-9a6d5517@4 (knowledge, observed): Later failed checks revoke earlier passing progress for their recipe
- KN-9cb331fd@4 (knowledge, observed): Source-linked history for regression investigation
- KN-a2fee8b0@2 (knowledge, observed): Isolated editor startup scenario launcher
- KN-a37f3ea2@8 (knowledge, observed): Recoverable cross-project requests with independently verified local branches
- KN-a4b4c4b4@6 (knowledge, policy_approved): Brazilian Portuguese runtime message catalog
- KN-aecdbe22@3 (knowledge, observed): Canonical bilingual documentation corpus
- KN-b084b3bc@2 (knowledge, observed): Version 0.7.0 extracted IBM Bob qualification
- KN-b16ee319@2 (knowledge, observed): src/verification/workspace.ts
- KN-b65188ed@5 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-ba31325c@5 (knowledge, observed): Timeout-aware service diagnostics and usable panel work actions
- KN-ba376372@5 (knowledge, policy_approved): Request and milestone Git workflow
- KN-bb8b1335@3 (knowledge, observed): Exact-session approval continuation and auto-approval hints
- KN-bb9f9beb@10 (knowledge, observed): Project-owned application and tool dispatch
- KN-bd31c018@5 (knowledge, observed): New agent-authored UI content uses the project editor language
- KN-beae20ae@4 (knowledge, observed): New specifications retrieve relevant explanations before record linking
- KN-bf321cfd@6 (knowledge, observed): Plain-language approval and requested changes
- KN-c26043ab@2 (knowledge, observed): Background startup qualification entry point
- KN-c3298ff0@5 (knowledge, observed): Primary Approvals queue separate from Knowledge browsing
- KN-cbcd54c3@4 (knowledge, observed): Catalog pending-only query before pagination
- KN-cceeb3b9@3 (knowledge, observed): Repository-wide Git mutation lock
- KN-cd597472@4 (knowledge, observed): Sidebar connection action regression coverage
- KN-cdbd1f84@4 (knowledge, policy_approved): Recorded specification progress projection
- KN-d0bb2583@10 (knowledge, policy_approved): Authenticated service transport and scoped dispatch
- KN-d0bf74d2@3 (knowledge, observed): Localized controls around unchanged historical project entries
- KN-d2cc8346@5 (knowledge, observed): Recoverable knowledge review with pending items first
- KN-d2fadaeb@1 (knowledge, observed): Native hook and usage event contracts
- KN-d42a6f6a@6 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-d9a7e2ef@3 (knowledge, observed): Native provider approval capabilities
- KN-daf148c0@5 (knowledge, observed): Native connection setup feedback
- KN-dba05cbb@6 (knowledge, observed): Runtime version and shared model contracts
- KN-dd938bd3@5 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-e0cb1ae9@4 (knowledge, observed): Owner-scoped approval gate and feedback revision loop
- KN-e58031b2@7 (knowledge, policy_approved): Automatic editor service recovery and independent recipe validation
- KN-e7fc261e@6 (knowledge, observed): Explicit project scope preserves independent ownership and native roles
- KN-e9a1c43e@5 (knowledge, observed): Delayed dashboard restores cannot change a settled project selection
- KN-ed5920b1@4 (knowledge, policy_approved): Workspace independent qualification recipes
- KN-eeee8127@3 (knowledge, observed): Native chat approval question and free-text review
- KN-fb79a7d6@2 (knowledge, observed): Bundled documentation operations and guidance
- KN-fca87b4c@2 (knowledge, observed): Check recipe auto-fix preserves configured command intent
- KN-fd09867e@6 (knowledge, observed): Visibility-independent background startup and readiness recovery
- KN-ff771f7c@5 (knowledge, observed): Collapsible optional baseline review
- OUT-0ba38b77@1 (outcome, submitted): Updated Pages deployment metadata; the status connector now reports the live 0.12.0 site as deployed.
- OUT-1004e64e@1 (outcome, submitted): Verify auditable waivers and cancellation truthfulness; all criteria passed without needing a waiver.
- OUT-24dd4cf4@1 (outcome, submitted): Prevent recurring invalid check recipe configuration with actionable per-entry validation and opt-in conservative repair.
- OUT-2ab61981@1 (outcome, submitted): Verified recovery of historical lowercase merge subjects without changing refs.
- OUT-503cb3ac@1 (outcome, submitted): Safely recover missing milestone metadata from an exact existing merge without moving refs; document and verify the path.
- OUT-60b25df0@1 (outcome, submitted): Approval continuation and auto-approval status changes verified; the unobserved live human approval event is explicitly waived.
- OUT-636b085e@1 (outcome, submitted): Verify auditable waivers and cancellation truthfulness; all criteria passed without needing a waiver.
- OUT-6543e772@1 (outcome, submitted): Prevent recurring invalid check recipe configuration with actionable per-entry validation and opt-in conservative repair.
- OUT-7834bfd1@1 (outcome, submitted): Published Contextory 0.12.0 with verified VSIX/checksum assets and live bilingual documentation.
- OUT-ae9a44ff@1 (outcome, submitted): Published Contextory 0.12.0 with verified VSIX/checksum assets and live bilingual documentation.
- OUT-bb0507c7@1 (outcome, submitted): Prevent recurring invalid check recipe configuration with actionable per-entry validation and opt-in conservative repair.
- OUT-dd025a1a@1 (outcome, submitted): Implemented audited criterion waivers, truthful cancellation rollups and visible waiver reasons. The configured core and integration test recipe passed for all four acceptance criteria.
- OUT-f80ff664@1 (outcome, submitted): Prevent recurring invalid check recipe configuration with actionable per-entry validation and opt-in conservative repair.
- OUT-f9a3b27e@1 (outcome, submitted): Implemented the request and milestone Git lifecycle with exact branch and commit tracking, remote verification and readiness-gated merges. The configured core and integration test recipe passed for al
- REQ-15b13491@8 (request, completed): Git-governed tracked work, audited requirement waivers, and approval continuation
- REQ-a520d533@2 (request, completed): Release Contextory 0.12.0 with conversational approvals
- REQ-bf581587@2 (request, completed): Diagnose and safely auto-fix check settings
- REQ-e153791b@2 (request, completed): Correct stale Pages deployment metadata for Contextory 0.12.0
- SPEC-2ac004bc@23 (spec, completed): Create and reconcile request and milestone Git branches with spec commits
- SPEC-b1604fe8@7 (spec, completed): Version, package, commit and publish 0.12.0
- SPEC-b1beaf86@13 (spec, completed): Add auditable criterion waivers and separate cancellation from completion
- SPEC-df117f8e@4 (spec, completed): Record the live 0.12.0 Pages commit and verify status
- SPEC-e71585d9@13 (spec, completed_with_waivers): Resume the originating agent after approval and report auto-approval
- SPEC-f193044f@10 (spec, completed): Prevent recurring invalid check recipe configuration


## 0.12.0 (2026-11-30)

### Commits

- 61e4068351857d158e6e4a76b4ea7a5c4c46dc2b: chore: qualify 0.11.0 documentation and VSIX
- 7083c09d0a958f65def97cf731973f30554d924c: feat: add audited native approval workflows

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-38b8a610@1 (decision, active): Human review by default with explicit agent delegation
- DEC-9ab9e0d1@1 (decision, active): Publish a minor release with immutable assets and preserve the pinned documentation build
- ISS-3181b904@2 (finding, deferred): Release documentation workflow is blocked by the GitHub account billing lock
- KCH-011783a3@2 (knowledge_change, auto_approved): revise: Human review by default with explicit agent delegation
- KCH-172383a6@2 (knowledge_change, auto_approved): revise: Conversation-scoped review response queue
- KCH-184a8129@2 (knowledge_change, auto_approved): revise: Project-owned application and tool dispatch
- KCH-5757eeeb@2 (knowledge_change, auto_approved): revise: Knowledge catalog review and source freshness
- KCH-5df5c711@2 (knowledge_change, auto_approved): revise: Portable tool schemas and project scope
- KCH-d30437d1@2 (knowledge_change, auto_approved): revise: Native lifecycle hook launcher
- KCH-e1ae6307@2 (knowledge_change, auto_approved): revise: Authenticated service transport and scoped dispatch
- KCH-e8c35792@2 (knowledge_change, approved): revise: Process and outcome conflicts wait for human review before implementation
- KCH-ed009bb0@2 (knowledge_change, auto_approved): revise: Native approval decision policy
- KN-02832820@3 (knowledge, observed): Audited automatic approval of implementation maintenance and conflicts
- KN-03b14e11@2 (knowledge, observed): Patch 0.5.1 release notes
- KN-053f4a2f@3 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-060204e8@3 (knowledge, approved): Human review by default with explicit agent delegation
- KN-07312e93@3 (knowledge, observed): Focused workspace console in sidebar and horizontal panel
- KN-0b720aa8@2 (knowledge, observed): Native connection user guidance
- KN-12a7fd3e@2 (knowledge, observed): Bounded native hook metadata and answer extraction
- KN-14c2f9cd@3 (knowledge, observed): Project-scoped managed hook recovery
- KN-17b55d4f@2 (knowledge, observed): Project agent approval policy switch
- KN-18a8306b@5 (knowledge, observed): Native approval decision policy
- KN-20f55f67@2 (knowledge, observed): Locked package metadata
- KN-28afc132@2 (knowledge, observed): 0.5.1 IBM Bob package qualification
- KN-2a8cccd9@2 (knowledge, observed): Extension package metadata
- KN-2cde575f@3 (knowledge, observed): Contextory follows English or Brazilian Portuguese editor language
- KN-2d08b05c@2 (knowledge, observed): Service-owned hook repair and retained results
- KN-2d6ce110@3 (knowledge, observed): Sidebar connection rendering and actions
- KN-35acc3de@2 (knowledge, observed): Project-owned tracked workflow lifecycle
- KN-3d9c6b50@4 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-3f2dc92e@2 (knowledge, observed): Native stdio MCP proxy and service handshake
- KN-411757ef@3 (knowledge, observed): Shared native and headless project workflow guidance
- KN-43f52b52@4 (knowledge, observed): Conversation-scoped review response queue
- KN-44d4ab8a@2 (knowledge, observed): Native connection qualification documentation
- KN-4b4fb23d@2 (knowledge, observed): Version 0.6.0 release notes
- KN-4b871155@5 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-4c82c869@2 (knowledge, observed): Correlated native approval decisions and durable audit
- KN-4e288e67@5 (knowledge, observed): Native lifecycle hook launcher
- KN-525e8f49@2 (knowledge, observed): Exact-session native conversation recovery
- KN-55b13738@3 (knowledge, observed): Independent documentation and Carbon runtime linked to project changes
- KN-58e45c09@2 (knowledge, observed): Native MCP startup readiness
- KN-6202b69f@5 (knowledge, observed): Portable tool schemas and project scope
- KN-63e3ce90@2 (knowledge, observed): Version 0.7.0 extracted VS Code qualification
- KN-66e941b0@3 (knowledge, observed): Rebuild hooks from the selected project
- KN-67330941@2 (knowledge, observed): Current release overview and installation
- KN-69f4cad3@2 (knowledge, observed): Versioned qualification record
- KN-6a6ce93a@2 (knowledge, observed): Workspace isolation and coordination qualification
- KN-6d548c6a@2 (knowledge, observed): Version 0.11.0 package, release notes and publication qualification
- KN-71fd416e@3 (knowledge, observed): Within-spec recorded progress and provenance
- KN-77e7df33@3 (knowledge, observed): Project explanations in Documentation with contextual entry points
- KN-787dd5ed@3 (knowledge, observed): Native hook reload is distinct from service health and managed-file repair
- KN-79441e4a@3 (knowledge, observed): Multi-folder editor services and project-scoped navigation
- KN-79bd55f9@3 (knowledge, observed): Native-agent footer retries gray connections
- KN-7b091862@5 (knowledge, observed): Automatic review snapshots without comments or implicit approval
- KN-7d9e9bf7@2 (knowledge, observed): Managed project changelog
- KN-803cc5e9@3 (knowledge, observed): Review notification navigation is confined to the workspace console
- KN-84afac00@4 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-85279736@5 (knowledge, observed): Knowledge catalog review and source freshness
- KN-85f84837@3 (knowledge, observed): Project selector, ownership badges and cross-project branch navigation
- KN-8a572b8d@3 (knowledge, observed): Human source refresh without implicit knowledge approval
- KN-8adaabd9@2 (knowledge, observed): Workspace membership and coordinated request routing
- KN-937bb419@2 (knowledge, observed): Bounded native approval waiting
- KN-95fe96fe@2 (knowledge, observed): Tracked implementation and catalog reports
- KN-9a6d5517@3 (knowledge, observed): Later failed checks revoke earlier passing progress for their recipe
- KN-9cb331fd@3 (knowledge, observed): Source-linked history for regression investigation
- KN-a0ed7942@2 (knowledge, observed): Version 0.7.0 hook recovery release notes
- KN-a37f3ea2@3 (knowledge, observed): Recoverable cross-project requests with independently verified local branches
- KN-a4b4c4b4@2 (knowledge, observed): Brazilian Portuguese runtime message catalog
- KN-ad8c24fe@2 (knowledge, observed): Portable project documentation workflow
- KN-b65188ed@2 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-ba31325c@3 (knowledge, observed): Timeout-aware service diagnostics and usable panel work actions
- KN-bae604bf@2 (knowledge, observed): Automatic recovery when the native client starts before Contextory
- KN-bb9f9beb@5 (knowledge, observed): Project-owned application and tool dispatch
- KN-bc4d1927@2 (knowledge, observed): Owned native provider registration and setup guidance
- KN-bd31c018@3 (knowledge, observed): New agent-authored UI content uses the project editor language
- KN-beae20ae@3 (knowledge, observed): New specifications retrieve relevant explanations before record linking
- KN-bf321cfd@4 (knowledge, observed): Plain-language approval and requested changes
- KN-c131d930@2 (knowledge, observed): Project documentation presentation
- KN-c3298ff0@4 (knowledge, observed): Primary Approvals queue separate from Knowledge browsing
- KN-cbcd54c3@3 (knowledge, observed): Catalog pending-only query before pagination
- KN-cd597472@2 (knowledge, observed): Sidebar connection action regression coverage
- KN-cdbd1f84@2 (knowledge, observed): Recorded specification progress projection
- KN-d0bb2583@5 (knowledge, observed): Authenticated service transport and scoped dispatch
- KN-d0bf74d2@2 (knowledge, observed): Localized controls around unchanged historical project entries
- KN-d2cc8346@4 (knowledge, observed): Recoverable knowledge review with pending items first
- KN-d42a6f6a@3 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-d9a7e2ef@2 (knowledge, observed): Native provider approval capabilities
- KN-daf148c0@3 (knowledge, observed): Native connection setup feedback
- KN-dba05cbb@3 (knowledge, observed): Runtime version and shared model contracts
- KN-dd938bd3@3 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-e0cb1ae9@2 (knowledge, observed): Owner-scoped approval gate and feedback revision loop
- KN-e58031b2@3 (knowledge, observed): Automatic editor service recovery and independent recipe validation
- KN-e63e7f8e@2 (knowledge, observed): Version 0.7.0 package qualification
- KN-e7fc261e@3 (knowledge, observed): Explicit project scope preserves independent ownership and native roles
- KN-e9a1c43e@3 (knowledge, observed): Delayed dashboard restores cannot change a settled project selection
- KN-eb29cdfa@2 (knowledge, observed): Headless CLI and explicit project selection
- KN-eeee8127@2 (knowledge, observed): Native chat approval question and free-text review
- KN-f02b97a0@2 (knowledge, observed): Patch 0.5.1 package checksum
- KN-f5ad8faa@2 (knowledge, observed): Patch 0.5.1 package inspection
- KN-f6d011ed@2 (knowledge, observed): 0.5.1 VS Code package qualification
- KN-f976a9dd@2 (knowledge, observed): Bounded atomic file replacement
- KN-fab5cebc@3 (knowledge, observed): Project knowledge review presentation
- KN-fd09867e@3 (knowledge, observed): Visibility-independent background startup and readiness recovery
- KN-fd94848d@2 (knowledge, observed): Workspace selector and cross-project request UI qualification
- KN-ff771f7c@4 (knowledge, observed): Collapsible optional baseline review
- OUT-6ea6f1c1@1 (outcome, submitted): Released Contextory 0.11.0 with conversational approvals and collapsible optional baseline review. Rebuilt and verified the VSIX/checksum, committed and pushed main and the immutable tag, published ma
- OUT-91199707@1 (outcome, submitted): Implemented owner-scoped native approval questions with an audited Other-feedback revision loop, safe provider fallbacks, and delegated auto-approval policy.
- OUT-e1ee8b32@1 (outcome, submitted): Implemented owner-scoped native approval questions with an audited Other-feedback revision loop, safe provider fallbacks, and delegated auto-approval policy.
- REQ-993d8d6a@2 (request, completed): Native approval prompts, agent-scoped gating, and delegated auto-approval
- REQ-a520d533@1 (request, active): Release Contextory 0.12.0 with conversational approvals
- REQ-fc01e7dd@2 (request, completed): Release Contextory 0.11.0 with conversational approvals and collapsible optional review
- SPEC-2dae3395@4 (spec, completed): Collapse optional baselines and publish the verified minor release
- SPEC-6506c435@16 (spec, completed): Capture native user decisions and preserve auditable approval controls
- SPEC-b1604fe8@3 (spec, implementing): Version, package, commit and publish 0.12.0


## 0.11.0 (2026-11-28)

### Commits

- 2cce0c027a2d743e5620b22b533588b6cd3fadfa: chore: qualify 0.10.0 documentation and VSIX
- d38a5a1cd614e3cfa1ac819537eb5f3422e06297: feat: add conversational approval review and collapsible baselines

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-5458beb3@1 (decision, active): Separate automatic source snapshots from human decisions and keep replies conversation-bound
- DEC-8f8514bd@1 (decision, active): Version the new approval and localization capabilities as 0.10.0
- KCH-576e3ce3@2 (knowledge_change, auto_approved): revise: Audited conversation continuity and bilingual agent review guidance
- KCH-b286f8bc@2 (knowledge_change, auto_approved): revise: Automatic review snapshots without comments or implicit approval
- KN-053f4a2f@1 (knowledge, observed): Version 0.10.0 local package and source qualification
- KN-43f52b52@1 (knowledge, observed): Conversation-scoped review response queue
- KN-4b871155@2 (knowledge, observed): Audited conversation continuity and bilingual agent review guidance
- KN-525e8f49@1 (knowledge, observed): Exact-session native conversation recovery
- KN-7b091862@2 (knowledge, observed): Automatic review snapshots without comments or implicit approval
- KN-937bb419@1 (knowledge, observed): Bounded native approval waiting
- KN-bf321cfd@1 (knowledge, observed): Plain-language approval and requested changes
- OUT-9f4068f4@1 (outcome, submitted): Implemented automatic approval-source snapshots, plain-language review cards with comment-free decisions and requested changes, and exact-session review response delivery with native conversation reco
- OUT-b5bf0d26@1 (outcome, submitted): Bumped Contextory to 0.10.0, built and inspected the local VSIX/checksum, committed the selective approval/localization implementation and bilingual release documentation, and pushed verified clean ma
- REQ-8d907e3c@2 (request, completed): Simplify approvals and reconnect review to its originating conversation
- REQ-cfe42d87@2 (request, completed): Bump Contextory to 0.10.0, build VSIX, commit and push
- REQ-fc01e7dd@1 (request, active): Release Contextory 0.11.0 with conversational approvals and collapsible optional review
- SPEC-2dae3395@2 (spec, implementing): Collapse optional baselines and publish the verified minor release
- SPEC-6b6ed52a@5 (spec, completed): Version, package, commit and push the completed features
- SPEC-90d82e4d@5 (spec, completed): Automatic source freshness, conversational approval feedback and exact-session recovery


## 0.10.0 (2026-11-24)

### Commits

- e24e15a95eaa0d8fe5bc41b9aa1f1de3676568f3: chore: qualify 0.9.0 documentation and VSIX
- dd8c77e596767959d054b747a5371022ef8424eb: feat: enforce selective approval gates and localize the interface

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-8ba8db5c@1 (decision, active): Classify approval by effects on process and results, and retain every change
- DEC-fcdaece2@1 (decision, active): Use VS Code display language for controls and new record prose
- ISS-7c2834a4@1 (finding, resolved): Preserve the known pre-plugin Pages root and recover a timed-out push by observation
- ISS-bc9a14f1@2 (finding, resolved): Approval reminders neither gate tools nor distinguish compatible maintenance
- ISS-db327418@1 (finding, deferred): GitHub Actions billing lock persists for the release documentation workflow
- ISS-e0d5a558@1 (finding, resolved): Interface and agent record prose did not follow the editor language
- KN-02832820@1 (knowledge, observed): Audited automatic approval of implementation maintenance and conflicts
- KN-060204e8@1 (knowledge, observed): Process and outcome conflicts wait for human review before implementation
- KN-18a8306b@1 (knowledge, observed): Native approval decision policy
- KN-2cde575f@1 (knowledge, observed): Contextory follows English or Brazilian Portuguese editor language
- KN-4e288e67@1 (knowledge, observed): Native lifecycle hook launcher
- KN-4e41e253@1 (knowledge, observed): Localization coverage and substitution validation
- KN-84afac00@1 (knowledge, observed): Required review counts and visible agent auto-approval provenance
- KN-95fe96fe@1 (knowledge, observed): Tracked implementation and catalog reports
- KN-9cb331fd@1 (knowledge, observed): Source-linked history for regression investigation
- KN-a4b4c4b4@1 (knowledge, observed): Brazilian Portuguese runtime message catalog
- KN-ab4f7e14@1 (knowledge, observed): Source-owned interface localization and language guidance
- KN-ad405216@1 (knowledge, observed): Default extension contribution messages
- KN-af30d4ff@1 (knowledge, observed): Vendored documentation resources preserve exact upstream Git bytes
- KN-bd31c018@1 (knowledge, observed): New agent-authored UI content uses the project editor language
- KN-c3fce41d@1 (knowledge, observed): Localization message extraction
- KN-d0bf74d2@1 (knowledge, observed): Localized controls around unchanged historical project entries
- KN-d42a6f6a@1 (knowledge, observed): Version 0.9.0 release assembly and qualification
- KN-eb763793@1 (knowledge, observed): Portuguese extension contribution messages
- OUT-27acc54f@1 (outcome, submitted): Implemented English and Brazilian Portuguese localization following VS Code's display language, with English fallback and explicit project-language instructions for all new agent-authored UI prose. Pr
- OUT-411fd446@1 (outcome, submitted): Released Contextory 0.9.0: versioned VSIX/checksum published, main and immutable tag pushed, full bilingual documentation deployed and publicly verified.
- OUT-6bce13bd@1 (outcome, submitted): Implemented audited auto-approval for compatible maintenance and implementation conflicts, with real waiting for process/outcome reviews and indexed regression history.
- REQ-41287e45@3 (request, completed): Behavior-aware approvals, enforced waiting and regression traceability
- REQ-6f67cf4a@2 (request, completed): Release Contextory 0.9.0 with Approvals and independent project documentation
- REQ-bc42ebf2@2 (request, completed): Follow VS Code language in the interface and agent-authored entries
- REQ-cfe42d87@1 (request, active): Bump Contextory to 0.10.0, build VSIX, commit and push
- SPEC-3dca104e@5 (spec, completed): Publish the qualified Contextory 0.9.0 extension and documentation
- SPEC-6b6ed52a@3 (spec, implementing): Version, package, commit and push the completed features
- SPEC-814d3532@8 (spec, completed): Implement audited implementation auto-approval, waiting hooks and regression traceability
- SPEC-93bbafd9@7 (spec, completed): Localize the extension and propagate UI language to agents


## 0.9.0 (2026-11-23)

### Commits

- c49da721555aef703916e35fd1106179eab4b16f: chore: qualify 0.8.0 documentation and package checksum
- f01ab6db85fa402a2052d8ec42f2af7b71497f3b: test: bound independent qualification concurrency
- fa0c7219010c865a2dcbfc114729b6cbfd739f1a: fix: verify release history without downloading generated diffs
- 3831ffc687a2f524c4579bb67ab413d7bd179c53: feat: add dedicated approvals and bundled project documentation

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-10af3b33@1 (decision, active): Publish a minor release using immutable managed tag and separate qualification artifacts
- DEC-19979107@1 (decision, active): Ship independent project documentation as on-demand Contextory capability
- DEC-e930433f@1 (decision, active): Release 0.8.0 through managed versioning and immutable package assets
- DEC-fb475648@1 (decision, active): Keep source refresh separate from human approval
- ISS-355a3b31@2 (finding, resolved): Unbounded parallel qualification contends with local Git hooks and source workers
- ISS-4cba0496@1 (finding, resolved): Preserve all Carbon resources while excluding generated Python caches
- ISS-d71b3bfb@1 (finding, resolved): Stale source guards make approval appear inert without an inline recovery path
- ISS-e997df6c@1 (finding, deferred): GitHub Actions billing lock requires verified branch-based documentation deployment
- ISS-f322adb2@1 (finding, resolved): Large generated Pages diffs exceeded the publication verifier output buffer
- ISS-feaa6069@1 (finding, resolved): New specifications need relevant explanations before associations exist
- KN-2e0a3855@1 (knowledge, observed): Published release verification
- KN-3a434696@1 (knowledge, observed): Project documentation reader
- KN-456a5f5a@1 (knowledge, observed): Isolated documentation runtime bridge
- KN-55b13738@1 (knowledge, observed): Independent documentation and Carbon runtime linked to project changes
- KN-77e7df33@1 (knowledge, observed): Project explanations in Documentation with contextual entry points
- KN-85279736@1 (knowledge, observed): Knowledge catalog review and source freshness
- KN-8a572b8d@1 (knowledge, observed): Human source refresh without implicit knowledge approval
- KN-91fdf5da@1 (knowledge, observed): Verified documentation resource packaging
- KN-ad8c24fe@1 (knowledge, observed): Portable project documentation workflow
- KN-aeece84e@1 (knowledge, observed): Documentation and Carbon provenance manifest
- KN-b9c6303e@1 (knowledge, observed): Version 0.8.0 package checksum
- KN-beae20ae@1 (knowledge, observed): New specifications retrieve relevant explanations before record linking
- KN-c131d930@1 (knowledge, observed): Project documentation presentation
- KN-c3298ff0@1 (knowledge, observed): Primary Approvals queue separate from Knowledge browsing
- KN-cbcd54c3@1 (knowledge, observed): Catalog pending-only query before pagination
- KN-d2cc8346@1 (knowledge, observed): Recoverable knowledge review with pending items first
- KN-ed5920b1@1 (knowledge, observed): Workspace independent qualification recipes
- KN-fab5cebc@1 (knowledge, observed): Project knowledge review presentation
- KN-fb79a7d6@1 (knowledge, observed): Bundled documentation operations and guidance
- OUT-0c60d049@1 (outcome, submitted): Implemented recoverable human knowledge review with inline feedback, retained reasons and pending-first ordering across filtered pages; built a local fix VSIX.
- OUT-55da400d@1 (outcome, submitted): Released Contextory 0.8.0: committed and merged PR \#1, applied and published the managed annotated tag, built and qualified the exact final VSIX/checksum, pushed clean main and deployed verified bilin
- OUT-620ccd5b@1 (outcome, submitted): Implemented independent project documentation with bundled software-documentation/Carbon, source/change retrieval and responsive project UI.
- OUT-a5098670@1 (outcome, submitted): Added primary Approvals queue beside Work/Requests and separated Knowledge browsing.
- REQ-01b544c5@3 (request, active): Backlog: reference knowledge reuse and integrated project explanations
- REQ-3acdd56f@2 (request, completed): Separate pending approvals into a primary navigation tab
- REQ-6f67cf4a@1 (request, active): Release Contextory 0.9.0 with Approvals and independent project documentation
- REQ-8a41affa@2 (request, completed): Release Contextory 0.8.0
- REQ-acf7362f@2 (request, completed): Make knowledge review actionable and show pending items first
- REQ-d917534f@2 (request, completed): Embed portable project documentation with bundled Carbon guidance and runtime
- SPEC-3dca104e@2 (spec, implementing): Publish the qualified Contextory 0.9.0 extension and documentation
- SPEC-5be921a8@5 (spec, completed): Add primary Approvals tab and separate the knowledge browser
- SPEC-a39f227c@6 (spec, completed): Bundle documentation and Carbon, connect retrieval, maintenance and project UI
- SPEC-d5b72c6e@6 (spec, completed): Qualify and publish Contextory 0.8.0
- SPEC-f128b036@4 (spec, completed): Recover stale review and order pending knowledge first


## 0.8.0 (2026-11-23)

### Commits

- 295e455fb4c085d798a5d56b5a8388df7cbc9142: chore: record v0.7.0 package qualification
- a7f2d02d4483dad662b18faaaafb7493c874332d: docs: rewrite bilingual documentation with default Carbon layouts
- 1d2035e3a76b0c1b945f10d30808b6822f332f98: docs: record verified Pages deployment
- 63e0eee9f865626da3fb6d8e45b386d2f51adf09: docs: remove language chooser from site root
- 24ebfa922c3eea8cd974a1cc5671dbea1bc1cc4d: docs: record landing page deployment
- 80f3d9979182ff9db828363889c201d960f1d03f: feat: deliver resilient background connections and responsive work console
- 7ea7e8e5e9596633d11523b63f0f56a7cce03f43: Merge pull request \#1: resilient connections and responsive work console

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-7b89b856@1 (decision, active): Release additive hook recovery as 0.7.0 with immutable tag and verified assets
- DEC-845108e8@1 (decision, active): Show work movement with recorded evidence instead of completion-time estimates
- DEC-fb1276cc@1 (decision, active): Recover service connectivity without replaying operations or claiming control of native hook trust
- ISS-4bdf8ea7@1 (finding, resolved): Later startup readiness errors could remain idle until a view-triggered refresh
- ISS-542ba298@1 (finding, resolved): Recipe validation and lost event streams abort the editor connection without automatic recovery
- ISS-83e4e414@1 (finding, deferred): GitHub billing lock prevents the source documentation workflow from starting
- ISS-d872a061@1 (finding, resolved): Slow source requests were reported as unavailable service and the editor used a shorter tool budget than native MCP
- KN-07312e93@1 (knowledge, observed): Focused workspace console in sidebar and horizontal panel
- KN-256312d9@1 (knowledge, observed): Large source files remain covered by independent verification
- KN-3d9c6b50@1 (knowledge, observed): Persistent pending knowledge review attention and deduplicated editor alerts
- KN-403dd825@1 (knowledge, observed): Version 0.7.0 discovery and upgrade documentation
- KN-63e3ce90@1 (knowledge, observed): Version 0.7.0 extracted VS Code qualification
- KN-71fd416e@1 (knowledge, observed): Within-spec recorded progress and provenance
- KN-787dd5ed@1 (knowledge, observed): Native hook reload is distinct from service health and managed-file repair
- KN-803cc5e9@1 (knowledge, observed): Review notification navigation is confined to the workspace console
- KN-9a6d5517@1 (knowledge, observed): Later failed checks revoke earlier passing progress for their recipe
- KN-a0ed7942@1 (knowledge, observed): Version 0.7.0 hook recovery release notes
- KN-a2fee8b0@1 (knowledge, observed): Isolated editor startup scenario launcher
- KN-aecdbe22@1 (knowledge, observed): Canonical bilingual documentation corpus
- KN-b084b3bc@1 (knowledge, observed): Version 0.7.0 extracted IBM Bob qualification
- KN-b16ee319@1 (knowledge, observed): src/verification/workspace.ts
- KN-ba31325c@1 (knowledge, observed): Timeout-aware service diagnostics and usable panel work actions
- KN-c26043ab@1 (knowledge, observed): Background startup qualification entry point
- KN-cdbd1f84@1 (knowledge, observed): Recorded specification progress projection
- KN-e58031b2@1 (knowledge, observed): Automatic editor service recovery and independent recipe validation
- KN-e63e7f8e@1 (knowledge, observed): Version 0.7.0 package qualification
- KN-ecaa943d@1 (knowledge, observed): Connection-only retry supervisor
- KN-fbae0c2b@1 (knowledge, observed): Project release version adapters
- KN-fd09867e@1 (knowledge, observed): Visibility-independent background startup and readiness recovery
- OUT-040e5b52@1 (outcome, submitted): Complete source snapshots now stream every byte of large files and reject changes during reads. The corrected maintained extension was rebuilt and installed locally.
- OUT-27059df4@1 (outcome, submitted): Replaced the crowded tabbed interface with a responsive work console, added visible knowledge review attention and recorded within-spec progress, and fixed service recovery, recipe validation and time
- OUT-556074b7@1 (outcome, submitted): Released Contextory 0.7.0 with managed hook recovery. Committed and pushed feature/version/qualification changes, published the immutable annotated tag and matching VSIX/checksum, qualified the extrac
- OUT-7559b6aa@1 (outcome, submitted): Startup and readiness recovery run without opening Contextory, qualified by real automatic activation with Explorer visible.
- REQ-01b544c5@2 (request, active): Backlog: reference knowledge reuse and integrated project explanations
- REQ-2df55580@2 (request, completed): Start Contextory and native setup without opening the sidebar
- REQ-2fc0b255@2 (request, completed): Release Contextory 0.7.0 with managed hook recovery
- REQ-4020f3b8@2 (request, completed): Recover connections and redesign the Contextory work interface
- REQ-85d0bedb@2 (request, completed): Corrigir snapshots de fontes grandes e desbloquear a entrega PreVendas
- REQ-8a41affa@1 (request, active): Release Contextory 0.8.0
- SPEC-57d76984@8 (spec, completed): Hash integral de arquivos grandes sem carregar o arquivo inteiro
- SPEC-c43028b8@5 (spec, completed): Recover services and deliver a responsive work console with review alerts and evidence-based progress
- SPEC-d38608ef@4 (spec, completed): Publish the qualified hook recovery release
- SPEC-d5b72c6e@2 (spec, implementing): Qualify and publish Contextory 0.8.0
- SPEC-ed669f61@4 (spec, completed): Keep startup and readiness recovery independent of the Contextory view


## 0.7.0 (2026-11-21)

### Commits

- ebcdecdd95f25901408e739aa939c1e130acee82: chore: record v0.6.0 package qualification
- cd555b3115bfb13f576d8d5be049b682e9091dcf: feat: rebuild managed hooks from editor and MCP

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-1145efa5@1 (decision, active): Share hook-only recovery across editor and headless MCP without granting native trust
- ISS-611ea284@1 (finding, deferred): Codex drive-letter casing can select different saved hook approvals
- ISS-f4b960e5@1 (finding, resolved): Windows descriptor replacement can abort service startup
- KN-14c2f9cd@1 (knowledge, observed): Project-scoped managed hook recovery
- KN-2d08b05c@1 (knowledge, observed): Service-owned hook repair and retained results
- KN-66e941b0@1 (knowledge, observed): Rebuild hooks from the selected project
- KN-dd938bd3@1 (knowledge, observed): Hook repair preserves client trust and verifies observations separately
- KN-f976a9dd@1 (knowledge, observed): Bounded atomic file replacement
- OUT-48eaef2b@1 (outcome, submitted): Implemented project-scoped hook rebuild in the editor/sidebar and MCP with shared hook-only recovery, launcher restoration, retained operation results, trust/casing guidance and bounded Windows replac
- REQ-2fc0b255@1 (request, active): Release Contextory 0.7.0 with managed hook recovery
- REQ-627eef75@2 (request, completed): Rebuild project hooks from the editor and MCP
- SPEC-d38608ef@2 (spec, implementing): Publish the qualified hook recovery release
- SPEC-e7b20c6b@4 (spec, completed): Restore managed hooks safely through UI and MCP


## 0.6.0 (2026-11-18)

### Commits

- 4ee962dfa4c2d07787e9f1fc9bcf3ee353f0f3f5: chore: record v0.5.1 package qualification
- 5210f71de8221e0fe561063c21aaa96b8e324106: feat: isolate workspace projects and recover delayed native connections

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-3aec4632@1 (decision, active): Keep project-owned ledgers and coordinate requests through explicit workspace scope
- DEC-9b8ef025@1 (decision, active): Retry service readiness without restarting the native session
- ISS-4d3937bd@2 (finding, resolved): Guard delayed project replies and preserve exact coordinated creation input
- ISS-550bab11@2 (finding, deferred): Automated 0.5.1 documentation build blocked by GitHub billing lock
- ISS-87ef3664@1 (finding, resolved): Background native discovery stopped before a slow service became available
- ISS-b67944fb@1 (finding, resolved): Installed VS Code updater blocked isolated package test startup
- KN-03b14e11@1 (knowledge, observed): Patch 0.5.1 release notes
- KN-0e13e5ea@1 (knowledge, observed): Native readiness timing regression coverage
- KN-1b909a01@1 (knowledge, observed): Searchable documentation site configuration
- KN-20f55f67@1 (knowledge, observed): Locked package metadata
- KN-28afc132@1 (knowledge, observed): 0.5.1 IBM Bob package qualification
- KN-2a8cccd9@1 (knowledge, observed): Extension package metadata
- KN-35acc3de@1 (knowledge, observed): Project-owned tracked workflow lifecycle
- KN-3f2dc92e@1 (knowledge, observed): Native stdio MCP proxy and service handshake
- KN-411757ef@1 (knowledge, observed): Shared native and headless project workflow guidance
- KN-44d4ab8a@1 (knowledge, observed): Native connection qualification documentation
- KN-4b4fb23d@1 (knowledge, observed): Version 0.6.0 release notes
- KN-58e45c09@1 (knowledge, observed): Native MCP startup readiness
- KN-6202b69f@1 (knowledge, observed): Portable tool schemas and project scope
- KN-67330941@1 (knowledge, observed): Current release overview and installation
- KN-69f4cad3@1 (knowledge, observed): Versioned qualification record
- KN-6a6ce93a@1 (knowledge, observed): Workspace isolation and coordination qualification
- KN-79441e4a@1 (knowledge, observed): Multi-folder editor services and project-scoped navigation
- KN-7d9e9bf7@1 (knowledge, observed): Managed project changelog
- KN-85f84837@1 (knowledge, observed): Project selector, ownership badges and cross-project branch navigation
- KN-8adaabd9@1 (knowledge, observed): Workspace membership and coordinated request routing
- KN-a37f3ea2@1 (knowledge, observed): Recoverable cross-project requests with independently verified local branches
- KN-afd38931@1 (knowledge, observed): Documentation home page
- KN-b65188ed@1 (knowledge, observed): Version 0.6.0 documentation and upgrade guidance
- KN-bae604bf@1 (knowledge, observed): Automatic recovery when the native client starts before Contextory
- KN-bb9f9beb@1 (knowledge, observed): Project-owned application and tool dispatch
- KN-bc4d1927@1 (knowledge, observed): Owned native provider registration and setup guidance
- KN-d0bb2583@1 (knowledge, observed): Authenticated service transport and scoped dispatch
- KN-daf148c0@1 (knowledge, observed): Native connection setup feedback
- KN-dba05cbb@1 (knowledge, observed): Runtime version and shared model contracts
- KN-e096f0b4@1 (knowledge, observed): Disposable multi-root editor host qualification
- KN-e7fc261e@1 (knowledge, observed): Explicit project scope preserves independent ownership and native roles
- KN-e9a1c43e@1 (knowledge, observed): Delayed dashboard restores cannot change a settled project selection
- KN-eb29cdfa@1 (knowledge, observed): Headless CLI and explicit project selection
- KN-f02b97a0@1 (knowledge, observed): Patch 0.5.1 package checksum
- KN-f5ad8faa@1 (knowledge, observed): Patch 0.5.1 package inspection
- KN-f6d011ed@1 (knowledge, observed): 0.5.1 VS Code package qualification
- KN-fd94848d@1 (knowledge, observed): Workspace selector and cross-project request UI qualification
- OUT-8cc307f4@1 (outcome, submitted): Implemented isolated local multi-root workspace projects with explicit native routing, project selector/badges and recoverable cross-project request branches.
- OUT-da1431ae@1 (outcome, submitted): Native startup discovery now retries automatically for up to five minutes, with bounded foreground readiness and clearer setup feedback.
- OUT-dce1b739@1 (outcome, submitted): Contextory v0.5.1 committed, pushed and published with the qualified retry fix, matching VSIX/checksum and verified current documentation.
- OUT-f644a30d@1 (outcome, submitted): Prepared current guides, release notes and searchable site for Contextory 0.6.0.
- REQ-19acd150@2 (request, completed): Isolate projects in multi-root workspaces and coordinate cross-project requests
- REQ-4bdb42b2@2 (request, completed): Document and qualify Contextory 0.6.0 release
- REQ-c0b1f599@2 (request, completed): Keep native startup readiness retrying for five minutes
- REQ-fdba89b6@2 (request, completed): Release Contextory v0.5.1 with gray connection retry
- SPEC-0b8b95fc@6 (spec, completed): Support trusted local multi-root workspaces without merging project records
- SPEC-1cec3812@4 (spec, completed): Retry background readiness for five minutes with bounded calls
- SPEC-8d0c953f@4 (spec, completed): Publish qualified v0.5.1 package and release
- SPEC-9be47776@4 (spec, completed): Prepare current multi-project and native recovery release documentation


## 0.5.1 (2026-11-18)

### Commits

- 69f68317af7868f9efb3d873b30ce67d303c7422: fix: retry gray native-agent connections

### Project decisions, features and rules recorded in this interval

These ledger entries are associated by recording interval, not verified commit inclusion. Refer to their immutable revisions for provenance.

- DEC-25c900ca@1 (decision, active): Global Git-backed version controller with explicit durable release actions
- DEC-295b1850@1 (decision, active): Share portable instructions and contracts while isolating host adapters
- DEC-3b8769d0@1 (decision, active): Keep references in separate read-only source-analysis runtimes
- DEC-50083b65@1 (decision, active): Publish complete documentation through existing Pages branch
- DEC-5b642668@1 (decision, active): Publish additive capabilities as 0.5.0 while preserving 0.4.0
- DEC-5f60ee39@1 (decision, active): Apply progressive source exploration to the existing normalized graph
- DEC-76fda164@1 (decision, active): Share retrieval behavior while keeping host adapters thin
- DEC-81d1b365@1 (decision, active): Separate rebuildable graph projections from work records
- DEC-8e39cb64@1 (decision, active): Publish a patch release and preserve existing Pages history
- DEC-9742539f@1 (decision, active): Build complete Pages documentation from canonical Markdown
- DEC-c963fb8a@1 (decision, active): Recover native MCP connections and bound setup restarts
- DEC-eddc814b@1 (decision, active): Keep inferred observations separate from human-approved application definitions
- ISS-1c7354a8@1 (finding, resolved): Class context over-selected local variables and exhausted edge budget
- ISS-2cdaebb6@1 (finding, resolved): Hosted documentation workflow blocked before startup
- ISS-79fa0fc0@1 (finding, resolved): Gray configured footer agent removed connection setup when clicked
- ISS-7a121d8e@1 (finding, resolved): Preserve compact Panel navigation and viewport after explorer redesign
- ISS-86241727@1 (finding, resolved): Post-compaction hook dropped the agent reminder
- ISS-9082f9b4@2 (finding, deferred): Automatic documentation runner blocked by account billing; manual Pages publication succeeded
- ISS-9a6f402b@1 (finding, resolved): Imported relationships could outlive changed source
- ISS-9c62bcbc@1 (finding, resolved): A workspace inside an ignored parent repository appeared empty
- ISS-a33837e5@1 (finding, deferred): Hosted documentation Actions cannot start because the GitHub account is billing-locked
- ISS-ab865376@1 (finding, resolved): MCP discovery requires object-root input schemas
- ISS-ae1ee12b@1 (finding, resolved): Successful readiness cache survives workspace service shutdown
- ISS-b15474cd@1 (finding, deferred): Hosted automatic documentation workflow blocked by GitHub billing lock
- ISS-e0396878@1 (finding, resolved): Windows editor storage can exceed SQLite's normal path limit
- ISS-fa758e0a@1 (finding, resolved): Release observation and recovery must coalesce events and reconcile completed Git effects
- ISS-fac0364f@1 (finding, resolved): Generated KaTeX Unicode range blocked by publication scan
- ISS-faed74a2@1 (finding, resolved): Align regression fixtures with the new knowledge surface and public retrieval contract
- KN-0b720aa8@1 (knowledge, observed): Native connection user guidance
- KN-2d6ce110@1 (knowledge, observed): Sidebar connection rendering and actions
- KN-79bd55f9@1 (knowledge, observed): Native-agent footer retries gray connections
- KN-cd597472@1 (knowledge, observed): Sidebar connection action regression coverage
- OUT-1141f675@1 (outcome, submitted): Committed and pushed Contextory v0.5.0, created the immutable annotated tag, published the stable GitHub release with exact VSIX/checksum assets, and published/verified all27documentation pages. main 
- OUT-15cb5cbf@1 (outcome, submitted): Gray native-agent footer buttons now retry connection setup instead of disconnecting an existing waiting configuration. Green observed connections retain disconnect. Diagnosed the affected project's m
- OUT-1a7629a8@1 (outcome, submitted): Implemented persistent native source knowledge and validated project configuration.
- OUT-222cecf1@1 (outcome, submitted): Fixed stale native MCP readiness after project reopen, added explicit version/tool-contract mismatch diagnostics, separated current service MCP/hook observations from history, and delivered persisted 
- OUT-2a5e7c18@1 (outcome, submitted): Implemented isolated, persistent local reference codebases alongside the active workspace, with explicit per-call agent selection and Architecture navigation.
- OUT-2c801cc8@1 (outcome, submitted): Implemented project-wide version and release management independent of requests: automatic Git observation and exact per-version membership, global semantic intervals, current version and SemVer recom
- OUT-2ea5e2c1@1 (outcome, submitted): Published Contextory v0.3.0 with updated complete documentation, visual source exploration, verified VSIX/checksum assets and a live searchable Pages site from an orphan branch.
- OUT-47d19d7c@1 (outcome, submitted): Delivered Architecture navigation and bounded cached workspace orientation.
- OUT-4bc0d5b6@1 (outcome, submitted): Validated and documented the full six-stage local 0.3.0 implementation and distributable.
- OUT-4f3aa737@1 (outcome, submitted): Updated all Contextory agent instruction surfaces while preserving agent-agnostic behavior and thin host adapters.
- OUT-6f4c370f@1 (outcome, submitted): Implemented canonical portable skills, capability adapters and standalone CLI/MCP.
- OUT-771dbdff@1 (outcome, submitted): Published Contextory v0.3.1 as latest GitHub release with verified VSIX/SHA-256 and complete live documentation on the preserved orphan gh-pages branch.
- OUT-7ebef404@1 (outcome, submitted): Implemented coherent graph freshness, static contract links and optional Graphify import.
- OUT-89980238@1 (outcome, submitted): Committed and pushed isolated reference-codebase support and published Contextory v0.4.0 with verified VSIX/checksum assets and complete live documentation.
- OUT-929fbeec@1 (outcome, submitted): Implemented versioned project knowledge, human review, resumable migration and complete paginated documentation access.
- OUT-ac913f87@1 (outcome, submitted): Implemented definition-first task retrieval, project-memory linkage, source impact and relationship paths.
- OUT-ffb94e00@1 (outcome, submitted): Architecture and Code map now provide coordinated visual source exploration with bounded maps, understandable relationship semantics and direct navigation.
- REQ-17d86fd1@2 (request, completed): Analyze reference codebases alongside the current project
- REQ-1f8f26b8@2 (request, completed): Release Contextory v0.3.1 on GitHub
- REQ-51f339c5@2 (request, completed): Manage project-wide versions, commit changelogs and GitHub tags programmatically
- REQ-5fc5632c@2 (request, completed): Verify resumed Codex chats and reload newly installed workspace integrations
- REQ-66b98588@2 (request, completed): Synchronize agent instructions for codebase-aware information retrieval
- REQ-70858e00@2 (request, completed): Release Contextory v0.4.0 with isolated reference codebases
- REQ-8cc2df5c@3 (request, completed): Govern project knowledge, migration history and documentation access
- REQ-c51fae9d@3 (request, completed): Publish Contextory v0.3.0 with visual code exploration and full documentation
- REQ-cd9f8775@2 (request, completed): Complete codebase awareness and agent portability
- REQ-e99e4025@2 (request, completed): Release Contextory v0.5.0 with governed knowledge, project versions and native recovery
- REQ-fdba89b6@1 (request, active): Release Contextory v0.5.1 with gray connection retry
- REQ-fe40c5c6@2 (request, completed): Retry unobserved native connections from gray agent buttons
- SPEC-04afbcf9@5 (spec, completed): Maintain current relationships and import Graphify graphs
- SPEC-0863b3c7@4 (spec, completed): Publish validated v0.5.0 source, package and documentation
- SPEC-0bb5e79d@5 (spec, completed): Retrieve task context, source impact and relationship paths
- SPEC-0f5d6a9a@6 (spec, completed): Implement global Git-backed versions and release operations
- SPEC-28a17f45@4 (spec, completed): Make gray native-agent buttons retry without removing configuration
- SPEC-3115fc98@5 (spec, completed): Publish v0.3.0 documentation, release assets and Pages site
- SPEC-487a8f14@4 (spec, completed): Package, commit and publish isolated reference codebases
- SPEC-515ccb37@5 (spec, completed): Recover resumed native connections and offer one-time setup reload
- SPEC-5c35863d@4 (spec, completed): Publish v0.3.1 assets and documentation
- SPEC-61020633@5 (spec, completed): Index symbols, source structure and project configuration
- SPEC-7ab62c41@4 (spec, completed): Isolated local reference codebases across tools and Architecture
- SPEC-7af018d9@4 (spec, completed): Synchronize portable skills, workspace instructions and runtime guidance
- SPEC-8d0c953f@2 (spec, implementing): Publish qualified v0.5.1 package and release
- SPEC-b48bad9c@5 (spec, completed): Package portable skills and client-neutral execution
- SPEC-ccfd6f2d@4 (spec, completed): Make Architecture and Code map visual and navigable
- SPEC-d2fabd1c@5 (spec, completed): Expose architecture and freshness in the extension
- SPEC-db46ac99@7 (spec, completed): Implement governed catalog, migration agent and documentation access
- SPEC-dd0f9c36@4 (spec, completed): Evaluate and document the complete implementation


## Unreleased

## 0.5.0 ? 2026-11-18

- Recover reused native MCP connections across delayed workspace/service restarts without replaying mutations; diagnose same-version tool-contract mismatch and separate current MCP/hook observations from historical traffic.
- Offer a persisted setup Extension Host restart, with `prompt`, opt-in `automatic`, and `never` modes; add native connection diagnostics and restart commands. Qualify persisted-thread resume with the real Codex app-server and actual automatic restart in isolated VS Code.

- Add project-wide Git version observation, exact commit membership and Conventional Commit bump recommendations independent of requests or agents.
- Add journaled release plans, deterministic version/changelog adapters, dedicated commits and annotated tags, with separate verified tag publication and interrupted-operation recovery through UI, CLI and MCP.
- Expose retained global release history and semantic recording intervals for documentation; detect historical tag drift and preserve immutable membership.

- Add a versioned catalog for file responsibilities, rules/features with test links or gaps, and UI layout/interaction contracts. Human Knowledge review approves exact baselines and before/after changes or retirements; prior definitions and reasons remain in history and reports.
- Add source/test freshness and catalog completion accounting, with pending-proposal and stale-approved-definition blockers. Legacy projects without a catalog retain their existing completion behavior until enrollment.
- Deliver the portable `contextory-migrate` agent and resumable file-scan MCP tool for existing projects, with explicit inference/coverage limits and no automatic requirement approval.
- Expose paginated project documentation datasets through `contextory_project_export`, including current and historical definitions, decisions, source facts, relationships, check evidence, usage metadata and artifacts.
- Update shared native/headless instructions, advisory hooks, canonical skills and documentation.

## 0.4.0 — 2026-11-17

- Add persistent named local reference codebases with isolated source indexes and concurrent architecture/context/impact/path/search/flow analysis. Keep current-project defaults, work records and source files separate.
- Add Architecture reference selection, folder registration, detachment and scoped source/flow navigation; ignore responses from previous repository selections.
- Expose reference registration/listing and explicit source-tool selection through native/headless MCP and the CLI; update portable agent skills and user/developer guidance.

## 0.3.1 — 2026-11-16

- Publish ASCII-safe generated documentation JavaScript and pin the Pages deployment action to its release commit.
- Derive documentation source-link tags and live release-page verification from the package version.
- Refresh current installation links, site navigation and release documentation; repackage the extension as 0.3.1 with matching VSIX/checksum assets.

## 0.3.0 — 2026-11-16

- Add a persistent, rebuildable TS/JS and Python source graph with stable symbols, imports/calls/references/inheritance, test/document/config links, inferred literal message contracts and source provenance. Add validated `contextory.project.json` coverage and entry-point settings.
- Keep graph snapshots current through content/config hashes, AST reuse, background filesystem/Git refresh, deletion/rename cleanup and transactional Graphify import with source-hash invalidation.
- Retrieve ranked task context with project memory and explicit byte budgets. Add source/record impact, bounded relationship paths, architecture summaries and cached workspace orientation.
- Add a visual Architecture workbench with subsystem maps, scoped file/symbol navigation, breadcrumbs and Back, typed/directional neighborhoods, a coordinated inspector and a dependency matrix. Preserve cited source/record navigation and freshness/coverage notices.
- Improve Code map with a stable layered canvas, synchronized step list and inspector, direct connection highlighting, relationship filters, focused neighborhoods, zoom/pan/fit and keyboard navigation.
- Package canonical Agent Skills and references through capability-based Codex/Claude/Bob/generic adapters. Add generic MCP export and standalone CLI/stdio MCP without editor heartbeat or hook requirements.
- Synchronize agent guidance for task lookup, relationship navigation, source verification, graph freshness and missing capabilities. Share runtime instructions across native/headless MCP, workspace briefs and hook reminders; add project entry instructions and ownership-safe skill-only workspace sync with drift checks.
- Restore post-compaction agent reminders by returning the cached brief for that lifecycle event; verify session, prompt and post-compaction outputs across native adapters.
- Add retrieval/graph/freshness/import/migration/headless/client/UI regression coverage and a repeatable checkout evaluation. Preserve existing project records with additive schema 4.

- Publish the 0.3.0 VSIX and SHA-256 release assets. Update installation and upgrade guidance and provide the full searchable documentation on GitHub Pages from an orphan `gh-pages` branch, with reproducible builds and automatic deployment.

## 0.2.6 — 2026-11-13

- Detect installed Codex and Claude Code extensions and recognize the IBM Bob host. Prepare all detected agents at early startup, without opening Contextory, choosing a default, or starting a native session first; rescan when installed extensions change.
- Add a footer **Auto-connect** switch, command and `contextory.autoConnect` setting to pause automatic setup without removing existing bridges or project records. Default `contextory.startupAgent` to `auto`, retaining fixed/last-used modes and explicit workspace disconnects.
- Serialize provider configuration and isolate each provider's errors, so one conflicting configuration does not prevent another detected agent from being prepared.
- Advertise the complete MCP tool catalog before the workspace service is ready. Wait up to 15 seconds for service readiness through a read-only handshake, then execute the requested tool once; retain descriptor rotation support for existing native connections.
- Preserve native trust and session ownership. Codex and Claude expose no public command for Contextory to force MCP reload, so first-time setup or an already-running native session can still require approval or a native extension/session restart.

## 0.2.5 — 2026-11-13

- Adapt the movable Contextory view to a wide Panel: compact header/navigation, request grid and recent-activity columns, request list beside a spec inspector, bounded history and source-diagram scrolling, and pinned agent controls.
- Preserve selected specs, detail tabs, expanded milestones, drafts and independent scroll positions while resizing or switching layouts. Keep narrow views in the sidebar layout and follow the active theme.
- Display the workspace name in every view's header, with the full path on hover and ellipsis for long names.
- Prepare MCP/hooks at startup using the last agent used in the workspace, falling back to the last agent used elsewhere. Add `contextory.startupAgent` for a fixed provider or no automatic selection; preserve explicit workspace disconnects and start after workspace trust is granted.

## 0.2.4 — 2026-11-12

- Record native agent model metadata and Codex per-request token usage through hooks, with timestamps, session/turn IDs, request status, and optional spec attribution.
- Add a specification Usage tab, request/spec report summaries, and the read-only `contextory_usage_get` MCP tool.
- Keep missing counters unavailable, preserve retries and model changes, and leave ambiguous or unmatched sessions unassigned. Cached and reasoning counters remain subsets, and no billing or quota is inferred.
- Keep capture local and bounded, without reading transcripts, prompts, tool inputs, or tool results. Claude model-switch hooks require Claude Code 2.1.251+; Bob's documented hooks expose neither model nor token counts.

## 0.2.3 — 2026-11-12

- Rename the extension to **Contextory**, including its commands, settings, MCP tools, hooks, workflow skills, reports, documentation, and package identity.
- Add a request-card/context-network icon for the activity bar, sidebar header, and extension listing.
- Follow active VS Code themes immediately across sidebar, code-flow, and relationship views, including custom themes and both high-contrast modes. Keep request navigation and drafts intact during theme changes.
- Add public installation, daily workflow, agent-tool, troubleshooting, development, and release documentation, with repository metadata and downloadable VSIX/checksum assets.

The new identity is `contextory-local.contextory-workspace`. Disconnect builds installed under the former name before replacement. Their project data remains in the former storage and is not imported automatically.

## 0.2.2 — 2026-11-12

- Add spec progress bars to all open requests in Overview and remove its introductory heading.
- Pin compact native-agent controls to the sidebar footer.
- Open readable relationships in a dedicated workbench view, with titles, summaries, IDs, source references, directions, and rationale.
- Link related records back to their owning request/spec and explanation tab.

## 0.2.1 — 2026-11-12

- Add all open requests, three readable recent activities, full linked history, inline milestone/spec details, and descendant-aware request search.
- Export request-scoped implementation reports and completed-work changelogs.
- Add isolated Python AST calls and flow analysis, remembered source cursors, incoming calls, bounded expansion, and unsaved overlays.
- Return explicit completion instructions after an agent submits an outcome; roll completion/reopen state up through milestones and requests.

## 0.2.0 — 2026-11-12

- Replace the extension-owned chat/router with native Codex, Claude Code, and IBM Bob integration through MCP and advisory hooks.
- Introduce an isolated Node 24+ workspace service with SQLite records, immutable revisions, leases, dependencies, findings, decisions, evidence, outcomes, and independent checks.
- Add lexical and optional local vector/hybrid retrieval, explicit relationships, and bounded TypeScript/JavaScript source analysis.
- Remove obsolete routing/chat code, fixtures, and documentation. Git history retains the previous implementation.
