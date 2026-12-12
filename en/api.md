# MCP API reference

## Read the advertised contract

Contextory 0.19.3 currently defines 48 tools. The following Zod schema excerpts were extracted with the TypeScript parser from the saved source without executing application code. They preserve required/optional/default/range semantics. The running MCP tools/list response is authoritative for the installed client version. contextory_catalog_review is human-UI-only even if its contract is visible.

Every tool additionally accepts optional projectId and workspaceId. Omitted/current project scope stays on that server’s project. Source tools additionally accept optional codebaseId where their schema/advertised contract permits it. Lines/characters in product tool source references are zero-based; documentation citation lines are one-based.

Shared schema aliases

```typescript
const id = z.string().min(1).max(160);
const text = z.string().min(1).max(12000);
const operationId = z.string().min(8).max(160);
const expectedRevision = z.number().int().positive().optional();
const source = z.object({
  path: z.string().min(1).max(2000),
  line: z.number().int().nonnegative().optional(),
  character: z.number().int().nonnegative().optional(),
  symbol: z.string().max(500).optional(),
});
const lease = { specId: id, leaseId: id };
const category = z.enum(["file", "rule", "feature", "ui"]);
export const catalogContent = z
  .object({
    category,
    title: z.string().trim().min(1).max(300),
    description: text,
    sources: z.array(source).min(1).max(30),
    tests: z.array(source).max(30).default([]),
    testGap: z.string().trim().min(1).max(2000).optional(),
    ui: z
      .object({
        location: text,
        element: text,
        trigger: text,
        behavior: text,
        states: text,
      })
      .optional(),
  })
  .superRefine((p, ctx) => {
    if (p.category === "file" && p.sources.length !== 1)
      ctx.addIssue({
        code: "custom",
        message: "A file entry describes exactly one source file.",
      });
    if (p.category === "ui" && !p.ui)
      ctx.addIssue({
        code: "custom",
        message:
          "UI contracts need location, element, trigger, behavior and states.",
      });
    if (p.category !== "file" && !p.tests.length && !p.testGap)
      ctx.addIssue({
        code: "custom",
        message: "Behavior needs test links or an explicit testGap.",
      });
  });
const limits = z
  .object({
    callDepth: z.number().int().min(0).max(12).optional(),
    nodes: z.number().int().min(5).max(500).optional(),
    edges: z.number().int().min(5).max(1000).optional(),
    targetsPerCall: z.number().int().min(1).max(30).optional(),
    timeoutMs: z.number().int().min(100).max(10000).optional(),
  })
  .optional();
```

## Revisions, retries and completion

Read a record before editing. Existing records require current expectedRevision. Use a fresh operationId (8–160 characters) for a new mutation; retry uncertain work only with its exact original input/ID. Implementation writes require the attached session’s active spec lease except documented setup/release operations. Native permissions still apply.

[Evidence and completion sequence](outcomes.md)

## Hooks rebuild

Repair one provider’s managed hooks; requires a reachable service and preserves native trust.

Input schema ? src/contracts/tools.ts:127

```typescript
z.object({
      operationId,
      provider: z.enum(["codex", "claude", "bob"]),
    })
```

## Workspace get

Discover project/workspace identities and optional coordinated-request status.

Input schema ? src/contracts/tools.ts:135

```typescript
z.object({ groupId: id.optional() })
```

## Workspace request create

Create linked local requests for selected projects with recoverable partial creation.

Input schema ? src/contracts/tools.ts:140

```typescript
z.object({
      operationId,
      projectIds: z.array(id).min(2).max(16),
      title: z.string().trim().min(1).max(300),
      description: text,
    })
```

## Version get

Read repository-wide version state, included Git commits, semantic records, and tagger and verified publication timestamps with independent pagination. Unknown historical publication times remain unknown.

Tag time is the annotated tagger timestamp; publication time is recorded only after the exact remote tag is verified. Do not invent missing historical times.

Input schema ? src/contracts/tools.ts:150

