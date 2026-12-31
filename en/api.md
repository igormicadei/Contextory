# MCP API reference

## Read the advertised contract

The JSON Schemas below are generated from the shared advertised contracts, including the bundled portfolio. For lattix_* calls projectId remains a portfolio UUID; optional contextoryProjectId selects the service. Other tools use Contextory projectId. Checkout-aware source/workflow calls accept worktreeId. Editor-only capabilities require a connected host.

The following Contextory MCP tool schemas were extracted from saved TypeScript source without executing the application. They preserve required and optional fields, defaults and ranges. The running MCP tools/list response is authoritative for the installed client version. contextory_catalog_review remains human-UI-only even when its contract is visible.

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

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "provider": {
      "type": "string",
      "enum": [
        "codex",
        "claude",
        "bob"
      ]
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "provider"
  ],
  "additionalProperties": false
}
```

## Workspace get

Discover project/workspace identities and optional coordinated-request status.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "groupId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Workspace request create

Create linked local requests for selected projects with recoverable partial creation.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "projectIds": {
      "minItems": 2,
      "maxItems": 16,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "description": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "projectIds",
    "title",
    "description"
  ],
  "additionalProperties": false
}
```

## Version get

Read repository-wide version state, included Git commits, semantic records, and tagger and verified publication timestamps with independent pagination. Unknown historical publication times remain unknown.

Tag time is the annotated tagger timestamp; publication time is recorded only after the exact remote tag is verified. Do not invent missing historical times.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "releaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Release prepare

Prepare a concrete release plan without source edits; no spec lease is needed.

Before preparing, review repository-owned Lattix documentation only when the project has Lattix-specific source, configuration or behavior. Update it for release-relevant changes and keep required locale pairs together. If that project has no canonical Lattix page, add one to its existing corpus or create docs/lattix.md and link it. Do not add Lattix documentation to unrelated projects. Update current-version install/download instructions and each affected version, release, package and generated-documentation file. releaseNotes is required: write natural-language notes from the exact included commits and keep hashes, branches and commit inventories in metadata.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "bump": {
      "default": "auto",
      "type": "string",
      "enum": [
        "auto",
        "patch",
        "minor",
        "major"
      ]
    },
    "version": {
      "type": "string",
      "maxLength": 100
    },
    "releaseNotes": {
      "type": "string",
      "minLength": 40,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "bump",
    "releaseNotes"
  ],
  "additionalProperties": false
}
```

## Release change

Apply, publish, recover or cancel an authorized release plan using its current revision.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "action": {
      "type": "string",
      "enum": [
        "apply",
        "publish",
        "recover",
        "cancel"
      ]
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "id",
    "expectedRevision",
    "action"
  ],
  "additionalProperties": false
}
```

## Reconcile release history

