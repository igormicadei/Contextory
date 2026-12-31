import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { application, operationId, waitJob, human } from "../helpers";
import { ReleaseGit } from "../../src/releases/git";
import type { Entity } from "../../src/contracts/model";

async function gitProject(t: Parameters<typeof application>[0], remote = true) {
  const f = await application(t);
  const git = new ReleaseGit(f.root);
  await git.run(["init", "--initial-branch=main"]);
  await git.run(["config", "user.email", "fixture@example.invalid"]);
  await git.run(["config", "user.name", "Request workflow fixture"]);
  await git.run(["config", "commit.gpgsign", "false"]);
  await git.run(["add", "main.ts"]);
  await git.run(["commit", "-m", "Initial commit"]);
  const baseSha = await git.head();
  let bare: ReleaseGit | undefined;
  if (remote) {
    const path = join(f.directory, "remote.git");
    await mkdir(path);
    bare = new ReleaseGit(path);
    await bare.run(["init", "--bare", "--initial-branch=main"]);
    await git.run(["remote", "add", "origin", path]);
  }
  return { ...f, git, bare, baseSha };
}

async function completeSingleSpec(f: Awaited<ReturnType<typeof gitProject>>) {
  const request = (await f.call("contextory_request_change", {
    operationId: operationId(),
    action: "create",
    title: "Git workflow",
    description: "Track and merge the requested work through Git.",
  })) as Entity;
  const milestone = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "milestone",
    parentId: request.id,
    title: "Implementation",
  })) as Entity;
  let spec = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "create",
    parentId: milestone.id,
    title: "Implement the change",
    criteria: ["The implementation is recorded and verified"],
    paths: ["main.ts"],
  })) as Entity;
  const session = (await f.call("contextory_session_attach", {
    operationId: operationId(),
    nativeSessionId: "git-workflow-test-session",
  })) as Entity;
  spec = (await f.call("contextory_spec_lease", {
    operationId: operationId(),
    action: "claim",
    specId: spec.id,
    sessionId: session.id,
    expectedRevision: spec.revision,
  })) as Entity;
  const leaseId = (spec.data.lease as { id: string }).id;
  await writeFile(
    join(f.root, "main.ts"),
    "export const implemented = true;\n",
  );
  f.app.checks.recipes = [
    {
      id: "verify",
      name: "Implementation check",
      executable: process.execPath,
      args: ["-e", 'console.log("verified")'],
    },
  ];
  const check = (await f.call("contextory_check_run", {
    operationId: operationId(),
    specId: spec.id,
    leaseId,
    recipeId: "verify",
    criteria: ["AC-1"],
  })) as { jobId: string };
  const evidence = await waitJob(f.call, check.jobId);
  assert.equal(evidence.state, "passed");
  await f.call("contextory_outcome_submit", {
    operationId: operationId(),
    specId: spec.id,
    leaseId,
    expectedRevision: f.ledger.get(spec.id).revision,
    summary: "The implementation is complete.",
    issuesSummary: "No unresolved issues.",
    decisionsSummary: "No additional decisions.",
    limitations: "No known limitations.",
    report: "The configured independent check passed.",
    changelog: "Record the verified implementation.",
    criteria: [
      { criterionId: "AC-1", evidenceIds: [evidence.data.evidenceId] },
    ],
  });
  const completed = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "complete",
    id: spec.id,
    expectedRevision: f.ledger.get(spec.id).revision,
  })) as Entity;
  return { request, milestone, spec: completed };
}

async function mergeCompletedMilestone(
  f: Awaited<ReturnType<typeof gitProject>>,
  milestoneId: string,
) {
  const milestone = f.ledger.get(milestoneId);
  const branch = (milestone.data.git as { branch: string }).branch;
  const headSha = await f.git.run(["rev-parse", `refs/heads/${branch}`]);
  const ready = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: milestone.id,
    expectedRevision: milestone.revision,
    headSha,
    ready: true,
    summary: "The completed milestone is ready for its request branch.",
  })) as Entity;
  await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "merge",
    targetId: milestone.id,
    expectedRevision: ready.revision,
    headSha,
  });
}

