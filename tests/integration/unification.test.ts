import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdir,
  readFile,
  writeFile,
  access,
  rename,
  symlink,
} from "node:fs/promises";
import { join } from "node:path";
import {
  application,
  agent,
  human,
  operationId,
  claimed,
  waitJob,
} from "../helpers";
import type { Entity } from "../../src/contracts/model";
import { ReleaseGit } from "../../src/releases/git";
import { Cleanup } from "../../src/storage/cleanup";
import { ProjectPortfolio } from "../../src/projects/service";
import { toolDefinitions } from "../../src/contracts/tools";
import {
  previewPortfolioImport,
  applyPortfolioImport,
} from "../../src/projects/migration";

async function repository(t: Parameters<typeof application>[0]) {
  const f = await application(t),
    git = new ReleaseGit(f.root);
  await writeFile(
    join(f.root, "contextory.git.json"),
    JSON.stringify({ schemaVersion: 1, baseBranch: "main", remote: null }),
  );
  await writeFile(join(f.root, ".gitignore"), ".out/\n.contextory-local/\n");
  await git.run(["init", "--initial-branch=main"]);
  await git.run(["config", "user.name", "Unification fixture"]);
  await git.run(["config", "user.email", "fixture@example.invalid"]);
  await git.run(["config", "commit.gpgsign", "false"]);
  await git.run(["add", "."]);
  await git.run(["commit", "-m", "Fixture baseline"]);
  f.cleanups.push(async () => {
    const listed = await f.app.worktrees.list();
    for (const wt of listed.worktrees.filter(
      (w) => !w.primary && !w.unavailable,
    )) {
      const work = new ReleaseGit(wt.root);
      // Test-authored source changes are retained in this disposable repository before Git retirement.
      await work.run(["add", "--all"]);
      if (await work.trackedDirty())
        await work.run([
          "commit",
          "-m",
          "Retain deterministic fixture changes",
        ]);
      await git.run(["worktree", "remove", wt.root]);
    }
  });
  const checkout = async (detached = false) => {
    const root = join(f.directory, "checkout-" + operationId().slice(0, 8));
    await git.run(
      detached
        ? ["worktree", "add", "--detach", root, "HEAD"]
        : [
            "worktree",
            "add",
            "-b",
            "task-" + operationId().slice(0, 8),
            root,
            "HEAD",
          ],
    );
    const wt = (await f.app.worktrees.list()).worktrees.find(
      (w) => w.root === root,
    )!;
    assert.ok(wt);
    return wt;
  };
  return { ...f, git, checkout };
}

test("unified MCP contracts preserve legacy portfolio IDs and expose explicit destructive cleanup", () => {
  const tools = toolDefinitions();
  for (const name of [
    "lattix_projects_list",
    "lattix_project_get",
    "lattix_metadata_preview",
    "lattix_dependencies_list",
    "lattix_change_context_get",
    "lattix_operation_plan",
    "lattix_operation_apply",
    "lattix_operation_get",
  ])
    assert.ok(tools.some((t) => t.name === name));
  const legacy = tools.find((t) => t.name === "lattix_project_get")!;
  assert.ok((legacy.inputSchema.required as string[]).includes("projectId"));
  assert.equal(legacy.inputSchema.properties.projectId.format, "uuid");
  assert.equal(
    legacy.inputSchema.properties.contextoryProjectId.type,
    "string",
  );
  assert.equal(
    tools.find((t) => t.name === "contextory_cleanup_plan")!.annotations
      .readOnlyHint,
    true,
  );
  assert.equal(
    tools.find((t) => t.name === "contextory_cleanup_change")!.annotations
      .destructiveHint,
    true,
  );
  assert.equal(
    tools.find((t) => t.name === "contextory_disk_usage_get")!.annotations
      .readOnlyHint,
    true,
  );
});

