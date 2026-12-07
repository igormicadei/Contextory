import { tx } from "../i18n";
import type { Dashboard, Entity } from "../contracts/model";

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