test("requests and milestones get exact refs, completed specs get pushed commits, and both merges require agent readiness", async (t) => {
  const f = await gitProject(t);
  const work = await completeSingleSpec(f);
  const requestBranch = `req-${work.request.id.slice(4, 12).toLowerCase()}`;
  const milestoneBranch = `ms-${work.milestone.id.slice(3, 11).toLowerCase()}`;
  assert.equal(
    work.request.data.git && (work.request.data.git as any).branch,
    requestBranch,
  );
  assert.equal((work.milestone.data.git as any).branch, milestoneBranch);
  assert.equal(
    (work.milestone.data.git as any).baseSha,
    (work.request.data.git as any).headSha,
  );

  const commit = work.spec.data.git as {
    branch: string;
    commitSha: string;
    commitParent: string;
    remoteSha: string;
  };
  assert.equal(commit.branch, milestoneBranch);
  assert.match(commit.commitSha, /^[a-f0-9]{40}$/);
  assert.match(commit.commitParent, /^[a-f0-9]{40}$/);
  assert.equal(commit.remoteSha, commit.commitSha);
  assert.equal(
    await f.git.run(["rev-parse", `refs/heads/${milestoneBranch}`]),
    commit.commitSha,
  );
  assert.equal(
    await f.bare!.run(["rev-parse", `refs/heads/${milestoneBranch}`]),
    commit.commitSha,
  );
  assert.match(
    await f.git.run(["show", "-s", "--format=%s", commit.commitSha]),
    new RegExp(work.spec.id),
  );

  const milestoneHead = await f.git.run([
    "rev-parse",
    `refs/heads/${milestoneBranch}`,
  ]);
  const scratch = join(f.root, "uncommitted.txt");
  await writeFile(scratch, "keep this unrelated untracked file\n");
  await assert.rejects(
    f.call(
      "contextory_git_change",
      {
        operationId: operationId(),
        action: "ready",
        targetId: work.milestone.id,
        expectedRevision: f.ledger.get(work.milestone.id).revision,
        headSha: milestoneHead,
        ready: true,
        summary: "All requirements are complete.",
      },
      human,
    ),
    { code: "AGENT_READINESS_REQUIRED" },
  );
  const milestoneReady = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: work.milestone.id,
    expectedRevision: f.ledger.get(work.milestone.id).revision,
    headSha: milestoneHead,
    ready: true,
    summary: "All criteria and checks are complete; no more work is needed.",
  })) as Entity;
  assert.equal(
    typeof milestoneReady.revision,
    "number",
    JSON.stringify(milestoneReady),
  );
  assert.equal(
    (milestoneReady.data.git as any).readiness.headSha,
    milestoneHead,
  );
  assert.equal(
    await readFile(scratch, "utf8"),
    "keep this unrelated untracked file\n",
  );
  const milestoneMerge = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "merge",
    targetId: work.milestone.id,
    expectedRevision: milestoneReady.revision,
    headSha: milestoneHead,
  })) as { mergeSha: string; branch: string };
  assert.equal(milestoneMerge.branch, requestBranch);
  assert.equal(
    await f.git.run(["rev-parse", `refs/heads/${requestBranch}`]),
    milestoneMerge.mergeSha,
  );
  assert.equal(
    await f.bare!.run(["rev-parse", `refs/heads/${requestBranch}`]),
    milestoneMerge.mergeSha,
  );
  assert.equal(f.ledger.get(work.milestone.id).state, "completed");
  const completionTime = f.ledger.get(work.milestone.id).data.completedAt;
  assert.equal(typeof completionTime, "string");
  assert.ok(Number.isFinite(Date.parse(String(completionTime))));
  await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "sync",
    targetId: work.milestone.id,
  });
  assert.equal(
    f.ledger.get(work.milestone.id).data.completedAt,
    completionTime,
  );

  const duplicate = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "milestone",
    parentId: work.request.id,
    title: "Cancelled empty duplicate",
  })) as Entity;
  const cancelledDuplicate = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "cancel",
    id: duplicate.id,
    expectedRevision: duplicate.revision,
    reason: "The completed milestone already covers this scope.",
  })) as Entity;
  assert.equal(cancelledDuplicate.state, "cancelled");

  const requestHead = await f.git.run([
    "rev-parse",
    `refs/heads/${requestBranch}`,
  ]);
  const requestReady = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: work.request.id,
    expectedRevision: f.ledger.get(work.request.id).revision,
    headSha: requestHead,
    ready: true,
    summary: "Every milestone is merged; no more work is needed.",
  })) as Entity;
  const requestMerge = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "merge",
    targetId: work.request.id,
    expectedRevision: requestReady.revision,
    headSha: requestHead,
  })) as { mergeSha: string; branch: string };
  assert.equal(requestMerge.branch, "main");
  assert.equal(
    await f.git.run(["rev-parse", "refs/heads/main"]),
    requestMerge.mergeSha,
  );
  assert.equal(
    await f.bare!.run(["rev-parse", "refs/heads/main"]),
    requestMerge.mergeSha,
  );
  assert.equal(f.ledger.get(work.request.id).state, "completed");
  assert.equal(f.ledger.get(duplicate.id).state, "cancelled");
  assert.equal(
    await readFile(scratch, "utf8"),
    "keep this unrelated untracked file\n",
  );
});

