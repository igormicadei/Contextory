import { test } from "node:test";
import assert from "node:assert/strict";
import {
  completedMilestoneExpiry,
  workMilestones,
  milestoneWorkProgress,
  specProgress,
  requestWorkProgress,
} from "../../src/webview/progress";

test("completed milestone visibility uses absolute ten-minute expiry and preserves closed-request context", () => {
  const now = Date.parse("2026-12-31T18:00:00Z");
  const make = (
    id: string,
    kind: Entity["kind"],
    state: string,
    parentId?: string,
  ): Entity => ({
    id,
    kind,
    state,
    parentId,
    title: id,
    revision: 1,
    data: {},
    createdAt: new Date(now - 60_000).toISOString(),
    updatedAt: new Date(now).toISOString(),
  });
  const request = make("r", "request", "completed");
  const milestone = {
    ...make("m", "milestone", "completed", "r"),
    data: { completedAt: new Date(now).toISOString() },
  };
  const spec = make("s", "spec", "completed", "m");
  assert.equal(completedMilestoneExpiry(milestone, now), now + 600_000);
  assert.equal(
    completedMilestoneExpiry(milestone, now + 599_999),
    now + 600_000,
  );
  assert.equal(completedMilestoneExpiry(milestone, now + 600_000), undefined);
  assert.equal(workMilestones([request, milestone, spec], [], now).length, 1);
  assert.equal(
    workMilestones([request, milestone, spec], [], now)[0].progress.phase,
    "Completed",
  );
  assert.equal(
    workMilestones([request, milestone, spec], [], now + 600_000).length,
    0,
  );
  assert.equal(
    completedMilestoneExpiry(
      { ...milestone, updatedAt: new Date(now + 599_999).toISOString() },
      now + 599_999,
    ),
    now + 600_000,
  );
  assert.equal(
    completedMilestoneExpiry({ ...milestone, data: {} }, now),
    now + 600_000,
    "legacy records use their saved timestamp",
  );
  for (const completedAt of ["invalid", "", new Date(now + 1).toISOString()])
    assert.equal(
      completedMilestoneExpiry({ ...milestone, data: { completedAt } }, now),
      undefined,
    );
  assert.equal(
    completedMilestoneExpiry({ ...milestone, state: "cancelled" }, now),
    undefined,
  );
  assert.equal(
    workMilestones(
      [{ ...request, state: "cancelled" }, milestone, spec],
      [],
      now,
    ).length,
    0,
  );
  assert.equal(
    workMilestones([request, { ...milestone, state: "active" }, spec], [], now)
      .length,
    0,
  );
});

test("milestone progress shares request rules and includes future steps without inventing a plan", () => {
  const make = (
    id: string,
    kind: Entity["kind"],
    state: string,
    parentId?: string,
  ): Entity => ({
    id,
    kind,
    state,
    parentId,
    title: id,
    revision: 1,
    data: {},
    createdAt: "2026-12-31T00:00:00Z",
    updatedAt: "2026-12-31T00:00:00Z",
  });
  const request = make("request", "request", "active");
  const current = make("current", "milestone", "active", request.id);
  const future = make("future", "milestone", "ready", request.id);
  const empty = make("empty", "milestone", "ready", request.id);
  const retired = make("retired", "milestone", "cancelled", request.id);
  const records = [
    request,
    current,
    future,
    empty,
    retired,
    make("done", "spec", "completed", current.id),
    make("waived", "spec", "completed_with_waivers", current.id),
    make("active", "spec", "implementing", current.id),
    make("blocked", "spec", "blocked", current.id),
    make("cancelled", "spec", "cancelled", current.id),
    make("next", "spec", "ready", future.id),
    make("retired-step", "spec", "ready", retired.id),
  ];
  const a = milestoneWorkProgress(current, records);
  const b = milestoneWorkProgress(future, records);
  const overall = requestWorkProgress(request, records);
  assert.deepEqual(
    [a.steps.length, a.done, a.active, a.remaining, a.cancelled, a.waived],
    [4, 2, 1, 1, 1, 1],
  );
  assert.deepEqual(
    [b.steps.length, b.done, b.active, b.remaining, b.phase],
    [1, 0, 0, 1, "Queued"],
  );
  assert.equal(overall.steps.length, a.steps.length + b.steps.length);
  assert.equal(overall.done, a.done + b.done);
  assert.equal(overall.cancelled, 2);
  assert.equal(milestoneWorkProgress(empty, records).steps.length, 0);
  assert.equal(milestoneWorkProgress(empty, records).phase, "Planning");
  assert.equal(milestoneWorkProgress(retired, records).steps.length, 0);
  assert.equal(milestoneWorkProgress(retired, records).cancelled, 1);
  const finishing = milestoneWorkProgress(
    future,
    records.map((r) => (r.id === "next" ? { ...r, state: "completed" } : r)),
  );
  assert.equal(finishing.phase, "Finishing");
  assert.equal(
    future.state,
    "ready",
    "step completion never closes the milestone",
  );
});
import type { Entity } from "../../src/contracts/model";