test("legacy collection migration preserves all metadata, placements and unknown compatible data", async (t) => {
  const f = await application(t),
    source = join(f.directory, "legacy"),
    destination = join(f.directory, "portfolio");
  await mkdir(source);
  const projectId = "b7cf4ccc-6ea8-48ca-995d-d9403feb1c4e";
  const data = {
    version: 1,
    projects: [
      {
        id: projectId,
        metadata: {
          projectId,
          slug: "legacy",
          title: "Legacy",
          description: "Purpose",
          translations: {
            en: { title: "Legacy" },
            "pt-BR": { title: "Legado" },
          },
          future: { preserve: true },
        },
        targets: [],
        summary: { en: "Summary", "pt-BR": "Resumo" },
      },
    ],
    groups: [{ id: "group", name: "Products" }],
    placements: [{ projectId, groupId: "group" }],
    dependencies: [],
    discovery: { ignored: ["local"], seen: [] },
    layout: { pins: ["project:" + projectId], order: {} },
    futureField: { preserve: 42 },
  };
  const raw = JSON.stringify(data);
  await writeFile(join(source, "catalog.json"), raw);
  const preview = await previewPortfolioImport(source, destination);
  assert.equal(preview.projects, 1);
  await applyPortfolioImport(preview);
  assert.deepEqual(
    JSON.parse(await readFile(join(destination, "catalog.json"), "utf8")),
    data,
  );
  assert.equal(await readFile(join(source, "catalog.json"), "utf8"), raw);
  const repeated = await previewPortfolioImport(source, destination);
  assert.equal(repeated.alreadyImported, true);
  await applyPortfolioImport(repeated);
  await writeFile(
    join(source, "catalog.json"),
    JSON.stringify({ ...data, futureField: { preserve: 43 } }),
  );
  await assert.rejects(applyPortfolioImport(repeated), {
    code: "STALE_MIGRATION",
  });
  assert.ok((await previewPortfolioImport(source, destination)).conflict);
});

test("linked checkouts have stable IDs, isolated source retrieval and verified path membership", async (t) => {
  const f = await repository(t),
    wt = await f.checkout();
  await writeFile(
    join(wt.root, "main.ts"),
    "export function hello() { return 99; }\n",
  );
  const list = (await f.call("contextory_worktree_get", {})) as any;
  assert.equal(list.worktrees.length, 2);
  assert.equal(
    list.worktrees.find((w: any) => w.id === wt.id).repositoryId,
    wt.repositoryId,
  );
  assert.equal(
    (await f.app.worktrees.list()).worktrees.find((w) => w.root === wt.root)!
      .id,
    wt.id,
  );
  const alternate = (await f.call("contextory_code_context_get", {
    worktreeId: wt.id,
    query: "hello",
    paths: ["main.ts"],
    budgetTokens: 1000,
  })) as any;
  assert.equal(alternate.worktree.id, wt.id);
  assert.match(JSON.stringify(alternate.symbols), /99/);
  const primary = (await f.call("contextory_code_context_get", {
    query: "hello",
    paths: ["main.ts"],
    budgetTokens: 1000,
  })) as any;
  assert.match(JSON.stringify(primary.symbols), /42/);
  assert.doesNotMatch(JSON.stringify(primary.symbols), /return 99/);
  await assert.rejects(
    f.call("contextory_code_context_get", {
      worktreeId: "unknown",
      query: "hello",
      paths: [],
      budgetTokens: 512,
    }),
    { code: "WORKTREE_UNAVAILABLE" },
  );
  const moved = wt.root + "-moved";
  await rename(wt.root, moved);
  await assert.rejects(f.app.worktrees.resolve(wt.id), {
    code: "WORKTREE_UNAVAILABLE",
  });
  await rename(moved, wt.root);
});