Reconcile a tagged/published record only after verifying the expected annotated tag object and commit against the local tag and configured push remote. Append an audited revision without writing Git refs.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "expectedTagObject": {
      "type": "string",
      "pattern": "^[a-f0-9]{40,64}$"
    },
    "expectedCommit": {
      "type": "string",
      "pattern": "^[a-f0-9]{40,64}$"
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "id",
    "expectedRevision",
    "expectedTagObject",
    "expectedCommit",
    "reason"
  ],
  "additionalProperties": false
}
```

## Project export

Page stored datasets for documentation, retaining sequence, snapshots and provenance.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "section": {
      "default": "overview",
      "type": "string",
      "enum": [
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
        "artifacts"
      ]
    },
    "entityId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "artifact": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "section",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Catalog get

Read catalog definitions, pending proposals, source freshness and optional file inventory.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "category": {
      "type": "string",
      "enum": [
        "file",
        "rule",
        "feature",
        "ui"
      ]
    },
    "path": {
      "type": "string",
      "maxLength": 2000
    },
    "query": {
      "type": "string",
      "maxLength": 4000
    },
    "inventory": {
      "default": false,
      "type": "boolean"
    },
    "pendingOnly": {
      "default": false,
      "type": "boolean"
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "inventory",
    "pendingOnly",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Catalog change

Compatible maintenance needs no new human decision. Agents may auto-approve implementation conflicts too, with an explicit conflict assessment, rationale, source/test links and validation. Conflicts involving process rules or results, changed approved behavior, retirements and uncertain conflicts require human review before implementation. New observations have optional baseline review and do not trigger mandatory approval alerts.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "create",
        "revise",
        "retire"
      ]
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "content": {
      "type": "object",
      "properties": {
        "category": {
          "type": "string",
          "enum": [
            "file",
            "rule",
            "feature",
            "ui"
          ]
        },
        "title": {
          "type": "string",
          "minLength": 1,
          "maxLength": 300
        },
        "description": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        },
        "sources": {
          "minItems": 1,
          "maxItems": 30,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "minLength": 1,
                "maxLength": 2000
              },
              "line": {
                "type": "integer",
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "character": {
                "type": "integer",
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "symbol": {
                "type": "string",
                "maxLength": 500
              }
            },
            "required": [
              "path"
            ],
            "additionalProperties": false
          }
        },
        "tests": {
          "default": [],
          "maxItems": 30,
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "path": {
                "type": "string",
                "minLength": 1,
                "maxLength": 2000
              },
              "line": {
                "type": "integer",
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "character": {
                "type": "integer",
                "minimum": 0,
                "maximum": 9007199254740991
              },
              "symbol": {
                "type": "string",
                "maxLength": 500
              }
            },
            "required": [
              "path"
            ],
            "additionalProperties": false
          }
        },
        "testGap": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "ui": {
          "type": "object",
          "properties": {
            "location": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            },
            "element": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            },
            "trigger": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            },
            "behavior": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            },
            "states": {
              "type": "string",
              "minLength": 1,
              "maxLength": 12000
            }
          },
          "required": [
            "location",
            "element",
            "trigger",
            "behavior",
            "states"
          ],
          "additionalProperties": false
        }
      },
      "required": [
        "category",
        "title",
        "description",
        "sources",
        "tests"
      ],
      "additionalProperties": false
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "migrationId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "compatibility": {
      "default": "unknown",
      "type": "string",
      "enum": [
        "preserved",
        "changed",
        "conflicting",
        "unknown"
      ]
    },
    "impact": {
      "default": "unknown",
      "type": "string",
      "enum": [
        "implementation",
        "process",
        "outcome",
        "unknown"
      ]
    },
    "autoApprove": {
      "default": false,
      "type": "boolean"
    },
    "decisionIds": {
      "default": [],
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "explanation": {
      "type": "object",
      "properties": {
        "change": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        },
        "approvalReason": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        },
        "behavior": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        }
      },
      "required": [
        "change",
        "approvalReason",
        "behavior"
      ],
      "additionalProperties": false
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "action",
    "reason",
    "compatibility",
    "impact",
    "autoApprove",
    "decisionIds"
  ],
  "additionalProperties": false
}
```

## Catalog review

Human UI only. Approve/reject an exact revision without a required comment, or send feedback with update instructions. Source snapshots refresh automatically without approval. The legacy refresh action remains compatible. Requested changes keep implementation blocked until the agent revises the proposal and receives another decision.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "action": {
      "type": "string",
      "enum": [
        "approve",
        "reject",
        "feedback",
        "refresh"
      ]
    },
    "reason": {
      "default": "",
      "type": "string",
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "id",
    "expectedRevision",
    "action",
    "reason"
  ],
  "additionalProperties": false
}
```

## Catalog migrate

Bootstrap file descriptions in resumable batches; scanned candidates still need semantic review.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "migrationId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "limit"
  ],
  "additionalProperties": false
}
```

## Context get

Read workspace contracts, active work, check recipes and guidance before implementation.

The response includes uiLanguage (en or pt-BR) and contentLanguageInstruction from the editor-configured project. Use it for all newly authored UI-facing prose; preserve stored history and exact protocol/source identifiers. Standalone projects default to English unless an editor configured their ledger.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Entity get

Read a current or immutable record revision, child page, job or artifact page.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "revision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "id",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## History get

Page audit history; pass nextBefore as before to continue.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "entityId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "before": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 40,
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "limit"
  ],
  "additionalProperties": false
}
```

## Request change

Create or revise an authorized implementation request while preserving original intent.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "create",
        "revise",
        "cancel"
      ]
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "description": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action"
  ],
  "additionalProperties": false
}
```

