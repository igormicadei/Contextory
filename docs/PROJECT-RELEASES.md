<a id="prepare-apply-and-publish"></a>
<a id="global-changelog-and-documentation"></a>
<a id="cli-and-mcp-automation"></a>

<!-- Generated from .documentation/project.json; edit the bilingual corpus. -->

# Project versions and releases

<a id="automatic-observation"></a>

## Inspect repository-wide version history

Open Tools > Versions & Releases to browse versions for the whole repository. Select a version to see its exact Git commits, release metadata and matching local files. Natural-language notes come from docs/releases/<tag>.md or the matching section of the configured changelog, read from the recorded tag commit. If notes are missing, report that gap instead of presenting a commit list as release notes. The tagger timestamp and verified remote publication timestamp are separate events; unknown historical times remain unknown.

Click a local file to open it. Use its context menu to pick an editor, open it to the side, reveal it in File Explorer, open the folder in Windows Terminal, or copy the file or its path. Version history is also available through contextory_version_get. Local tag observation does not prove remote publication.

For a previous release, select Download from GitHub in the version details and choose the asset and destination. Contextory uses the GitHub CLI (gh) for the configured GitHub remote and the exact release tag. It checks the asset size and SHA-256 against the GitHub digest or the accompanying checksum. The save dialog starts in Downloads.

![Project versions and release details in the editor Panel.](../.documentation/assets/panel-versions.png)

Versions captured from the application.

<a id="prepare-apply-publish"></a>

## Prepare, apply and publish separately

1. Check out the configured release branch before preparing a plan: inspect proposed version, HEAD, changed version files and changelog. Preparation does not edit source.
2. Review repository-owned Lattix documentation only if this project has Lattix-specific source, configuration or behavior affected by this release. Update it for relevant changes and keep required locale pairs together. If that project has no canonical Lattix page, add one to its existing corpus or create docs/lattix.md and link it. Do not add Lattix documentation to unrelated projects. Align configured version files and lockfiles, release notes, changelog, package/release metadata, generated docs and current-version install/download links with the proposed version. Verify the final artifact against the exact release commit.
3. Write natural-language release notes from the exact commits between the verified release base and tag target. Lead with the user-visible result, group meaningful additions, improvements and fixes, and state breaking changes, migration steps and relevant limitations. Include only outcomes supported by those commits. Omit internal work unless it affects users. Keep branch names, commit lists, full hashes, ledger IDs and timestamps in release metadata, not in the notes.
4. If docs/releases/<tag>.md already exists, preserve it only when it contains the supplied release notes; the plan pins the page unchanged. If the summary does not match, reconcile the page before preparing. The planner never overwrites an existing release page.
5. Retain the branch, exact commit membership and parent hashes, base/head commits, annotated tag object, tagger timestamp and verified publication timestamp as release metadata. Show tag time separately from publication time; set the publication time only after verifying the exact remote tag. Never substitute a commit date or invent an unknown historical time.
6. When a reviewed documentation audit exists, preparation verifies its current fingerprint and records the fingerprint for the planned files. A stale audit blocks preparation.
7. With authorization for the release, apply the reviewed plan to create its version commit and annotated local tag. Resolve stale plans or unrelated dirty changes before applying.
8. Publish the exact tag as a separate action using the configured Git remote and authentication. Verify remote state. Local application alone does not publish extension packages, releases or the documentation site.
9. If an existing release tag disagrees with its record, reconcile only after confirming that the expected annotated tag object and commit match both the local tag and configured push remote. The operation appends an audited revision and never writes Git refs.
10. After an uncertain result, recover the owned operation with its original operation ID/input. Never force or replace an existing tag. Cancel only an untouched plan.

Inspect and prepare; use returned IDs/revisions for later actions

```powershell
node dist/contextory.mjs versions
node dist/contextory.mjs release-prepare minor --notes-file .artifacts/release-notes.md --operation prepare-unique-id
node dist/contextory.mjs release-reconcile REL-ID REV TAG-OBJECT COMMIT "Verified local and remote tag refs" --operation reconcile-unique-id
node dist/contextory.mjs versions REL-ID --offset 0 --limit 20
```

> Implementing software or rewriting documentation does not authorize releasing the repository. Release publication and a live editor installation remain separate user actions.

[Read the 0.21.0 release notes](https://igormicadei.github.io/Contextory/en/release-v0-21-0.html)

[Read the 0.19.5 release notes](https://igormicadei.github.io/Contextory/en/release-v0-19-5.html)

[Read the 0.19.4 release notes](https://igormicadei.github.io/Contextory/en/release-v0-19-4.html)

[Read the 0.19.3 release notes](releases/v0.19.3.md)

<a id="configuration"></a>

## Configure version adapters

contextory.release.json supports schemaVersion, initialVersion, tagPrefix, remote, optional branch, changelogPath and versionFiles. JSON adapters select key paths; text adapters use bounded prefix/suffix replacements. Use repository-relative ordinary files. Plans bind the exact source/configuration state and preserve unrelated changes.

Semantic records associated between release cutoffs remain interval associations, not proof they shipped in a commit. Release revisions and history remain exportable.

<a id="integration"></a>

## Integrate finished work before preparing a release

In Releases, Review finished work previews exact worktree heads and blockers. Integrate selected work retains detached source branches and follows normal milestone ? request ? main readiness and verified merges. Active leases/sessions/jobs, unfinished work, dirty files, unrelated histories, moved refs and conflicts block unsafe integration. Preparing a release pauses while eligible finished work awaits integration. Re-run final checks, then prepare the ordinary release plan from the resulting main HEAD. No tag or publication occurs during integration.

Cleanup inspects every linked checkout, including inactive detached tasks. A checkout is retired only after unique commits and every required tracked, untracked and ignored path are integrated, already present or safely retained, and OS consumers are absent. Unknown or dirty content remains blocked with its inventory. Git retains a named source branch, removes only a clean retired worktree without force and verifies that its registration is gone. Active source and live service/deployment checkouts stay separate.

## Sources

- src/releases/manager.ts
- src/releases/docs-fingerprint.ts
- src/releases/git.ts
- src/releases/config.ts
- src/releases/notes.ts
- src/webview/versions.ts
- src/webview/releases.ts
- tests/integration/releases.test.ts
- contextory.release.json
- src/releases/github-download.ts
- tests/integration/release-files.test.ts
- src/contracts/tools.ts
- src/cli.ts
- src/cli-commands.ts
- src/service/application.ts
- src/core/history.ts
- src/agents/instructions.ts
- tests/integration/headless.test.ts
- src/worktrees/manager.ts
- src/service/application.ts
- tests/integration/unification.test.ts