test("a newer failed or stale run removes older passing progress for the same recipe", () => {
  const base = {
    title: "Check",
    revision: 1,
    createdAt: "2026-11-23T09:00:00Z",
    updatedAt: "2026-11-23T09:00:00Z",
  };
  const spec: Entity = {
    ...base,
    id: "SPEC",
    kind: "spec",
    state: "implementing",
    data: {
      contract: "v1",
      generation: 1,
      criteria: [{ id: "AC-1", text: "Works" }],
    },
  };
  const pass: Entity = {
    ...base,
    id: "pass",
    parentId: "SPEC",
    kind: "evidence",
    state: "passed",
    data: {
      origin: "contextory-runner",
      recipeId: "regression",
      contract: "v1",
      generation: 1,
      criteria: ["AC-1"],
    },
  };
  for (const state of ["failed", "stale", "interrupted"]) {
    const later: Entity = {
      ...pass,
      id: state,
      state,
      createdAt: "2026-11-23T10:00:00Z",
    };
    assert.equal(specProgress(spec, [pass, later]).covered, 0);
    const recovered = {
      ...pass,
      id: "recovered",
      createdAt: "2026-11-23T11:00:00Z",
    };
    assert.equal(specProgress(spec, [pass, later, recovered]).covered, 1);
  }
});

test("work progress separates independent, reported, stale and missing criterion evidence", () => {
  const base = {
    title: "Work",
    revision: 1,
    createdAt: "2026-11-23T09:00:00Z",
    updatedAt: "2026-11-23T10:00:00Z",
  };
  const spec = {
    ...base,
    id: "SPEC",
    kind: "spec",
    state: "implementing",
    data: {
      contract: "v2",
      generation: 2,
      criteria: ["A", "B", "C", "D"].map((id) => ({ id, text: id })),
    },
  } as Entity;
  const evidence = (
    id: string,
    criteria: string[],
    data: object = {},
    state = "passed",
  ) =>
    ({
      ...base,
      id,
      kind: "evidence",
      parentId: "SPEC",
      state,
      updatedAt: "2026-11-23T10:00:00Z",
      data: {
        contract: "v2",
        generation: 2,
        origin: "contextory-runner",
        criteria,
        ...data,
      },
    }) as Entity;
  const records = [
    evidence("current", ["A"]),
    evidence("reported", ["B"], { origin: "agent-reported" }),
    evidence("old-attempt", ["C"], { generation: 1 }),
    evidence("old-contract", ["C"], { contract: "v1" }),
    evidence("failed", ["D"], {}, "failed"),
  ];
  const progress = specProgress(spec, records, [
    { id: "job", specId: "SPEC", state: "running", name: "Real check" },
  ]);
  assert.deepEqual(
    progress.criteria.map((c) => c.status),
    ["check", "reported", "pending", "pending"],
  );
  assert.equal(progress.covered, 1);
  assert.equal(progress.phase, "Running checks");
  assert.equal(progress.running[0].name, "Real check");
  assert.equal(
    specProgress(spec, [
      ...records,
      {
        ...base,
        id: "issue",
        kind: "finding",
        parentId: "SPEC",
        state: "open",
        data: { blocking: true },
        updatedAt: "2026-11-23T11:00:00Z",
      } as Entity,
    ]).phase,
    "Blocked",
  );
});

test("waived criteria are visible as a separate completion state with their reason", () => {
  const spec: Entity = {
    id: "SPEC",
    kind: "spec",
    title: "Work",
    revision: 1,
    state: "completed_with_waivers",
    createdAt: "2026-11-23T09:00:00Z",
    updatedAt: "2026-11-23T10:00:00Z",
    data: {
      contract: "v1",
      generation: 0,
      criteria: [{ id: "AC-1", text: "Run unavailable integration" }],
    },
  };
  const waiver: Entity = {
    id: "WVR-1",
    kind: "waiver",
    title: "Waive AC-1",
    parentId: spec.id,
    revision: 1,
    state: "waived",
    createdAt: spec.createdAt,
    updatedAt: spec.updatedAt,
    data: {
      criterionId: "AC-1",
      contract: "v1",
      generation: 0,
      reason: "The licensed fixture is not available in this workspace.",
    },
  };

  const progress = specProgress(spec, [waiver]);
  assert.equal(progress.phase, "Completed with waivers");
  assert.deepEqual(
    progress.criteria.map((criterion) => criterion.status),
    ["waived"],
  );
  assert.equal(progress.covered, 0);
  assert.equal(progress.waived, 1);
  assert.equal(
    progress.criteria[0].waiverReason,
    "The licensed fixture is not available in this workspace.",
  );
  assert.equal(
    specProgress(spec, [{ ...waiver, state: "revoked" }]).criteria[0].status,
    "pending",
  );
});