## Spec change

Create milestones/specs, revise/reopen/block/cancel work or explicitly request verified completion.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "milestone",
        "create",
        "revise",
        "reopen",
        "complete",
        "block",
        "cancel"
      ]
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "parentId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "description": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 2000
      }
    },
    "paths": {
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 2000
      }
    },
    "dependencies": {
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action"
  ],
  "additionalProperties": false
}
```

## Waive a criterion

Create or revoke an auditable waiver under the active spec lease. A waiver is not passing evidence and is only for a requirement that cannot be met or checked with available inputs.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "action": {
      "default": "waive",
      "type": "string",
      "enum": [
        "waive",
        "revoke"
      ]
    },
    "criterionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "waiverId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "approvalId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "action",
    "criterionId",
    "reason"
  ],
  "additionalProperties": false
}
```

## Synchronize tracked-work branches

Read or synchronize request/milestone branches, record exact-head agent readiness, or merge a verified branch. Remote pushes are exact fast-forwards; merges require completed children, a clean worktree and current readiness.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "status",
        "sync",
        "ready",
        "merge"
      ]
    },
    "targetId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "headSha": {
      "type": "string",
      "pattern": "^[a-f0-9]{40,64}$"
    },
    "ready": {
      "type": "boolean"
    },
    "summary": {
      "type": "string",
      "maxLength": 4000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action",
    "targetId"
  ],
  "additionalProperties": false
}
```

## Session attach

Register an agent session; use the exact hook-supplied nativeSessionId or omit it.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "nativeSessionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId"
  ],
  "additionalProperties": false
}
```

## Usage get

Read observed models/token metadata; unavailable counts stay unavailable.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "entityId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "provider": {
      "type": "string",
      "enum": [
        "codex",
        "claude",
        "bob"
      ]
    },
    "nativeSessionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 20,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Spec lease

Claim, renew or release one specification’s implementation lease with an attached session.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "action": {
      "type": "string",
      "enum": [
        "claim",
        "renew",
        "release"
      ]
    },
    "sessionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "action",
    "sessionId"
  ],
  "additionalProperties": false
}
```

## Finding record

Record an issue, impact and resolution; unresolved blocking findings prevent completion.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "observation": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "impact": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "resolution": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "status": {
      "type": "string",
      "enum": [
        "open",
        "resolved",
        "deferred"
      ]
    },
    "blocking": {
      "default": true,
      "type": "boolean"
    },
    "sources": {
      "default": [],
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1,
            "maxLength": 2000
          },
          "line": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "character": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "symbol": {
            "type": "string",
            "maxLength": 500
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "title",
    "observation",
    "impact",
    "status",
    "blocking",
    "sources"
  ],
  "additionalProperties": false
}
```

## Decision record

Record impact and concise decision rationale. Implementation-to-implementation supersession auto-reviews; process/outcome or unclassified conflicts require the exact human-approved proposal approvalId with matching decisionIds and replacement description before implementation. Prior decisions retain their original content and supersedes links across specs.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "choice": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "rationale": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "alternatives": {
      "default": "None material",
      "type": "string",
      "maxLength": 12000
    },
    "consequences": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "supersedes": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "impact": {
      "default": "unknown",
      "type": "string",
      "enum": [
        "implementation",
        "process",
        "outcome",
        "unknown"
      ]
    },
    "approvalId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "sources": {
      "default": [],
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1,
            "maxLength": 2000
          },
          "line": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "character": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "symbol": {
            "type": "string",
            "maxLength": 500
          }
        },
        "required": [
          "path"
        ],
        "additionalProperties": false
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "title",
    "choice",
    "rationale",
    "alternatives",
    "consequences",
    "impact",
    "sources"
  ],
  "additionalProperties": false
}
```

## Evidence record

Record reported external/manual evidence; it remains separate from independent checks.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "detail": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "result": {
      "type": "string",
      "enum": [
        "passed",
        "failed",
        "not_run"
      ]
    },
    "command": {
      "type": "string",
      "maxLength": 4000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "title",
    "detail",
    "criteria",
    "result"
  ],
  "additionalProperties": false
}
```

## Check run

