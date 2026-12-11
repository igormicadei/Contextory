<a id="prepare-apply-and-publish"></a>
<a id="global-changelog-and-documentation"></a>
<a id="cli-and-mcp-automation"></a>

<!-- Generated from .documentation/project.json; edit the bilingual corpus. -->

# Project versions and releases

<a id="automatic-observation"></a>

## Inspect repository-wide version history

Open Tools > Versions & Releases to browse versions for the whole repository. Select a version to see its Git commits and matching local files from artifacts or dist. Notes come from docs/releases/<tag>.md or the matching section of the configured changelog, read from the recorded tag commit. When notes are unavailable, use the version’s commit list.

Click a local file to open it. Use its context menu to pick an editor, open it to the side, reveal it in File Explorer, open the folder in Windows Terminal, or copy the file or its path. Version history is also available through contextory_version_get. Local tag observation does not prove remote publication.

For a previous release, select Download from GitHub in the version details and choose the asset and destination. Contextory uses the GitHub CLI (gh) for the configured GitHub remote and the exact release tag. It checks the asset size and SHA-256 against the GitHub digest or the accompanying checksum. The save dialog starts in Downloads.

![Project versions and release details in the editor Panel.](../.documentation/assets/panel-versions.png)

Versions captured from the application.

<a id="prepare-apply-publish"></a>

## Prepare, apply and publish separately

1. Check out the configured release branch before preparing a plan: inspect proposed version, HEAD, changed version files and changelog. Preparation does not edit source.
2. Review the existing canonical Lattix documentation and update it for Lattix behavior, configuration or version changes included in this release, keeping required locales paired. Align configured version files and lockfiles, the changelog or docs/releases/<tag>.md, and package/release metadata with the proposed version; regenerate documentation and verify the final artifact against the exact release commit.
3. When a reviewed documentation audit exists, preparation verifies its current fingerprint and records the fingerprint for the planned files. A stale audit blocks preparation.
4. With authorization for the release, apply the reviewed plan to create its version commit and annotated local tag. Resolve stale plans or unrelated dirty changes before applying.
5. Publish the exact tag as a separate action using the configured Git remote and authentication. Verify remote state. Local application alone does not publish extension packages, releases or the documentation site.
6. If an existing release tag disagrees with its record, reconcile only after confirming that the expected annotated tag object and commit match both the local tag and configured push remote. The operation appends an audited revision and never writes Git refs.
7. After an uncertain result, recover the owned operation with its original operation ID/input. Never force or replace an existing tag. Cancel only an untouched plan.

Inspect and prepare; use returned IDs/revisions for later actions

```powershell
node dist/contextory.mjs versions
node dist/contextory.mjs release-prepare minor --operation prepare-unique-id
node dist/contextory.mjs release-reconcile REL-ID REV TAG-OBJECT COMMIT "Verified local and remote tag refs" --operation reconcile-unique-id
node dist/contextory.mjs versions REL-ID --offset 0 --limit 20
```

> Implementing software or rewriting documentation does not authorize releasing the repository. Release publication and a live editor installation remain separate user actions.

[Read the 0.19.1 release notes](releases/v0.19.1.md)

<a id="configuration"></a>

## Configure version adapters

contextory.release.json supports schemaVersion, initialVersion, tagPrefix, remote, optional branch, changelogPath and versionFiles. JSON adapters select key paths; text adapters use bounded prefix/suffix replacements. Use repository-relative ordinary files. Plans bind the exact source/configuration state and preserve unrelated changes.

Semantic records associated between release cutoffs remain interval associations, not proof they shipped in a commit. Release revisions and history remain exportable.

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
- skills/contextory-workflow/SKILL.md
- docs/lattix.md
- tests/integration/headless.test.ts
