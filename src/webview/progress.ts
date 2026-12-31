import { tx } from "../i18n";
import type { Dashboard, Entity } from "../contracts/model";

export const completedMilestoneRetentionMs = 10 * 60_000;
const completedState = (state: string) =>
  state === "completed" || state === "completed_with_waivers";

export function completedMilestoneExpiry(milestone: Entity, now: number) {
  if (!completedState(milestone.state)) return undefined;
  const at = Date.parse(
    String(milestone.data.completedAt ?? milestone.updatedAt),
  );
  const expiry = at + completedMilestoneRetentionMs;
  return Number.isFinite(at) && at <= now && expiry > now ? expiry : undefined;
}

export function workMilestones(
  entities: Entity[],
  checks: Dashboard["checks"] = [],
  now = Date.now(),
) {
  const requests = new Map(
    entities
      .filter((e) => e.kind === "request" && e.state !== "cancelled")
      .map((e) => [e.id, e]),
  );
  return entities.flatMap((milestone) => {
    if (milestone.kind !== "milestone" || milestone.state === "cancelled")
      return [];
    const request = requests.get(milestone.parentId ?? "");
    if (!request) return [];
    const completed = completedState(milestone.state);
    const expiresAt = completedMilestoneExpiry(milestone, now);
    if (completed ? expiresAt === undefined : completedState(request.state))
      return [];
    const progress = milestoneWorkProgress(milestone, entities, checks);
    return [
      {
        request,
        milestone,
        completed,
        expiresAt,
        progress: {
          ...progress,
          phase: completed
            ? milestone.state === "completed_with_waivers"
              ? "Completed with waivers"
              : "Completed"
            : progress.phase,
        },
      },
    ];
  });
}

export function requestWorkProgress(
  request: Entity,
  entities: Entity[],
  checks: Dashboard["checks"] = [],
) {
  const milestones = new Map(
    entities
      .filter((e) => e.kind === "milestone" && e.parentId === request.id)
      .map((e) => [e.id, e]),
  );
  const all = entities.filter(
    (e) => e.kind === "spec" && milestones.has(e.parentId ?? ""),
  );
  return {
    request,
    ...plannedWorkProgress(
      all,
      entities,
      checks,
      (s) => milestones.get(s.parentId!)?.state === "cancelled",
    ),
  };
}

export function milestoneWorkProgress(
  milestone: Entity,
  entities: Entity[],
  checks: Dashboard["checks"] = [],
) {
  return plannedWorkProgress(
    entities.filter((e) => e.kind === "spec" && e.parentId === milestone.id),
    entities,
    checks,
    () => milestone.state === "cancelled",
  );
}

function plannedWorkProgress(
  all: Entity[],
  entities: Entity[],
  checks: Dashboard["checks"],
  cancelledParent: (spec: Entity) => boolean | undefined,
) {
  const cancelled = all.filter(
    (s) => s.state === "cancelled" || cancelledParent(s),
  );
  const steps = all
    .filter((s) => !cancelled.includes(s))
    .map((spec) => ({ spec, progress: specProgress(spec, entities, checks) }));
  const completed = (s: Entity) =>
    ["completed", "completed_with_waivers"].includes(s.state);
  const done = steps.filter(({ spec }) => completed(spec)).length;
  const blocked = steps.filter(
    ({ spec, progress }) =>
      !completed(spec) &&
      (spec.state === "blocked" || progress.blockers.length > 0),
  );
  const active = steps.filter(
    (step) =>
      !completed(step.spec) &&
      !blocked.includes(step) &&
      (["implementing", "submitted"].includes(step.spec.state) ||
        step.progress.running.length > 0),
  );
  const current =
    active.find((s) => s.progress.running.length) ?? active[0] ?? blocked[0];
  return {
    steps,
    done,
    active: active.length,
    remaining: steps.length - done - active.length,
    blocked,
    current,
    cancelled: cancelled.length,
    waived: steps.filter(({ spec }) => spec.state === "completed_with_waivers")
      .length,
    phase: !steps.length
      ? "Planning"
      : done === steps.length
        ? "Finishing"
        : blocked.length
          ? "Needs attention"
          : active.length
            ? "In progress"
            : "Queued",
  };
}

/** A recorded-evidence summary, never an estimate of time or eligibility to complete. */
export function specProgress(
  spec: Entity,
  entities: Entity[],
  checks: Dashboard["checks"] = [],
) {
  const records = entities.filter((e) => e.parentId === spec.id);
  const evidence = records.filter(
    (e) =>
      e.kind === "evidence" &&
      e.state === "passed" &&
      e.data.contract === spec.data.contract &&
      e.data.generation === spec.data.generation &&
      !records.some(
        (newer) =>
          newer.kind === "evidence" &&
          newer.state !== "passed" &&
          newer.data.origin === "contextory-runner" &&
          newer.data.recipeId !== undefined &&
          newer.data.recipeId === e.data.recipeId &&
          newer.data.generation === e.data.generation &&
          newer.createdAt >= e.createdAt,
      ),
  );
  const criteria = (
    (spec.data.criteria ?? []) as { id: string; text: string }[]
  ).map((criterion) => {
    const waiver = records.find(
      (e) =>
        e.kind === "waiver" &&
        e.state === "waived" &&
        e.data.criterionId === criterion.id &&
        e.data.contract === spec.data.contract &&
        e.data.generation === spec.data.generation,
    );
    return {
      ...criterion,
      status: waiver
        ? "waived"
        : evidence.some(
              (e) =>
                e.data.origin === "contextory-runner" &&
                (e.data.criteria as string[] | undefined)?.includes(
                  criterion.id,
                ),
            )
          ? "check"
          : evidence.some((e) =>
                (e.data.criteria as string[] | undefined)?.includes(
                  criterion.id,
                ),
              )
            ? "reported"
            : "pending",
      waiverReason: waiver?.data.reason as string | undefined,
    };
  });
  const blockers = records.filter(
    (e) =>
      e.kind === "finding" && e.state === "open" && e.data.blocking === true,
  );
  const running = checks.filter(
    (check) =>
      check.specId === spec.id && ["queued", "running"].includes(check.state),
  );
  const latest = records
    .filter((e) =>
      ["finding", "decision", "evidence", "outcome", "waiver"].includes(e.kind),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const phase =
    spec.state === "completed_with_waivers"
      ? tx("Completed with waivers")
      : spec.state === "completed"
        ? tx("Completed")
        : spec.state === "cancelled"
          ? tx("Cancelled")
          : blockers.length || spec.state === "blocked"
            ? tx("Blocked")
            : running.length
              ? tx("Running checks")
              : spec.state === "submitted"
                ? tx("Awaiting completion")
                : spec.state === "implementing"
                  ? tx("Implementation in progress")
                  : tx("Ready to start");
  return {
    criteria,
    covered: criteria.filter((c) => c.status === "check").length,
    waived: criteria.filter((c) => c.status === "waived").length,
    blockers,
    running,
    latest,
    phase,
  };
}