test("cancelled work stays distinct from completed work in progress", () => {
  const spec: Entity = {
    id: "SPEC",
    kind: "spec",
    title: "Work",
    revision: 1,
    state: "cancelled",
    createdAt: "2026-11-23T09:00:00Z",
    updatedAt: "2026-11-23T10:00:00Z",
    data: { criteria: [{ id: "AC-1", text: "Works" }] },
  };
  assert.equal(specProgress(spec, []).phase, "Cancelled");
});

test("request progress counts planned steps separately from evidence, cancellations and closure", () => {
  const make = (
    id: string,
    kind: Entity["kind"],
    state: string,
    parentId?: string,
  ): Entity => ({
    id,
    kind,
    state,
    parentId,
    title: id,
    revision: 1,
    data: { criteria: [], contract: "v1", generation: 1 },
    createdAt: "2026-12-31T00:00:00Z",
    updatedAt: "2026-12-31T00:00:00Z",
  });
  const request = make("r", "request", "active");
  const records = [
    request,
    make("m", "milestone", "active", "r"),
    make("done", "spec", "completed", "m"),
    make("waived", "spec", "completed_with_waivers", "m"),
    make("current", "spec", "implementing", "m"),
    make("blocked", "spec", "blocked", "m"),
    make("next", "spec", "ready", "m"),
    make("cancelled", "spec", "cancelled", "m"),
    make("other", "spec", "completed", "another-milestone"),
  ];
  const progress = requestWorkProgress(request, records);
  assert.deepEqual(
    [
      progress.steps.length,
      progress.done,
      progress.active,
      progress.remaining,
      progress.cancelled,
      progress.waived,
      progress.blocked.length,
    ],
    [5, 2, 1, 2, 1, 1, 1],
  );
  assert.equal(progress.phase, "Needs attention");
  assert.equal(progress.current?.spec.id, "current");
  const finishing = requestWorkProgress(request, [
    request,
    records[1],
    records[2],
  ]);
  assert.equal(finishing.done, 1);
  assert.equal(finishing.phase, "Finishing");
  assert.equal(
    request.state,
    "active",
    "step completion never changes request authority",
  );
  assert.equal(requestWorkProgress(request, [request]).phase, "Planning");
});

test("running checks and blockers are visible without inventing completed implementation", () => {
  const base = {
    revision: 1,
    createdAt: "2026-12-31T00:00:00Z",
    updatedAt: "2026-12-31T00:00:00Z",
    data: {},
  };
  const request = {
    ...base,
    id: "r",
    kind: "request",
    state: "active",
    title: "Work",
  } as Entity;
  const milestone = {
    ...base,
    id: "m",
    parentId: "r",
    kind: "milestone",
    state: "active",
    title: "Plan",
  } as Entity;
  const spec = {
    ...base,
    id: "s",
    parentId: "m",
    kind: "spec",
    state: "submitted",
    title: "Finish",
    data: {
      contract: "v1",
      generation: 1,
      criteria: [{ id: "a", text: "Works" }],
    },
  } as Entity;
  const evidence = {
    ...base,
    id: "e",
    parentId: "s",
    kind: "evidence",
    state: "passed",
    title: "Test",
    data: {
      contract: "v1",
      generation: 1,
      origin: "contextory-runner",
      criteria: ["a"],
    },
  } as Entity;
  const records = [request, milestone, spec, evidence];
  const progress = requestWorkProgress(request, records, [
    { id: "job", specId: "s", name: "Regression", state: "running" },
  ]);
  assert.equal(progress.done, 0);
  assert.equal(progress.active, 1);
  assert.equal(progress.current?.progress.covered, 1);
  const finding = {
    ...base,
    id: "issue",
    parentId: "s",
    kind: "finding",
    state: "open",
    title: "Needs repair",
    data: { blocking: true },
  } as Entity;
  const blocked = requestWorkProgress(request, [...records, finding]);
  assert.equal(blocked.active, 0);
  assert.equal(blocked.remaining, 1);
  assert.equal(blocked.blocked.length, 1);
  milestone.state = "cancelled";
  assert.equal(requestWorkProgress(request, records).steps.length, 0);
  assert.equal(requestWorkProgress(request, records).cancelled, 1);
});