test("request branch creation preserves unrelated untracked root files", async (t) => {
  const f = await gitProject(t);
  const scratch = join(f.root, "cleanup-orphan-checkout.ps1");
  await writeFile(scratch, "user-run cleanup script\n");
  const request = (await f.call("contextory_request_change", {
    operationId: operationId(),
    action: "create",
    title: "Preserve untracked files",
    description:
      "Create the managed request branch without relocating user files.",
  })) as Entity;
  assert.equal(
    await f.git.branch(),
    (request.data.git as { branch: string }).branch,
  );
  assert.equal(await readFile(scratch, "utf8"), "user-run cleanup script\n");
  assert.equal(
    await f.git.run(["ls-files", "--", "cleanup-orphan-checkout.ps1"]),
    "",
  );
});

test("branch switching refuses an untracked path conflict without changing its contents", async (t) => {
  const f = await gitProject(t);
  const request = (await f.call("contextory_request_change", {
    operationId: operationId(),
    action: "create",
    title: "Preserve conflicting untracked data",
    description:
      "Git must protect a file that exists only on the destination branch.",
  })) as Entity;
  const branch = (request.data.git as { branch: string }).branch;
  const destinationFile = join(f.root, "branch-only.txt");
  await writeFile(destinationFile, "committed destination content\n");
  await f.git.run(["add", "branch-only.txt"]);
  await f.git.run(["commit", "-m", "Add destination-only file"]);
  await f.git.run([
    "push",
    "origin",
    `refs/heads/${branch}:refs/heads/${branch}`,
  ]);
  await f.git.run(["switch", "main"]);
  await writeFile(destinationFile, "preserve this untracked user content\n");

  await assert.rejects(
    f.call("contextory_git_change", {
      operationId: operationId(),
      action: "sync",
      targetId: request.id,
    }),
    { code: "GIT_FAILED" },
  );
  assert.equal(await f.git.branch(), "main");
  assert.equal(
    await readFile(destinationFile, "utf8"),
    "preserve this untracked user content\n",
  );
});