test("a spec attempt, its exact session and independent check evidence use the assigned checkout", async (t) => {
  const f = await repository(t),
    work = await claimed(f.call),
    wt = await f.checkout();
  const released = (await f.call("contextory_spec_lease", {
    action: "release",
    specId: work.spec.id,
    sessionId: work.session.id,
    leaseId: work.leaseId,
    operationId: operationId(),
  })) as Entity;
  const claimInput = {
    action: "claim",
    specId: work.spec.id,
    sessionId: work.session.id,
    expectedRevision: released.revision,
    worktreeId: wt.id,
    operationId: operationId(),
  };
  const spec = (await f.call("contextory_spec_lease", claimInput)) as Entity;
  assert.equal(spec.data.executionWorktreeId, wt.id);
  assert.deepEqual(await f.call("contextory_spec_lease", claimInput), spec);
  assert.equal(
    f.ledger.get(work.session.id).data.nativeSessionId,
    "native-session",
  );
  assert.equal(f.ledger.get(work.session.id).data.worktreeId, wt.id);
  f.app.checks.recipes = [
    {
      id: "cwd",
      name: "Checkout working directory",
      executable: process.execPath,
      args: ["-e", "console.log(process.cwd())"],
    },
  ];
  const job = (await f.call("contextory_check_run", {
    specId: spec.id,
    leaseId: (spec.data.lease as any).id,
    criteria: ["AC-1"],
    recipeId: "cwd",
    operationId: operationId(),
  })) as any;
  const result = await waitJob(f.call, job.jobId);
  assert.equal(result.state, "passed");
  const evidence = f.ledger.get(result.data.evidenceId);
  assert.equal((evidence.data.snapshot as any).worktreeId, wt.id);
  assert.match(
    String(evidence.data.detail),
    new RegExp(wt.root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  );
  const primary = (await f.app.worktrees.list()).worktrees.find(
    (w) => w.primary,
  )!;
  await assert.rejects(
    f.call("contextory_evidence_record", {
      specId: spec.id,
      leaseId: (spec.data.lease as any).id,
      worktreeId: primary.id,
      title: "Wrong checkout",
      detail: "Must not be accepted",
      result: "passed",
      criteria: ["AC-1"],
      operationId: operationId(),
    }),
    { code: "WRONG_WORKTREE" },
  );
  await assert.rejects(
    f.call("contextory_worktree_change", {
      action: "session",
      worktreeId: primary.id,
      sessionId: work.session.id,
      expectedRevision: f.ledger.get(work.session.id).revision,
      operationId: operationId(),
    }),
    { code: "WRONG_WORKTREE" },
  );
  await writeFile(
    join(wt.root, "checkout-only.ts"),
    "export const scoped = 7;\n",
  );
  const entry = (await f.call("contextory_catalog_change", {
    action: "create",
    specId: spec.id,
    leaseId: (spec.data.lease as any).id,
    content: {
      category: "file",
      title: "Checkout-owned source",
      description: "Only present in the assigned checkout.",
      sources: [{ path: "checkout-only.ts" }],
      tests: [],
    },
    autoApprove: true,
    compatibility: "preserved",
    impact: "implementation",
    decisionIds: [],
    reason:
      "Observe assigned checkout source without attributing it to the primary root.",
    operationId: operationId(),
  })) as Entity;
  assert.equal((entry.data.fingerprints as any[])[0].worktreeId, wt.id);
  assert.equal((await f.app.catalog.freshness(entry)).state, "current");
});

async function garbage(
  t: Parameters<typeof application>[0],
  probe?: ConstructorParameters<typeof Cleanup>[2],
) {
  const f = await repository(t);
  await mkdir(join(f.root, ".out", "nested"), { recursive: true });
  await writeFile(join(f.root, ".out", "first.bin"), "abc");
  await writeFile(join(f.root, ".out", "nested", "second.bin"), "12345");
  await writeFile(
    join(f.root, "contextory.storage.json"),
    JSON.stringify({
      schemaVersion: 1,
      generated: [
        {
          path: ".out",
          reason: "Deterministic test output",
          recreate: "npm test",
          kind: "generated",
        },
      ],
    }),
  );
  return {
    ...f,
    cleanup: new Cleanup(
      f.ledger,
      f.app.worktrees,
      probe ?? (async () => ({ verified: true, holders: [] })),
    ),
  };
}

test("cleanup normalizes overlapping selections, reaudits volume and retries without deleting recreated data", async (t) => {
  let probes = 0;
  const f = await garbage(t, async () => {
    probes++;
    return { verified: true, holders: [] };
  });
  const plan = await f.cleanup.plan({ paths: [".out"] });
  assert.equal(plan.nodes[0].bytes, 8);
  assert.equal(plan.nodes[0].files, 2);
  assert.equal(plan.nodes[0].eligible, true);
  const nested = plan.nodes.find((n) => n.path === ".out/nested")!;
  assert.equal(nested.bytes, 5);
  const input = {
    planId: plan.id,
    expectedRevision: plan.revision,
    selected: [plan.nodes[0].id, nested.id],
    operationId: operationId(),
    authorization: "The user authorized removing these fixture outputs.",
  };
  const result = await f.cleanup.apply(input, agent);
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].bytes, 8);
  assert.equal(result.results[0].state, "removed");
  assert.ok(result.volume?.availableBytes);
  assert.ok(probes >= 3);
  await assert.rejects(access(join(f.root, ".out")));
  await access(join(f.root, "main.ts"));
  await mkdir(join(f.root, ".out"));
  await writeFile(join(f.root, ".out", "new-user-data"), "keep");
  assert.deepEqual(await f.cleanup.apply(input, agent), result);
  assert.equal(
    await readFile(join(f.root, ".out", "new-user-data"), "utf8"),
    "keep",
  );
});