Run a configured recipe independently and return a job to poll.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "recipeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "recipeId",
    "criteria"
  ],
  "additionalProperties": false
}
```

## Outcome submit

Submit every criterion exactly once with current passing evidence or one active waiver. A waiver is not passing evidence; completing a request with waivers remains explicitly marked.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "summary": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "issuesSummary": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "decisionsSummary": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "limitations": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "report": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "changelog": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2000
    },
    "catalog": {
      "type": "object",
      "properties": {
        "recordIds": {
          "maxItems": 200,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 160
          }
        },
        "explanation": {
          "type": "string",
          "minLength": 1,
          "maxLength": 12000
        }
      },
      "required": [
        "recordIds",
        "explanation"
      ],
      "additionalProperties": false
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "criterionId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 160
          },
          "evidenceIds": {
            "default": [],
            "maxItems": 30,
            "type": "array",
            "items": {
              "type": "string",
              "minLength": 1,
              "maxLength": 160
            }
          },
          "waiverId": {
            "type": "string",
            "minLength": 1,
            "maxLength": 160
          }
        },
        "required": [
          "criterionId",
          "evidenceIds"
        ],
        "additionalProperties": false
      }
    },
    "commits": {
      "default": [],
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[a-f0-9]{40,64}$"
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "expectedRevision",
    "summary",
    "issuesSummary",
    "decisionsSummary",
    "limitations",
    "report",
    "changelog",
    "criteria",
    "commits"
  ],
  "additionalProperties": false
}
```

## Search

Search source and project memory using lexical, semantic or hybrid retrieval.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "query": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "mode": {
      "default": "hybrid",
      "type": "string",
      "enum": [
        "lexical",
        "semantic",
        "hybrid"
      ]
    },
    "limit": {
      "default": 5,
      "type": "integer",
      "minimum": 1,
      "maximum": 20
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "query",
    "mode",
    "limit"
  ],
  "additionalProperties": false
}
```

## Code context get

Retrieve ranked current source/task context with paths and a bounded estimated-token budget.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "query": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "paths": {
      "default": [],
      "maxItems": 20,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 2000
      }
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "budgetTokens": {
      "default": 3000,
      "type": "integer",
      "minimum": 512,
      "maximum": 6000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "query",
    "paths",
    "budgetTokens"
  ],
  "additionalProperties": false
}
```

## Code architecture get

Read subsystems, dependencies, entry points and coverage; refresh defaults to true.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "refresh": {
      "default": true,
      "type": "boolean"
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "refresh"
  ],
  "additionalProperties": false
}
```

## Code path get

Explain a bounded indexed path between two source/record roots.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "from": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2500
    },
    "to": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2500
    },
    "direction": {
      "default": "both",
      "type": "string",
      "enum": [
        "forward",
        "both"
      ]
    },
    "maxDepth": {
      "default": 6,
      "type": "integer",
      "minimum": 1,
      "maximum": 10
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "from",
    "to",
    "direction",
    "maxDepth"
  ],
  "additionalProperties": false
}
```

## Code index refresh

Refresh source projection or validate/import optional Graphify data.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "graphifyPath": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Codebase list

List the current project and its isolated read-only reference registrations.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Codebase change

Register or detach an authorized local reference; source files remain untouched.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "add",
        "remove"
      ]
    },
    "root": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2000
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    },
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action"
  ],
  "additionalProperties": false
}
```

## Relationship change

Link project records or source locations with a typed relationship and rationale.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "from": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "to": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "source": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "line": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "character": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "symbol": {
          "type": "string",
          "maxLength": 500
        }
      },
      "required": [
        "path"
      ],
      "additionalProperties": false
    },
    "kind": {
      "type": "string",
      "enum": [
        "implements",
        "resolves",
        "validated_by",
        "related_to"
      ]
    },
    "rationale": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "from",
    "kind",
    "rationale"
  ],
  "additionalProperties": false
}
```

## Impact get