test("reconciles an exact external PR merge despite tracked edits and a root cleanup script", async (t) => {
  const f = await gitProject(t);
  const work = await completeSingleSpec(f);
  await mergeCompletedMilestone(f, work.milestone.id);
  const cleanupScript = join(f.root, "cleanup-release-docs-site.ps1");
  await writeFile(cleanupScript, "user-run cleanup script\n");
  const requestGit = f.ledger.get(work.request.id).data.git as {
    branch: string;
    headSha: string;
  };
  const requestHead = await f.git.run([
    "rev-parse",
    `refs/heads/${requestGit.branch}`,
  ]);
  const ready = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: work.request.id,
    expectedRevision: f.ledger.get(work.request.id).revision,
    headSha: requestHead,
    ready: true,
    summary:
      "All milestones are merged and the request is ready for its pull request.",
  })) as Entity;
  const base = await f.git.run(["rev-parse", "refs/heads/main"]);
  const tree = await f.git.run([
    "merge-tree",
    "--write-tree",
    base,
    requestHead,
  ]);
  const pullRequestMerge = await f.git.run([
    "commit-tree",
    tree,
    "-p",
    base,
    "-p",
    requestHead,
    "-m",
    "Merge pull request #32 from example/fix",
  ]);
  await f.git.run(["update-ref", "refs/heads/main", pullRequestMerge, base]);
  await f.git.run(["push", "origin", "refs/heads/main:refs/heads/main"]);
  await unlink(join(f.root, "main.ts"));

  const merged = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "merge",
    targetId: work.request.id,
    expectedRevision: ready.revision,
    headSha: requestHead,
  })) as { mergeSha: string; remoteSha: string; status: string };
  assert.equal(merged.mergeSha, pullRequestMerge);
  assert.equal(merged.remoteSha, pullRequestMerge);
  assert.equal(merged.status, "pushed");
  assert.equal(f.ledger.get(work.request.id).state, "completed");
  assert.equal(
    await f.git.run(["rev-parse", "refs/heads/main^{tree}"]),
    await f.git.run([`rev-parse`, `${requestHead}^{tree}`]),
  );
  assert.equal(await f.git.branch(), requestGit.branch);
  assert.match(await f.git.dirty(), /main\.ts/);
  assert.equal(
    await readFile(cleanupScript, "utf8"),
    "user-run cleanup script\n",
  );
});

test("does not classify a squash merge as the exact request merge", async (t) => {
  const f = await gitProject(t);
  const work = await completeSingleSpec(f);
  await mergeCompletedMilestone(f, work.milestone.id);
  const branch = (f.ledger.get(work.request.id).data.git as { branch: string })
    .branch;
  const sourceHead = await f.git.run(["rev-parse", `refs/heads/${branch}`]);
  const ready = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: work.request.id,
    expectedRevision: f.ledger.get(work.request.id).revision,
    headSha: sourceHead,
    ready: true,
    summary: "The request is ready for the configured merge check.",
  })) as Entity;
  const base = await f.git.run(["rev-parse", "refs/heads/main"]);
  const sourceTree = await f.git.run(["rev-parse", `${sourceHead}^{tree}`]);
  const squash = await f.git.run([
    "commit-tree",
    sourceTree,
    "-p",
    base,
    "-m",
    "Squash pull request #32",
  ]);
  await f.git.run(["update-ref", "refs/heads/main", squash, base]);
  await f.git.run(["push", "origin", "refs/heads/main:refs/heads/main"]);

  await assert.rejects(
    f.call("contextory_git_change", {
      operationId: operationId(),
      action: "merge",
      targetId: work.request.id,
      expectedRevision: ready.revision,
      headSha: sourceHead,
    }),
    { code: "GIT_MERGE_UNTRACKED" },
  );
  assert.equal(f.ledger.get(work.request.id).state, "active");
});

test("does not reconcile an external merge whose tree differs from Git's merge result", async (t) => {
  const f = await gitProject(t);
  const work = await completeSingleSpec(f);
  await mergeCompletedMilestone(f, work.milestone.id);
  const request = f.ledger.get(work.request.id);
  const branch = (request.data.git as { branch: string }).branch;
  const sourceHead = await f.git.run(["rev-parse", `refs/heads/${branch}`]);
  const ready = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: request.id,
    expectedRevision: request.revision,
    headSha: sourceHead,
    ready: true,
    summary: "The request is ready for exact merge verification.",
  })) as Entity;
  const base = await f.git.run(["rev-parse", "refs/heads/main"]);
  const baseTree = await f.git.run(["rev-parse", `${base}^{tree}`]);
  const alteredMerge = await f.git.run([
    "commit-tree",
    baseTree,
    "-p",
    base,
    "-p",
    sourceHead,
    "-m",
    "External merge with an altered tree",
  ]);
  await f.git.run(["update-ref", "refs/heads/main", alteredMerge, base]);
  await f.git.run(["push", "origin", "refs/heads/main:refs/heads/main"]);

  await assert.rejects(
    f.call("contextory_git_change", {
      operationId: operationId(),
      action: "merge",
      targetId: request.id,
      expectedRevision: ready.revision,
      headSha: sourceHead,
    }),
    { code: "GIT_MERGE_UNTRACKED" },
  );
  assert.equal(f.ledger.get(request.id).state, "active");
});