test("cleanup refuses changed content, protected files, unknown consumers and path escapes", async (t) => {
  const f = await garbage(t),
    plan = await f.cleanup.plan({ paths: [".out"] });
  await writeFile(join(f.root, ".out", "first.bin"), "changed");
  await assert.rejects(
    f.cleanup.apply(
      {
        planId: plan.id,
        expectedRevision: plan.revision,
        selected: [plan.nodes[0].id],
        operationId: operationId(),
        authorization: "Authorized fixture cleanup",
      },
      agent,
    ),
    { code: "STALE_PLAN" },
  );
  await access(join(f.root, ".out", "nested", "second.bin"));
  await f.git.run(["add", "-f", ".out/first.bin"]);
  await f.git.run(["commit", "-m", "Protected tracked fixture"]);
  const tracked = await f.cleanup.plan({ paths: [".out"] });
  assert.equal(tracked.nodes[0].eligible, false);
  assert.match(tracked.nodes[0].reason, /tracked/);
  const unknown = new Cleanup(f.ledger, f.app.worktrees, async () => ({
    verified: false,
    holders: [],
    reason: "Inspection unavailable",
  }));
  const protectedPlan = await unknown.plan({ paths: [".out"] });
  assert.equal(protectedPlan.nodes[0].eligible, false);
  assert.match(protectedPlan.nodes[0].reason, /Inspection unavailable/);
  await assert.rejects(f.cleanup.plan({ paths: ["../outside"] }), {
    code: "INVALID_PATH",
  });
});

test("cleanup detects a junction swap and a consumer appearing after analysis", async (t) => {
  let busy = false;
  const f = await garbage(t, async () => ({
    verified: true,
    holders: busy ? [{ pid: 1234, description: "Fixture consumer" }] : [],
  }));
  const plan = await f.cleanup.plan({ paths: [".out"] });
  busy = true;
  await assert.rejects(
    f.cleanup.apply(
      {
        planId: plan.id,
        expectedRevision: plan.revision,
        selected: [plan.nodes[0].id],
        operationId: operationId(),
        authorization: "Authorized fixture cleanup",
      },
      agent,
    ),
    { code: "ACTIVE_CONSUMER" },
  );
  busy = false;
  const outside = join(f.directory, "outside");
  await mkdir(outside);
  await writeFile(join(outside, "private.txt"), "preserve");
  await rename(join(f.root, ".out"), join(f.root, ".original-output"));
  await symlink(
    outside,
    join(f.root, ".out"),
    process.platform === "win32" ? "junction" : "dir",
  );
  await assert.rejects(
    f.cleanup.apply(
      {
        planId: plan.id,
        expectedRevision: plan.revision,
        selected: [plan.nodes[0].id],
        operationId: operationId(),
        authorization: "Authorized fixture cleanup",
      },
      agent,
    ),
    { code: "LINKED_PATH" },
  );
  assert.equal(
    await readFile(join(outside, "private.txt"), "utf8"),
    "preserve",
  );
});