Traverse source/record relationships with explicit direction, depth and size bounds.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2500
    },
    "direction": {
      "default": "reverse",
      "type": "string",
      "enum": [
        "forward",
        "reverse",
        "both"
      ]
    },
    "depth": {
      "default": 5,
      "type": "integer",
      "minimum": 1,
      "maximum": 10
    },
    "limit": {
      "default": 50,
      "type": "integer",
      "minimum": 1,
      "maximum": 200
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "id",
    "direction",
    "depth",
    "limit"
  ],
  "additionalProperties": false
}
```

## Flow trace

Trace bounded calls/control flow from a symbol or source position.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "root": {
      "type": "object",
      "properties": {
        "path": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "position": {
          "type": "object",
          "properties": {
            "line": {
              "type": "integer",
              "minimum": 0,
              "maximum": 9007199254740991
            },
            "character": {
              "type": "integer",
              "minimum": 0,
              "maximum": 9007199254740991
            }
          },
          "required": [
            "line",
            "character"
          ],
          "additionalProperties": false
        },
        "symbol": {
          "type": "string",
          "maxLength": 500
        },
        "start": {
          "type": "string",
          "enum": [
            "cursor",
            "function"
          ]
        }
      },
      "required": [
        "path"
      ],
      "additionalProperties": false
    },
    "view": {
      "default": "calls",
      "type": "string",
      "enum": [
        "calls",
        "flow"
      ]
    },
    "direction": {
      "default": "outgoing",
      "type": "string",
      "enum": [
        "outgoing",
        "incoming"
      ]
    },
    "limits": {
      "type": "object",
      "properties": {
        "callDepth": {
          "type": "integer",
          "minimum": 0,
          "maximum": 12
        },
        "nodes": {
          "type": "integer",
          "minimum": 5,
          "maximum": 500
        },
        "edges": {
          "type": "integer",
          "minimum": 5,
          "maximum": 1000
        },
        "targetsPerCall": {
          "type": "integer",
          "minimum": 1,
          "maximum": 30
        },
        "timeoutMs": {
          "type": "integer",
          "minimum": 100,
          "maximum": 10000
        }
      },
      "additionalProperties": false
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "root",
    "view",
    "direction"
  ],
  "additionalProperties": false
}
```

## Flow expand

Page a stored graph or expand a frontier while validating its source snapshot.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "codebaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "graphId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "snapshotId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "nodeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 30,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "limits": {
      "type": "object",
      "properties": {
        "callDepth": {
          "type": "integer",
          "minimum": 0,
          "maximum": 12
        },
        "nodes": {
          "type": "integer",
          "minimum": 5,
          "maximum": 500
        },
        "edges": {
          "type": "integer",
          "minimum": 5,
          "maximum": 1000
        },
        "targetsPerCall": {
          "type": "integer",
          "minimum": 1,
          "maximum": 30
        },
        "timeoutMs": {
          "type": "integer",
          "minimum": 100,
          "maximum": 10000
        }
      },
      "additionalProperties": false
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "graphId",
    "snapshotId",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Report export

Export one request’s report, completed-work changelog or JSON through an artifact handle.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "format": {
      "default": "report",
      "type": "string",
      "enum": [
        "report",
        "changelog",
        "json"
      ]
    },
    "requestId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "format",
    "requestId"
  ],
  "additionalProperties": false
}
```

## Read project documentation

Read paired explanations by query/path/record, source freshness, bundled guidance or a runtime job. Pagination remains explicit.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "section": {
      "default": "overview",
      "type": "string",
      "enum": [
        "overview",
        "sections",
        "guidance",
        "job"
      ]
    },
    "query": {
      "default": "",
      "type": "string",
      "maxLength": 4000
    },
    "path": {
      "type": "string",
      "maxLength": 2000
    },
    "recordId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "pageId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "sectionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "resource": {
      "type": "string",
      "maxLength": 2000
    },
    "jobId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "locale": {
      "default": "en",
      "type": "string",
      "enum": [
        "en",
        "pt-BR"
      ]
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 10,
      "type": "integer",
      "minimum": 1,
      "maximum": 50
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "section",
    "query",
    "locale",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Run bundled documentation operations

Queue any upstream documentation operation on demand; mutating operations need a lease and Pages publication needs explicit authorization plus publish=true. Poll the durable job and inspect its result.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "action": {
      "type": "string",
      "enum": [
        "map",
        "init",
        "validate",
        "build",
        "integrations",
        "migrate",
        "readme",
        "pages_plan",
        "pages_publish",
        "pages_status"
      ]
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "kind": {
      "type": "string",
      "enum": [
        "application",
        "library",
        "plugin"
      ]
    },
    "sourceRoots": {
      "minItems": 1,
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 2000
      }
    },
    "apply": {
      "default": false,
      "type": "boolean"
    },
    "siteUrl": {
      "type": "string",
      "maxLength": 2000
    },
    "remote": {
      "type": "string",
      "maxLength": 300
    },
    "publish": {
      "default": false,
      "type": "boolean"
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 100,
      "type": "integer",
      "minimum": 1,
      "maximum": 1000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "action",
    "apply",
    "publish",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## Associate a reviewed explanation

Record a source-hash-bound observed association to local records after review, preserving revisions and history; this does not approve requirements.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "pageId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "sectionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "corpusFingerprint": {
      "type": "string",
      "minLength": 64,
      "maxLength": 64
    },
    "recordIds": {
      "maxItems": 30,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "pageId",
    "sectionId",
    "corpusFingerprint",
    "recordIds",
    "reason"
  ],
  "additionalProperties": false
}
```