test("blocks ambiguous external merges with the exact same source head", async (t) => {
  const f = await gitProject(t);
  const work = await completeSingleSpec(f);
  await mergeCompletedMilestone(f, work.milestone.id);
  const request = f.ledger.get(work.request.id);
  const branch = (request.data.git as { branch: string }).branch;
  const sourceHead = await f.git.run(["rev-parse", `refs/heads/${branch}`]);
  const ready = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: request.id,
    expectedRevision: request.revision,
    headSha: sourceHead,
    ready: true,
    summary: "The request is ready for exact merge verification.",
  })) as Entity;
  const base = await f.git.run(["rev-parse", "refs/heads/main"]);
  const tree = await f.git.run([
    "merge-tree",
    "--write-tree",
    base,
    sourceHead,
  ]);
  const firstMerge = await f.git.run([
    "commit-tree",
    tree,
    "-p",
    base,
    "-p",
    sourceHead,
    "-m",
    "External merge candidate one",
  ]);
  const secondMerge = await f.git.run([
    "commit-tree",
    tree,
    "-p",
    base,
    "-p",
    sourceHead,
    "-m",
    "External merge candidate two",
  ]);
  const destination = await f.git.run([
    "commit-tree",
    tree,
    "-p",
    firstMerge,
    "-p",
    secondMerge,
    "-m",
    "Combine both external merge histories",
  ]);
  await f.git.run(["update-ref", "refs/heads/main", destination, base]);
  await f.git.run(["push", "origin", "refs/heads/main:refs/heads/main"]);

  await assert.rejects(
    f.call("contextory_git_change", {
      operationId: operationId(),
      action: "merge",
      targetId: request.id,
      expectedRevision: ready.revision,
      headSha: sourceHead,
    }),
    { code: "GIT_MERGE_AMBIGUOUS" },
  );
  assert.equal(f.ledger.get(request.id).state, "active");
});

test("a cancelled milestone with a spec still blocks request readiness", async (t) => {
  const f = await gitProject(t);
  const work = await completeSingleSpec(f);
  const milestoneBranch = (work.milestone.data.git as { branch: string })
    .branch;
  const milestoneHead = await f.git.run([
    "rev-parse",
    `refs/heads/${milestoneBranch}`,
  ]);
  const milestoneReady = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: work.milestone.id,
    expectedRevision: f.ledger.get(work.milestone.id).revision,
    headSha: milestoneHead,
    ready: true,
    summary: "The completed milestone is ready for its verified merge.",
  })) as Entity;
  await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "merge",
    targetId: work.milestone.id,
    expectedRevision: milestoneReady.revision,
    headSha: milestoneHead,
  });

  const cancelledMilestone = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "milestone",
    parentId: work.request.id,
    title: "Cancelled milestone with recorded work",
  })) as Entity;
  const childSpec = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "create",
    parentId: cancelledMilestone.id,
    title: "Previously scoped work",
    criteria: ["The original scope is retained in history"],
    paths: ["main.ts"],
  })) as Entity;
  const cancelled = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "cancel",
    id: cancelledMilestone.id,
    expectedRevision: cancelledMilestone.revision,
    reason: "The scope was superseded after recording its specification.",
  })) as Entity;
  assert.equal(cancelled.state, "cancelled");
  assert.equal(f.ledger.get(childSpec.id).state, "cancelled");

  const requestBranch = (work.request.data.git as { branch: string }).branch;
  const requestHead = await f.git.run([
    "rev-parse",
    `refs/heads/${requestBranch}`,
  ]);
  await assert.rejects(
    f.call("contextory_git_change", {
      operationId: operationId(),
      action: "ready",
      targetId: work.request.id,
      expectedRevision: f.ledger.get(work.request.id).revision,
      headSha: requestHead,
      ready: true,
      summary: "Check that cancelled work with a spec remains a blocker.",
    }),
    { code: "GIT_CHILDREN_OPEN" },
  );
});