test("finished clean detached checkouts retire through Git with a retained branch; dirty work stays", async (t) => {
  const f = await repository(t),
    clean = await f.checkout(true),
    dirty = await f.checkout(true);
  await writeFile(join(dirty.root, "local-user-data.txt"), "preserve");
  const cleanup = new Cleanup(f.ledger, f.app.worktrees, async () => ({
    verified: true,
    holders: [],
  }));
  const plan = await cleanup.plan({ paths: [] }),
    candidate = plan.nodes.find((n) => n.worktreeId === clean.id)!;
  assert.equal(candidate.eligible, true);
  assert.equal(
    plan.nodes.find((n) => n.worktreeId === dirty.id)!.eligible,
    false,
  );
  const applied = await cleanup.apply(
    {
      planId: plan.id,
      expectedRevision: plan.revision,
      selected: [candidate.id],
      operationId: operationId(),
      authorization:
        "The user authorized retiring this reconciled fixture checkout.",
    },
    agent,
  );
  assert.equal(applied.results[0].state, "removed");
  assert.equal(
    (await f.app.worktrees.list()).worktrees.some((w) => w.id === clean.id),
    false,
  );
  assert.equal(
    await f.git.run([
      "rev-parse",
      `refs/heads/worktree-retained/${clean.id}/${clean.head.slice(0, 12)}`,
    ]),
    clean.head,
  );
  assert.equal(
    await readFile(join(dirty.root, "local-user-data.txt"), "utf8"),
    "preserve",
  );
});

test("headless portfolio reads stay available and editor mutations report their capability gap", async (t) => {
  const f = await application(t);
  const list = (await f.call("lattix_projects_list", {})) as any;
  assert.deepEqual(list.projects, []);
  await assert.rejects(
    f.call("lattix_operation_plan", { kind: "create", location: f.root }),
    { code: "EDITOR_UNAVAILABLE" },
  );
  const schema = toolDefinitions().find((t) => t.name === "lattix_project_get")!
    .inputSchema as any;
  assert.ok(schema.required.includes("projectId"));
  const directory = join(f.directory, "shared-portfolio");
  await mkdir(directory);
  await writeFile(
    join(directory, "catalog.json"),
    JSON.stringify({
      version: 1,
      projects: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          metadata: {
            schemaVersion: 1,
            title: "Retained collection",
            slug: "retained",
            description: "Preserved after detach",
          },
          targets: [],
        },
      ],
      groups: [],
      placements: [],
      dependencies: [],
      discovery: { ignored: [], seen: [] },
    }),
  );
  f.app.portfolio.configure("fixture-editor", directory);
  f.app.portfolio.configure("fixture-editor", undefined);
  const restarted = new ProjectPortfolio(f.storage, f.ledger);
  assert.equal(
    ((await restarted.call("lattix_projects_list", {})) as any).projects[0]
      .metadata.title,
    "Retained collection",
  );
});