## Disk usage get

Read free space and bounded logical file sizes for common generated paths and dot-prefixed project folders. Optional workspace-relative paths narrow the scan. The tool marks partial scans and skips Git metadata, linked directories and nested checkouts. Confirm the directory's purpose before using measurements to plan cleanup.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "paths": {
      "minItems": 1,
      "maxItems": 12,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 240
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Request queue status

List up to 30 queued requests for the selected project with their drafting states and IDs. Ready entries can be taken during handoff.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## Take the next ready request

Use the ID of the first ready entry after work and reviews finish. This creates a tracked request from the original user text and independent draft. Retrying an already taken entry returns the same request.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "id": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "id"
  ],
  "additionalProperties": false
}
```

## Queue a separate user request

While implementing a tracked spec, use the current lease and a new operation ID to queue a clearly independent user request. Pass its original text. Keep related steering and $priority messages in the current chat. After a successful save, continue the active assignment.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "prompt": {
      "type": "string",
      "minLength": 1,
      "maxLength": 6000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "prompt"
  ],
  "additionalProperties": false
}
```

## Read optional Lattix context

Read matching project metadata and up to 40 dependency observations for the exact Contextory folder via the trusted editor. Status describes a connected, unmatched, unsupported or unavailable integration. Partial results identify limited coverage.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## lattix_dependency_graph_get

Read a directed graph of all mapped portfolio projects and observed consumers/providers, including retained installs and current npm, Python and Git manifest declarations. Arrows are consumer to provider. Returns evidence and coverage gaps; ambiguous names are never guessed. projectId is the portfolio focus UUID; contextoryProjectId selects the owning service. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## contextory_worktree_get

Discover verified linked Git checkouts for this project and inspect every checkout's source head, branch, tracked/untracked/ignored files, request/milestone/spec associations, exact session links, jobs and retirement blockers. Missing, active or unpreserved checkouts remain protected. Omission of worktreeId keeps this server's original checkout. Optional projectId selects an active workspace project from contextory_workspace_get for this call only; omission/current stays on this server's project. Keep project identity with all records, source IDs and citations. workspaceId disambiguates multiple editor workspace contexts. Unknown projects fail; no project is inferred from an ID or the UI selection.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## contextory_worktree_change