test("a request with only empty cancelled milestones still cannot merge", async (t) => {
  const f = await gitProject(t);
  const request = (await f.call("contextory_request_change", {
    operationId: operationId(),
    action: "create",
    title: "Cancelled-only request",
    description: "Keep the completed-milestone requirement intact.",
  })) as Entity;
  const milestone = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "milestone",
    parentId: request.id,
    title: "Empty cancelled milestone",
  })) as Entity;
  const cancelled = (await f.call("contextory_spec_change", {
    operationId: operationId(),
    action: "cancel",
    id: milestone.id,
    expectedRevision: milestone.revision,
    reason: "No implementation work was created for this milestone.",
  })) as Entity;
  assert.equal(cancelled.state, "cancelled");

  const branch = (request.data.git as { branch: string }).branch;
  const head = await f.git.run(["rev-parse", `refs/heads/${branch}`]);
  await assert.rejects(
    f.call("contextory_git_change", {
      operationId: operationId(),
      action: "ready",
      targetId: request.id,
      expectedRevision: f.ledger.get(request.id).revision,
      headSha: head,
      ready: true,
      summary: "Check that a completed, merged milestone remains required.",
    }),
    { code: "GIT_CHILDREN_OPEN" },
  );
});

test("a changed milestone head invalidates readiness and cannot be merged", async (t) => {
  const f = await gitProject(t, false);
  const work = await completeSingleSpec(f);
  assert.equal((work.spec.data.git as any).status, "local-only");
  const branch = (work.milestone.data.git as any).branch as string;
  const head = await f.git.run(["rev-parse", `refs/heads/${branch}`]);
  const ready = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: work.milestone.id,
    expectedRevision: f.ledger.get(work.milestone.id).revision,
    headSha: head,
    ready: true,
    summary: "No further work is expected.",
  })) as Entity;
  assert.equal(typeof ready.revision, "number");
  await writeFile(join(f.root, "main.ts"), "export const followUp = true;\n");
  await f.git.run(["add", "main.ts"]);
  await f.git.run(["commit", "-m", "Unreviewed follow-up"]);
  await assert.rejects(
    f.call("contextory_git_change", {
      operationId: operationId(),
      action: "merge",
      targetId: work.milestone.id,
      expectedRevision: ready.revision,
      headSha: head,
    }),
    { code: "GIT_HEAD_CHANGED" },
  );
  assert.equal(f.ledger.get(work.milestone.id).state, "active");
});

test("request branch sync refuses a remote divergence without changing either ref", async (t) => {
  const f = await gitProject(t);
  const request = (await f.call("contextory_request_change", {
    operationId: operationId(),
    action: "create",
    title: "Divergence check",
    description: "Keep moved refs intact.",
  })) as Entity;
  const branch = (request.data.git as any).branch as string;
  const originalRemote = await f.bare!.run([
    "rev-parse",
    `refs/heads/${branch}`,
  ]);
  await f.git.run(["checkout", "--orphan", "remote-side"]);
  await f.git.run(["rm", "--cached", "-r", "."]);
  await writeFile(join(f.root, "remote.txt"), "remote change\n");
  await f.git.run(["add", "remote.txt", "main.ts"]);
  await f.git.run(["commit", "-m", "remote-side change"]);
  const diverged = await f.git.head();
  await f.git.run([
    "push",
    "--force",
    "origin",
    `refs/heads/remote-side:refs/heads/${branch}`,
  ]);
  await assert.notEqual(diverged, originalRemote);
  await assert.rejects(
    f.call("contextory_git_change", {
      operationId: operationId(),
      action: "sync",
      targetId: request.id,
    }),
    { code: "GIT_REMOTE_DIVERGED" },
  );
  assert.equal(
    await f.bare!.run(["rev-parse", `refs/heads/${branch}`]),
    diverged,
  );
  assert.equal(
    await f.git.run(["rev-parse", `refs/heads/${branch}`]),
    originalRemote,
  );
});