```typescript
z.object({
      releaseId: id.optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Release prepare

Prepare a concrete release plan without source edits; no spec lease is needed.

Before preparing, update relevant Lattix documentation, current-version install/download instructions and every affected version, release, package and generated-documentation file. If no repository-owned Lattix page exists, create docs/lattix.md and link it even when the integration is not installed. releaseNotes is required: write natural-language notes from the exact included commits and keep hashes, branches and commit inventories in metadata.

Input schema ? src/contracts/tools.ts:159

```typescript
z.object({
      operationId,
      bump: z.enum(["auto", "patch", "minor", "major"]).default("auto"),
      releaseNotes: z.string().trim().min(40).max(12000),
      version: z.string().max(100).optional(),
    })
```

## Release change

Apply, publish, recover or cancel an authorized release plan using its current revision.

Input schema ? src/contracts/tools.ts:168

```typescript
z.object({
      operationId,
      id,
      expectedRevision: z.number().int().positive(),
      action: z.enum(["apply", "publish", "recover", "cancel"]),
    })
```

## Reconcile release history

Reconcile a tagged/published record only after verifying the expected annotated tag object and commit against the local tag and configured push remote. Append an audited revision without writing Git refs.

Input schema · src/contracts/tools.ts:178

```typescript
z.object({
      operationId,
      id,
      expectedRevision: z.number().int().positive(),
      expectedTagObject: z.string().regex(/^[a-f0-9]{40,64}$/),
      expectedCommit: z.string().regex(/^[a-f0-9]{40,64}$/),
      reason: text.trim().min(1),
    })