Associate project-owned requests, milestones, specs or the exact attached Contextory session with a verified worktree; preserve detached commits through retain. Supply current record revision. A spec checkout changes only between attempts; claim a lease with worktreeId for execution. Session IDs must come from session_attach; never guess another chat. end-session records the end of checkout use after all its leases finish; it never stops the native conversation or a process. Only the human UI changes protection. No deletion occurs here. Optional projectId selects an active workspace project from contextory_workspace_get for this call only; omission/current stays on this server's project. Keep project identity with all records, source IDs and citations. workspaceId disambiguates multiple editor workspace contexts. Unknown projects fail; no project is inferred from an ID or the UI selection.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "associate",
        "session",
        "end-session",
        "protect",
        "retain"
      ]
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "recordId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "sessionId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "protected": {
      "type": "boolean"
    },
    "reason": {
      "type": "string",
      "maxLength": 4000
    },
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "action",
    "worktreeId",
    "operationId"
  ],
  "additionalProperties": false
}
```

## contextory_cleanup_plan

Read-only classification and exact cleanup preview for a verified checkout. Uses project-owned contextory.storage.json output declarations, Git tracked-file and nested-checkout checks, retained evidence/pins and OS consumer inspection. Unknown or partial content is not selectable. Returns a hierarchy of candidate IDs and logical bytes; keep its plan ID/revision. Also reconciles every linked checkout for safe Git retirement. This does not delete or stop processes. Optional projectId selects an active workspace project from contextory_workspace_get for this call only; omission/current stays on this server's project. Keep project identity with all records, source IDs and citations. workspaceId disambiguates multiple editor workspace contexts. Unknown projects fail; no project is inferred from an ID or the UI selection.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "paths": {
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 1000
      }
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## contextory_cleanup_change

Apply only an explicitly user-authorized current cleanup plan with selected candidate IDs, exact revision, operationId and a natural-language authorization scope. UI and agent routines share this executor. Revalidates identity, contents, refs, retention and consumers before removal; overlapping selections count once. Worktrees are removed only through Git after reconciliation and branch retention. Protected/unknown targets, stale plans and denied access fail safely. Never stops processes, elevates or changes ACLs. get reads progress; retries reuse exact input/operation ID. Optional projectId selects an active workspace project from contextory_workspace_get for this call only; omission/current stays on this server's project. Keep project identity with all records, source IDs and citations. workspaceId disambiguates multiple editor workspace contexts. Unknown projects fail; no project is inferred from an ID or the UI selection.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "get",
        "apply"
      ]
    },
    "planId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "expectedRevision": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "maximum": 9007199254740991
    },
    "selected": {
      "maxItems": 1000,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "authorization": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "action",
    "planId"
  ],
  "additionalProperties": false
}
```

## contextory_release_integrations_get

Preview completed-worktree integration before an authorized release. Reports exact heads, completed tracked work, sessions/files and blockers. Active, dirty, unknown, unrelated or deployed checkouts remain separate. Preparing a release itself never merges refs. Optional projectId selects an active workspace project from contextory_workspace_get for this call only; omission/current stays on this server's project. Keep project identity with all records, source IDs and citations. workspaceId disambiguates multiple editor workspace contexts. Unknown projects fail; no project is inferred from an ID or the UI selection.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## contextory_release_integrations_change

Integrate selected eligible finished worktrees for an explicitly authorized release using the exact preview fingerprint and expected primary HEAD. Retains detached source branches and uses normal milestone/request readiness and verified merges. Moved refs, conflicts, missing checks or live work stop integration. Does not tag, publish, remove a worktree or discard files; reprepare the ordinary release plan only after final integration checks. Optional projectId selects an active workspace project from contextory_workspace_get for this call only; omission/current stays on this server's project. Keep project identity with all records, source IDs and citations. workspaceId disambiguates multiple editor workspace contexts. Unknown projects fail; no project is inferred from an ID or the UI selection.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "fingerprint": {
      "type": "string",
      "minLength": 64,
      "maxLength": 64
    },
    "expectedHead": {
      "type": "string",
      "pattern": "^[a-f0-9]{40,64}$"
    },
    "worktreeIds": {
      "minItems": 1,
      "maxItems": 100,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "authorization": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    },
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "fingerprint",
    "expectedHead",
    "worktreeIds",
    "authorization",
    "operationId"
  ],
  "additionalProperties": false
}
```

## lattix_projects_list

Compatibility portfolio read: list bundled Lattix projects, groups, placements and target IDs. project IDs are portfolio IDs; contextoryProjectId, when needed, selects the owning Contextory service separately. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "query": {
      "type": "string",
      "maxLength": 4000
    },
    "offset": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "type": "integer",
      "minimum": 1,
      "maximum": 100
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## lattix_project_get

Compatibility read of a portfolio project, metadata, documentation context and artifacts. projectId is the original Lattix UUID, not a Contextory ledger ID. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "projectId"
  ],
  "additionalProperties": false
}
```

## lattix_metadata_preview