test("milestone sync recovers an exact prior merge without moving either ref", async (t) => {
  const f = await gitProject(t);
  const work = await completeSingleSpec(f);
  const milestoneBeforeMerge = f.ledger.get(work.milestone.id);
  const milestoneBranch = (milestoneBeforeMerge.data.git as { branch: string })
    .branch;
  const milestoneHeadBeforeMerge = await f.git.run([
    "rev-parse",
    `refs/heads/${milestoneBranch}`,
  ]);
  const milestoneReady = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: milestoneBeforeMerge.id,
    expectedRevision: milestoneBeforeMerge.revision,
    headSha: milestoneHeadBeforeMerge,
    ready: true,
    summary: "The completed milestone is ready for its verified merge.",
  })) as Entity;
  const priorMerge = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "merge",
    targetId: milestoneBeforeMerge.id,
    expectedRevision: milestoneReady.revision,
    headSha: milestoneHeadBeforeMerge,
  })) as { mergeSha: string };
  const milestone = f.ledger.get(work.milestone.id);
  const request = f.ledger.get(work.request.id);
  const milestoneGit = milestone.data.git as {
    branch: string;
    mergeSha: string;
  };
  assert.equal(milestoneGit.mergeSha, priorMerge.mergeSha);
  const requestGit = request.data.git as { branch: string };
  const historicalSubject =
    "Merge " +
    work.milestone.id.toLowerCase() +
    " into " +
    work.request.id.toLowerCase();
  await f.git.run(["commit", "--amend", "-m", historicalSubject]);
  const historicalMergeSha = await f.git.head();
  await f.git.run([
    "push",
    "--force-with-lease",
    "origin",
    `refs/heads/${requestGit.branch}:refs/heads/${requestGit.branch}`,
  ]);
  const milestoneHead = await f.git.run([
    "rev-parse",
    `refs/heads/${milestoneGit.branch}`,
  ]);
  const requestHead = await f.git.run([
    "rev-parse",
    `refs/heads/${requestGit.branch}`,
  ]);
  const remoteMilestoneHead = await f.bare!.run([
    "rev-parse",
    `refs/heads/${milestoneGit.branch}`,
  ]);
  const remoteRequestHead = await f.bare!.run([
    "rev-parse",
    `refs/heads/${requestGit.branch}`,
  ]);

  // Simulate an older ledger entry whose Git metadata was never recorded.
  f.ledger.update(milestone, milestone.revision, {
    data: { description: String(milestone.data.description ?? "") },
  });
  const recovered = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "sync",
    targetId: milestone.id,
  })) as Entity;
  const recoveredGit = recovered.data.git as {
    branch: string;
    baseSha: string;
    headSha: string;
    remoteSha: string;
  };
  assert.equal(recoveredGit.branch, milestoneGit.branch);
  assert.equal(recoveredGit.baseSha, f.baseSha);
  assert.equal(recoveredGit.headSha, milestoneHead);
  assert.equal(recoveredGit.remoteSha, remoteMilestoneHead);

  const ready = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "ready",
    targetId: milestone.id,
    expectedRevision: recovered.revision,
    headSha: milestoneHead,
    ready: true,
    summary:
      "The exact existing merge is verified; no more work is needed on this milestone.",
  })) as Entity;
  const merge = (await f.call("contextory_git_change", {
    operationId: operationId(),
    action: "merge",
    targetId: milestone.id,
    expectedRevision: ready.revision,
    headSha: milestoneHead,
  })) as { mergeSha: string };
  const mergeHistory = await f.git.run([
    "log",
    "--merges",
    "--format=%H%x00%P%x00%s",
    `refs/heads/${requestGit.branch}`,
  ]);
  assert.equal(
    merge.mergeSha,
    historicalMergeSha,
    JSON.stringify({
      priorMerge: milestoneGit.mergeSha,
      recoveredMerge: merge.mergeSha,
      historicalMergeSha,
      historicalSubject,
      sourceHead: milestoneHead,
      requestHeadBefore: requestHead,
      requestHeadAfter: await f.git.run([
        "rev-parse",
        `refs/heads/${requestGit.branch}`,
      ]),
      mergeHistory,
    }),
  );
  assert.equal(
    await f.git.run(["rev-parse", `refs/heads/${milestoneGit.branch}`]),
    milestoneHead,
  );
  assert.equal(
    await f.bare!.run(["rev-parse", `refs/heads/${milestoneGit.branch}`]),
    remoteMilestoneHead,
  );
  assert.equal(
    await f.git.run(["rev-parse", `refs/heads/${requestGit.branch}`]),
    requestHead,
  );
  assert.equal(
    await f.bare!.run(["rev-parse", `refs/heads/${requestGit.branch}`]),
    remoteRequestHead,
  );
});