```

## Project export

Page stored datasets for documentation, retaining sequence, snapshots and provenance.

Input schema ? src/contracts/tools.ts:178

```typescript
z.object({
      section: z
        .enum([
          "overview",
          "records",
          "revisions",
          "history",
          "relationships",
          "code_files",
          "code_nodes",
          "code_edges",
          "code_imports",
          "jobs",
          "usage",
          "artifacts",
        ])
        .default("overview"),
      entityId: id.optional(),
      artifact: z.string().min(1).max(200).optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Catalog get

Read catalog definitions, pending proposals, source freshness and optional file inventory.

Input schema ? src/contracts/tools.ts:204

```typescript
z.object({
      category: category.optional(),
      path: z.string().max(2000).optional(),
      query: z.string().max(4000).optional(),
      inventory: z.boolean().default(false),
      pendingOnly: z.boolean().default(false),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Catalog change

Compatible maintenance needs no new human decision. Agents may auto-approve implementation conflicts too, with an explicit conflict assessment, rationale, source/test links and validation. Conflicts involving process rules or results, changed approved behavior, retirements and uncertain conflicts require human review before implementation. New observations have optional baseline review and do not trigger mandatory approval alerts.

Input schema ? src/contracts/tools.ts:217

```typescript
z.object({
      operationId,
      ...lease,
      action: z.enum(["create", "revise", "retire"]),
      id: id.optional(),
      expectedRevision,
      content: catalogContent.optional(),
      reason: text.trim().min(1),
      migrationId: id.optional(),
      compatibility: z
        .enum(["preserved", "changed", "conflicting", "unknown"])
        .default("unknown"),
      impact: z
        .enum(["implementation", "process", "outcome", "unknown"])
        .default("unknown"),
      autoApprove: z.boolean().default(false),
      decisionIds: z.array(id).max(30).default([]),
      explanation: z
        .object({
          change: text.trim().min(1),
          approvalReason: text.trim().min(1),
          behavior: text.trim().min(1),
        })
        .optional(),
    })
```

## Catalog review

Human UI only. Approve/reject an exact revision without a required comment, or send feedback with update instructions. Source snapshots refresh automatically without approval. The legacy refresh action remains compatible. Requested changes keep implementation blocked until the agent revises the proposal and receives another decision.

Input schema ? src/contracts/tools.ts:246

```typescript
z
      .object({
        operationId,
        id,
        expectedRevision: z.number().int().positive(),
        action: z.enum(["approve", "reject", "feedback", "refresh"]),
        reason: z.string().max(12000).trim().default(""),
      })
      .refine((p) => p.action !== "feedback" || p.reason.length > 0, {
        message: "Describe the update you want the agent to make.",
        path: ["reason"],
      })
```

## Catalog migrate

Bootstrap file descriptions in resumable batches; scanned candidates still need semantic review.

Input schema ? src/contracts/tools.ts:262

```typescript
z.object({
      operationId,
      ...lease,
      migrationId: id.optional(),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Context get

Read workspace contracts, active work, check recipes and guidance before implementation.

Input schema ? src/contracts/tools.ts:272

```typescript
z.object({ specId: id.optional() })
```

The response includes uiLanguage (en or pt-BR) and contentLanguageInstruction from the editor-configured project. Use it for all newly authored UI-facing prose; preserve stored history and exact protocol/source identifiers. Standalone projects default to English unless an editor configured their ledger.

## Entity get

Read a current or immutable record revision, child page, job or artifact page.

Input schema ? src/contracts/tools.ts:277

```typescript
z.object({
      id,
      revision: z.number().int().positive().optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## History get

Page audit history; pass nextBefore as before to continue.

Input schema ? src/contracts/tools.ts:287

```typescript
z.object({
      entityId: id.optional(),
      before: z.number().int().positive().optional(),
      limit: z.number().int().min(1).max(100).default(40),
    })
```

## Request change

Create or revise an authorized implementation request while preserving original intent.

Input schema ? src/contracts/tools.ts:296

```typescript
z
      .object({
        operationId,
        action: z.enum(["create", "revise", "cancel"]),
        id: id.optional(),
        expectedRevision,
        title: z.string().min(1).max(300).optional(),
        description: text.optional(),
        reason: text.optional(),
      })
      .superRefine((p, ctx) => {
        if (p.action !== "cancel" && (!p.title || !p.description))
          ctx.addIssue({
            code: "custom",
            message: "Create and revise need a title and description.",
          });
        if (p.action !== "create" && (!p.id || !p.expectedRevision))
          ctx.addIssue({
            code: "custom",
            message: "Revision and cancellation need id and expectedRevision.",
          });
        if (p.action !== "create" && !p.reason)
          ctx.addIssue({
            code: "custom",
            message: "Revision and cancellation need an audit reason.",
          });
      })
```

## Spec change

Create milestones/specs, revise/reopen/block/cancel work or explicitly request verified completion.

Input schema ? src/contracts/tools.ts:327

```typescript
z.object({
      operationId,
      action: z.enum([
        "milestone",
        "create",
        "revise",
        "reopen",
        "complete",
        "block",
        "cancel",
      ]),
      id: id.optional(),
      parentId: id.optional(),
      expectedRevision,
      title: z.string().min(1).max(300).optional(),
      description: text.optional(),
      criteria: z.array(z.string().min(1).max(2000)).min(1).max(50).optional(),
      paths: z.array(z.string().max(2000)).max(100).optional(),
      dependencies: z.array(id).max(50).optional(),
      reason: text.optional(),
    })
```

## Waive a criterion

Create or revoke an auditable waiver under the active spec lease. A waiver is not passing evidence and is only for a requirement that cannot be met or checked with available inputs.

Input schema ? src/contracts/tools.ts:352

```typescript
z
      .object({
        operationId,
        ...lease,
        action: z.enum(["waive", "revoke"]).default("waive"),
        criterionId: id,
        waiverId: id.optional(),
        reason: text,
        approvalId: id.optional(),
      })
      .superRefine((p, ctx) => {
        if (p.action === "revoke" && !p.waiverId)
          ctx.addIssue({
            code: "custom",
            message: "Revoking a waiver needs its waiverId.",
            path: ["waiverId"],
          });
        if (p.action === "waive" && p.waiverId)
          ctx.addIssue({
            code: "custom",
            message: "Create a new waiver without waiverId.",
            path: ["waiverId"],
          });
      })
```

## Synchronize tracked-work branches

Read or synchronize request/milestone branches, record exact-head agent readiness, or merge a verified branch. Remote pushes are exact fast-forwards; merges require completed children, a clean worktree and current readiness.

Input schema ? src/contracts/tools.ts:380

```typescript
z
      .object({
        operationId,
        action: z.enum(["status", "sync", "ready", "merge"]),
        targetId: id,
        expectedRevision,
        headSha: z
          .string()
          .regex(/^[a-f0-9]{40,64}$/)
          .optional(),
        ready: z.boolean().optional(),
        summary: z.string().max(4000).trim().optional(),
      })
      .superRefine((p, ctx) => {
        if (p.action === "ready") {
          if (
            !p.expectedRevision ||
            !p.headSha ||
            p.ready === undefined ||
            !p.summary
          )
            ctx.addIssue({
              code: "custom",
              message:
                "Readiness needs expectedRevision, exact headSha, ready, and a summary.",
            });
        }
        if (p.action === "merge" && (!p.expectedRevision || !p.headSha))
          ctx.addIssue({
            code: "custom",
            message:
              "Merge needs expectedRevision and the headSha that received readiness.",
          });
      })
```

## Session attach

Register an agent session; use the exact hook-supplied nativeSessionId or omit it.

Input schema ? src/contracts/tools.ts:418

```typescript
z.object({ operationId, nativeSessionId: id.optional() })
```

## Usage get

Read observed models/token metadata; unavailable counts stay unavailable.

Input schema ? src/contracts/tools.ts:423

```typescript
z.object({
      entityId: id.optional(),
      provider: z.enum(["codex", "claude", "bob"]).optional(),
      nativeSessionId: z.string().min(1).max(200).optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(20),
    })
```

## Spec lease

Claim, renew or release one specification’s implementation lease with an attached session.

Input schema ? src/contracts/tools.ts:434

```typescript
z.object({
      operationId,
      specId: id,
      expectedRevision,
      action: z.enum(["claim", "renew", "release"]),
      sessionId: id,
      leaseId: id.optional(),
    })
```

## Finding record

Record an issue, impact and resolution; unresolved blocking findings prevent completion.

Input schema ? src/contracts/tools.ts:446

```typescript
z.object({
      operationId,
      ...lease,
      id: id.optional(),
      expectedRevision,
      title: z.string().min(1).max(300),
      observation: text,
      impact: text,
      resolution: text.optional(),
      status: z.enum(["open", "resolved", "deferred"]),
      blocking: z.boolean().default(true),
      sources: z.array(source).max(30).default([]),
    })
```

## Decision record

Record impact and concise decision rationale. Implementation-to-implementation supersession auto-reviews; process/outcome or unclassified conflicts require the exact human-approved proposal approvalId with matching decisionIds and replacement description before implementation. Prior decisions retain their original content and supersedes links across specs.

Input schema ? src/contracts/tools.ts:463

```typescript
z.object({
      operationId,
      ...lease,
      title: z.string().min(1).max(300),
      choice: text,
      rationale: text,
      alternatives: z.string().max(12000).default("None material"),
      consequences: text,
      supersedes: id.optional(),
      impact: z
        .enum(["implementation", "process", "outcome", "unknown"])
        .default("unknown"),
      approvalId: id.optional(),
      sources: z.array(source).max(30).default([]),
    })
```

## Evidence record

Record reported external/manual evidence; it remains separate from independent checks.

Input schema ? src/contracts/tools.ts:482

```typescript
z.object({
      operationId,
      ...lease,
      title: z.string().min(1).max(300),
      detail: text,
      criteria: z.array(id).min(1).max(50),
      result: z.enum(["passed", "failed", "not_run"]),
      command: z.string().max(4000).optional(),
    })
```

## Check run

Run a configured recipe independently and return a job to poll.

Input schema ? src/contracts/tools.ts:495

```typescript
z.object({
      operationId,
      ...lease,
      recipeId: id,
      criteria: z.array(id).min(1).max(50),
    })
```

## Outcome submit

Submit every criterion exactly once with current passing evidence or one active waiver. A waiver is not passing evidence; completing a request with waivers remains explicitly marked.

Input schema ? src/contracts/tools.ts:505

```typescript
z.object({
      operationId,
      ...lease,
      expectedRevision: z.number().int().positive(),
      summary: text,
      issuesSummary: text,
      decisionsSummary: text,
      limitations: text,
      report: text,
      changelog: z.string().min(1).max(2000),
      catalog: z
        .object({ recordIds: z.array(id).max(200), explanation: text })
        .optional(),
      criteria: z
        .array(
          z
            .object({
              criterionId: id,
              evidenceIds: z.array(id).max(30).default([]),
              waiverId: id.optional(),
            })
            .superRefine((p, ctx) => {
              if (p.evidenceIds.length > 0 === Boolean(p.waiverId))
                ctx.addIssue({
                  code: "custom",
                  message:
                    "Map a criterion to passing evidence or one waiver, exactly once.",
                });
            }),
        )
        .min(1)
        .max(50),
      commits: z
        .array(z.string().regex(/^[a-f0-9]{40,64}$/))
        .max(100)
        .default([]),
    })
```

## Search

Search source and project memory using lexical, semantic or hybrid retrieval.

Input schema ? src/contracts/tools.ts:546

```typescript
z.object({
      codebaseId: id.optional(),
      query: z.string().min(1).max(4000),
      mode: z.enum(["lexical", "semantic", "hybrid"]).default("hybrid"),
      limit: z.number().int().min(1).max(20).default(5),
    })
```

## Code context get

Retrieve ranked current source/task context with paths and a bounded estimated-token budget.

Input schema ? src/contracts/tools.ts:556

```typescript
z.object({
      codebaseId: id.optional(),
      query: z.string().min(1).max(4000),
      paths: z.array(z.string().max(2000)).max(20).default([]),
      specId: id.optional(),
      budgetTokens: z.number().int().min(512).max(6000).default(3000),
    })
```

## Code architecture get

Read subsystems, dependencies, entry points and coverage; refresh defaults to true.

Input schema ? src/contracts/tools.ts:567

```typescript
z.object({
      codebaseId: id.optional(),
      refresh: z.boolean().default(true),
    })
```

## Code path get

Explain a bounded indexed path between two source/record roots.

Input schema ? src/contracts/tools.ts:575

```typescript
z.object({
      codebaseId: id.optional(),
      from: z.string().min(1).max(2500),
      to: z.string().min(1).max(2500),
      direction: z.enum(["forward", "both"]).default("both"),
      maxDepth: z.number().int().min(1).max(10).default(6),
    })
```

## Code index refresh

Refresh source projection or validate/import optional Graphify data.

Input schema ? src/contracts/tools.ts:586

```typescript
z.object({
      codebaseId: id.optional(),
      graphifyPath: z.string().min(1).max(2000).optional(),
    })
```

## Codebase list

List the current project and its isolated read-only reference registrations.

Input schema ? src/contracts/tools.ts:594

```typescript
z.object({})
```

## Codebase change

Register or detach an authorized local reference; source files remain untouched.

Input schema ? src/contracts/tools.ts:599

```typescript
z
      .object({
        operationId,
        action: z.enum(["add", "remove"]),
        root: z.string().min(1).max(2000).optional(),
        name: z.string().trim().min(1).max(100).optional(),
        codebaseId: id.optional(),
      })
      .refine(
        (p) => (p.action === "add" ? Boolean(p.root) : Boolean(p.codebaseId)),
        "Add requires root; remove requires codebaseId.",
      )
```

## Relationship change

Link project records or source locations with a typed relationship and rationale.

Input schema ? src/contracts/tools.ts:615

```typescript
z.object({
      operationId,
      from: id,
      to: id.optional(),
      source: source.optional(),
      kind: z.enum(["implements", "resolves", "validated_by", "related_to"]),
      rationale: text,
    })
```

## Impact get

Traverse source/record relationships with explicit direction, depth and size bounds.

Input schema ? src/contracts/tools.ts:627

```typescript
z.object({
      codebaseId: id.optional(),
      id: z.string().min(1).max(2500),
      direction: z.enum(["forward", "reverse", "both"]).default("reverse"),
      depth: z.number().int().min(1).max(10).default(5),
      limit: z.number().int().min(1).max(200).default(50),
    })
```

## Flow trace

Trace bounded calls/control flow from a symbol or source position.

Input schema ? src/contracts/tools.ts:638

```typescript
z.object({
      codebaseId: id.optional(),
      root: z.object({
        path: z.string().min(1).max(2000),
        position: z
          .object({
            line: z.number().int().nonnegative(),
            character: z.number().int().nonnegative(),
          })
          .optional(),
        symbol: z.string().max(500).optional(),
        start: z.enum(["cursor", "function"]).optional(),
      }),
      view: z.enum(["calls", "flow"]).default("calls"),
      direction: z.enum(["outgoing", "incoming"]).default("outgoing"),
      limits,
    })
```

## Flow expand

Page a stored graph or expand a frontier while validating its source snapshot.

Input schema ? src/contracts/tools.ts:659

```typescript
z.object({
      codebaseId: id.optional(),
      graphId: id,
      snapshotId: id,
      nodeId: id.optional(),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(30),
      limits,
    })
```

## Report export

Export one request’s report, completed-work changelog or JSON through an artifact handle.

Input schema ? src/contracts/tools.ts:672

```typescript
z.object({
      format: z.enum(["report", "changelog", "json"]).default("report"),
      requestId: id,
    })
```

## Read project documentation

Read paired explanations by query/path/record, source freshness, bundled guidance or a runtime job. Pagination remains explicit.

Input schema ? src/contracts/tools.ts:61

```typescript
z.object({
      section: z
        .enum(["overview", "sections", "guidance", "job"])
        .default("overview"),
      query: z.string().max(4000).default(""),
      path: z.string().max(2000).optional(),
      recordId: id.optional(),
      pageId: id.optional(),
      sectionId: id.optional(),
      resource: z.string().max(2000).optional(),
      jobId: id.optional(),
      locale: z.enum(["en", "pt-BR"]).default("en"),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(50).default(10),
    })
```

## Run bundled documentation operations

Queue any upstream documentation operation on demand; mutating operations need a lease and Pages publication needs explicit authorization plus publish=true. Poll the durable job and inspect its result.

Input schema ? src/contracts/tools.ts:80

```typescript
z.object({
      operationId,
      action: z.enum([
        "map",
        "init",
        "validate",
        "build",
        "integrations",
        "migrate",
        "readme",
        "pages_plan",
        "pages_publish",
        "pages_status",
      ]),
      specId: id.optional(),
      leaseId: id.optional(),
      name: z.string().trim().min(1).max(300).optional(),
      kind: z.enum(["application", "library", "plugin"]).optional(),
      sourceRoots: z
        .array(z.string().min(1).max(2000))
        .min(1)
        .max(30)
        .optional(),
      apply: z.boolean().default(false),
      siteUrl: z.string().max(2000).optional(),
      remote: z.string().max(300).optional(),
      publish: z.boolean().default(false),
      offset: z.number().int().nonnegative().default(0),
      limit: z.number().int().min(1).max(1000).default(100),
    })
```

## Associate a reviewed explanation

Record a source-hash-bound observed association to local records after review, preserving revisions and history; this does not approve requirements.

Input schema ? src/contracts/tools.ts:114

```typescript
z.object({
      operationId,
      ...lease,
      pageId: id,
      sectionId: id,
      corpusFingerprint: z.string().length(64),
      recordIds: z.array(id).max(30),
      reason: text,
    })
```

## Disk usage get

Read free space and bounded logical file sizes for common generated paths and dot-prefixed project folders. Optional workspace-relative paths narrow the scan. The tool marks partial scans and skips Git metadata, linked directories and nested checkouts. Confirm the directory's purpose before using measurements to plan cleanup.

Input schema · src/contracts/tools.ts:680

```typescript
z.object({
      paths: z.array(z.string().min(1).max(240)).min(1).max(12).optional(),
    })
```

## Request queue status

List up to 30 queued requests for the selected project with their drafting states and IDs. Ready entries can be taken during handoff.

Input schema · src/contracts/tools.ts:687

```typescript
z.object({})
```

## Take the next ready request

Use the ID of the first ready entry after work and reviews finish. This creates a tracked request from the original user text and independent draft. Retrying an already taken entry returns the same request.

Input schema · src/contracts/tools.ts:692

```typescript
z.object({ id })
```

## Queue a separate user request

While implementing a tracked spec, use the current lease and a new operation ID to queue a clearly independent user request. Pass its original text. Keep related steering and $priority messages in the current chat. After a successful save, continue the active assignment.

Input schema · src/contracts/tools.ts:697

```typescript
z.object({
      operationId,
      ...lease,
      prompt: z.string().trim().min(1).max(maxRequestPrompt),
    })
```

## Read optional Lattix context

Read matching project metadata and up to 40 dependency observations for the exact Contextory folder via the trusted editor. Status describes a connected, unmatched, unsupported or unavailable integration. Partial results identify limited coverage.

Input schema · src/contracts/tools.ts:706

```typescript
z.object({})
```

## Modules, classes, methods and functions

### scripts/documentation/build.py:1 — <module>

Signature and location

```python
scripts/documentation/build.py
```

Build guides with the documentation skill's unchanged runtime and default layouts.

### scripts/documentation/build.py:26 — Links

Signature and location

```python
class Links(HTMLParser)
```

Collect local destinations and anchors to verify generated HTML.

### scripts/documentation/build.py:32 — Links.__init__

Signature and location

```python
__init__(self)
```

Initialize per-page collections.

### scripts/documentation/build.py:38 — Links.handle_starttag

Signature and location

```python
handle_starttag(self, tag, attrs)
```

Record links and IDs without running scripts.

### scripts/documentation/build.py:50 — write_managed

Signature and location

```python
write_managed(site, relative, content)
```

Write an artifact inside the site and return its byte hash.

### scripts/documentation/build.py:62 — verify_vendor

Signature and location

```python
verify_vendor()
```

Refuse changes to the runtime and default layouts copied from the skill.

### scripts/documentation/build.py:73 — root_landing

Signature and location

```python
root_landing(name)
```

Send the site root to the default guide without presenting a language choice.

### scripts/documentation/build.py:91 — compatibility

Signature and location

```python
compatibility()
```

Preserve legacy URLs and files without changing the default Carbon shell.

### scripts/documentation/build.py:128 — check_links

Signature and location

```python
check_links()
```

Check pages, images, exports and local anchors in the completed site.

### scripts/documentation/build.py:159 — export_markdown

Signature and location

```python
export_markdown()
```

Update only explicitly managed guides while preserving originals in the archive.

### scripts/documentation/build.py:174 — export_markdown.repository_link

Signature and location

```python
repository_link(match)
```

Adjust export links for the guide's repository location.

### scripts/documentation/build.py:202 — consumer_bundle

Signature and location

```python
consumer_bundle()
```

Generate the query bundle and include the distributed runtime's MIT license.

### scripts/documentation/build.py:225 — main

Signature and location

```python
main()
```

Run mapping/validation/build/export/preview without publishing or approving sources.

## Sources

- src/contracts/tools.ts
- src/service/application.ts
- src/service/server.ts
- src/i18n/index.ts
- src/i18n/pt-BR.json
- package.nls.json
- package.nls.pt-br.json
- src/extension.ts
- src/webview/document.ts
- src/hooks/launcher.ts
- tests/core/i18n.test.ts
- tests/integration/i18n.test.ts
- tests/ui/i18n.spec.ts
- src/core/intake.ts
- src/editor/intake.ts
- src/webview/intake.ts
- tests/integration/intake.test.ts
- tests/ui/agent-runs.spec.ts
- src/service/lattix.ts
- tests/integration/lattix.test.ts