Validate portfolio metadata and return its current/proposed values without writing. Metadata editing retains the project editor's confirmation flow. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "metadata": {},
    "evidence": {
      "maxItems": 40,
      "type": "array",
      "items": {
        "type": "string",
        "maxLength": 500
      }
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "projectId",
    "metadata"
  ],
  "additionalProperties": false
}
```

## lattix_dependencies_list

Read bundled Lattix provider/consumer dependency observations, optionally scoped to a portfolio project UUID. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "additionalProperties": false
}
```

## lattix_change_context_get

Read the retained version observations, changes and operation history for one Lattix dependency relationship. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "relationshipId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "relationshipId"
  ],
  "additionalProperties": false
}
```

## lattix_operation_plan

Preview a typed portfolio mutation with original Lattix inputs. Applying remains a distinct user-confirmed editor operation. Native/headless callers without a connected capable editor receive an explicit capability error. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "kind": {
      "type": "string",
      "enum": [
        "edit",
        "place",
        "add",
        "create",
        "saveMetadata",
        "dependency"
      ]
    },
    "projectId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "providerId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "targetId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "groupId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "metadata": {},
    "location": {
      "type": "string",
      "maxLength": 4096
    },
    "sourceIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "version": {
      "type": "string",
      "maxLength": 100
    },
    "interpreter": {
      "type": "string",
      "maxLength": 4096
    },
    "destination": {
      "type": "string",
      "maxLength": 4096
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "kind"
  ],
  "additionalProperties": false
}
```

## lattix_operation_apply

Request the connected project editor's confirmation for an exact current Lattix plan. Poll operation_get. No native or Contextory approval is fabricated. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "planId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "planId"
  ],
  "additionalProperties": false
}
```

## lattix_operation_get

Read a bundled Lattix operation's planned, review, running, done, declined or failed state. Editor-only operations require their originating editor window. Optional contextoryProjectId selects an active Contextory workspace project; projectId remains a portfolio UUID.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "planId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "contextoryProjectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "planId"
  ],
  "additionalProperties": false
}
```

## contextory_check_skip

Record an audited skip for an exact configured test recipe only when a human enabled that unchanged recipe in the project UI. Requires a reason, an active spec lease and the affected criteria; creates a source-bound waiver for each criterion, never passing evidence. Documentation, security, integrity, migration, release and storage recipes cannot be skipped. Optional projectId selects an active workspace project from contextory_workspace_get for this call only; omission/current stays on this server's project. Keep project identity with all records, source IDs and citations. workspaceId disambiguates multiple editor workspace contexts. Unknown projects fail; no project is inferred from an ID or the UI selection.

Advertised input schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "operationId": {
      "type": "string",
      "minLength": 8,
      "maxLength": 160
    },
    "specId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "leaseId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "recipeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "criteria": {
      "minItems": 1,
      "maxItems": 50,
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 160
      }
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 12000
    },
    "projectId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "workspaceId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160
    },
    "worktreeId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "description": "Verified checkout within this project; omission stays on the connected session's original checkout. Source and execution evidence remain checkout-specific."
    },
    "__contextoryNativePermit": {
      "type": "string",
      "minLength": 36,
      "maxLength": 36,
      "description": "Internal one-use value injected by the trusted Claude Code hook. Never set or copy manually."
    }
  },
  "required": [
    "operationId",
    "specId",
    "leaseId",
    "recipeId",
    "criteria",
    "reason"
  ],
  "additionalProperties": false
}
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

### scripts/documentation/build.py:140 — check_links

Signature and location

```python
check_links()
```

Check pages, images, exports and local anchors in the completed site.

### scripts/documentation/build.py:171 — export_markdown

Signature and location

```python
export_markdown()
```

Update only explicitly managed guides while preserving originals in the archive.

### scripts/documentation/build.py:186 — export_markdown.repository_link

Signature and location

```python
repository_link(match)
```

Adjust export links for the guide's repository location.

### scripts/documentation/build.py:214 — consumer_bundle

Signature and location

```python
consumer_bundle()
```

Generate the query bundle and include the distributed runtime's MIT license.

### scripts/documentation/build.py:222 — consumer_bundle.consumer_path

Signature and location

```python
consumer_path(root, relative)
```

Route the legacy corpus input to the explicitly selected verified site.

### scripts/documentation/build.py:252 — main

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
- src/contracts/project-tools.ts