test("a completed detached task integrates through milestone and request branches before release preparation", async (t) => {
  const f = await repository(t);
  await writeFile(
    join(f.root, "package.json"),
    JSON.stringify({ name: "unification-fixture", version: "1.0.0" }),
  );
  await f.git.run(["add", "package.json"]);
  await f.git.run(["commit", "-m", "Fixture version"]);
  const work = await claimed(f.call);
  const released = (await f.call("contextory_spec_lease", {
    action: "release",
    specId: work.spec.id,
    sessionId: work.session.id,
    leaseId: work.leaseId,
    operationId: operationId(),
  })) as Entity;
  const branch = (f.ledger.get(work.milestone.id).data.git as any).branch;
  await f.git.run(["switch", "main"]);
  const root = join(f.directory, "finished-task");
  await f.git.run(["worktree", "add", root, branch]);
  const wt = (await f.app.worktrees.list()).worktrees.find(
    (w) => w.root === root,
  )!;
  const spec = (await f.call("contextory_spec_lease", {
    action: "claim",
    specId: work.spec.id,
    sessionId: work.session.id,
    expectedRevision: released.revision,
    worktreeId: wt.id,
    operationId: operationId(),
  })) as Entity;
  const leaseId = (spec.data.lease as any).id;
  await writeFile(
    join(root, "main.ts"),
    "export function hello() { return 101; }\n",
  );
  f.app.checks.recipes = [
    {
      id: "implementation",
      name: "Observe the implemented result",
      executable: process.execPath,
      args: [
        "-e",
        "const fs=require('fs');if(!fs.readFileSync('main.ts','utf8').includes('return 101'))process.exit(1)",
      ],
    },
  ];
  const job = (await f.call("contextory_check_run", {
    specId: spec.id,
    leaseId,
    recipeId: "implementation",
    criteria: ["AC-1"],
    operationId: operationId(),
  })) as any;
  const check = await waitJob(f.call, job.jobId);
  assert.equal(check.state, "passed");
  await f.call("contextory_outcome_submit", {
    specId: spec.id,
    leaseId,
    expectedRevision: f.ledger.get(spec.id).revision,
    summary: "The checkout implementation is verified.",
    issuesSummary: "No unresolved issues.",
    decisionsSummary: "Use the assigned checkout.",
    limitations: "Fixture only.",
    report: "Independent behavior check passed in the assigned checkout.",
    changelog: "Implement the observed behavior.",
    criteria: [{ criterionId: "AC-1", evidenceIds: [check.data.evidenceId] }],
    operationId: operationId(),
  });
  const completed = (await f.call("contextory_spec_change", {
    action: "complete",
    id: spec.id,
    expectedRevision: f.ledger.get(spec.id).revision,
    operationId: operationId(),
  })) as Entity;
  assert.equal(completed.state, "completed");
  const taskGit = new ReleaseGit(root),
    sourceHead = await taskGit.head();
  await taskGit.run(["switch", "--detach"]);
  const session = f.ledger.get(work.session.id);
  await f.call(
    "contextory_worktree_change",
    {
      action: "end-session",
      worktreeId: wt.id,
      sessionId: session.id,
      expectedRevision: session.revision,
      reason:
        "User confirms this exact session has finished using the fixture checkout.",
      operationId: operationId(),
    },
    human,
  );
  const preview = (await f.call(
    "contextory_release_integrations_get",
    {},
  )) as any;
  assert.equal(
    preview.worktrees.find((w: any) => w.id === wt.id).eligible,
    true,
  );
  await assert.rejects(f.app.releases.beforePrepare!(), {
    code: "WORKTREE_INTEGRATION_PENDING",
  });
  const input = {
    fingerprint: preview.fingerprint,
    expectedHead: preview.head,
    worktreeIds: [wt.id],
    authorization:
      "The user authorized integrating the completed fixture for release.",
    operationId: operationId(),
  };
  const integrated = (await f.call(
    "contextory_release_integrations_change",
    input,
  )) as any;
  assert.equal(await f.git.branch(), "main");
  assert.match(await readFile(join(f.root, "main.ts"), "utf8"), /return 101/);
  assert.equal(
    await f.git.run(["merge-base", "--is-ancestor", sourceHead, "HEAD"]),
    "",
  );
  assert.deepEqual(
    await f.call("contextory_release_integrations_change", input),
    integrated,
  );
  assert.equal(f.ledger.get(work.milestone.id).state, "completed");
  assert.equal(f.ledger.get(work.request.id).state, "completed");
  const release = (await f.call("contextory_release_prepare", {
    bump: "patch",
    releaseNotes:
      "This release includes the verified implementation from the completed project checkout.",
    operationId: operationId(),
  })) as Entity;
  assert.equal(release.state, "prepared");
  assert.ok((release.data.commits as any[]).some((c) => c.hash === sourceHead));
  assert.equal(
    (await f.app.worktrees.inspect()).worktrees.find((w) => w.id === wt.id)!
      .canRetire,
    true,
  );
});
