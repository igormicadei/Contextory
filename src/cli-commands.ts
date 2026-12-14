export const cliCommands = [
  ["help", "Show this command reference"],
  [
    "disk-usage [paths...]",
    "Inspect free space and generated workspace output",
  ],
  [
    "disk-audit <directory> [full]",
    "Rank generated output across a directory of projects",
  ],
  [
    "project-layout --root <directory> [--full]",
    "Audit documentation, tests, outputs, deployment and worktrees",
  ],
  ["index", "Refresh source knowledge"],
  ["context <task or symbol>", "Retrieve budgeted task context"],
  ["impact <source or record>", "Inspect related source and work records"],
  ["path <from> <to>", "Find a relationship path"],
  ["architecture", "Summarize subsystems and entry points"],
  ["import <workspace.json>", "Import a Graphify graph"],
  ["references", "List isolated reference codebases"],
  [
    "projects [group-id]",
    "List active workspace projects or coordinated branches",
  ],
  ["reference-add <folder>", "Register a local reference (optional --name)"],
  ["reference-remove <id>", "Detach a reference, leaving its source untouched"],
  [
    "versions [release-id]",
    "Current project version, commits and release history",
  ],
  [
    "release-prepare [bump] --notes-file <path>",
    "Plan a stable version with natural-language notes from included commits",
  ],
  [
    "release-apply <id> <rev>",
    "Create the planned version commit and annotated tag",
  ],
  [
    "release-publish <id> <rev>",
    "Publish only that tag using configured Git auth",
  ],
  ["release-recover <id> <rev>", "Resume an owned interrupted release"],
  ["release-cancel <id> <rev>", "Cancel an untouched release plan"],
  [
    "release-reconcile <id> <rev> <tag-object> <commit> <reason...>",
    "Reconcile verified refs in an existing release record",
  ],
  ["mcp", "Serve the same tools over stdio until EOF"],
] as const;
