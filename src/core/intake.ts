import type { z } from "zod";
import {
  draftDeadlineMs,
  type finishIntake,
  type intakeAction,
  type IntakeNotice,
  type RequestDraft,
  type startIntake,
} from "../contracts/intake";
import {
  ContextoryError,
  isCompletedState,
  type Actor,
  type Entity,
  type Provider,
} from "../contracts/model";
import type { Ledger } from "../storage/ledger";

const human: Actor = { id: "ui", human: true };

export class RequestIntake {
  private claiming?: string;
  constructor(private readonly ledger: Ledger) {}

  private get(id: string) {
    const entry = this.ledger.get(id);
    if (entry.kind !== "intake")
      throw new ContextoryError("NOT_FOUND", "Queued request not found.");
    return entry;
  }

  private expired(entry: Entity) {
    return (
      entry.state === "drafting" &&
      Boolean(entry.data.worker) &&
      Date.parse(entry.updatedAt) + draftDeadlineMs < Date.now()
    );
  }

  entries() {
    return this.ledger.db
      .prepare(
        "SELECT id FROM entities WHERE kind='intake' AND state IN ('drafting','ready','failed') ORDER BY rowid LIMIT 30",
      )
      .all()
      .map((row) => this.ledger.get(String(row.id)))
      .map((entry) =>
        this.expired(entry) ? { ...entry, state: "failed" } : entry,
      );
  }

  start(input: z.infer<typeof startIntake>, actor = human) {
    return this.ledger.transaction(
      input.operationId,
      actor,
      "intake.start",
      input,
      () => {
        if (this.entries().length >= 30)
          throw new ContextoryError(
            "INTAKE_LIMIT",
            "The project request queue is full.",
          );
        const entry = this.ledger.create(
          "intake",
          input.prompt.slice(0, 100),
          {
            original: input.prompt,
            projectIds: input.projectIds,
            workspaceId: input.workspaceId,
            attempt: input.operationId,
          },
          undefined,
          "drafting",
        );
        this.ledger.audit("intake.queued", entry.id, actor);
        return entry;
      },
    );
  }

  retry(input: z.infer<typeof intakeAction>) {
    return this.ledger.transaction(
      input.operationId,
      human,
      "intake.retry",
      input,
      () => {
        const entry = this.get(input.id);
        if (entry.state !== "failed" && !this.expired(entry))
          throw new ContextoryError(
            "INTAKE_STATE",
            "This queued request is not awaiting a retry.",
          );
        return this.ledger.update(entry, entry.revision, {
          state: "drafting",
          data: {
            ...entry.data,
            attempt: input.operationId,
            error: undefined,
            worker: undefined,
          },
        });
      },
    );
  }

  beginDraft(worker: string) {
    const entry = this.entries().find(
      (item) => item.state === "drafting" && !item.data.worker,
    );
    if (!entry) return;
    return this.ledger.transaction(
      `${entry.id}:draft:${entry.data.attempt}`,
      human,
      "intake.begin",
      { id: entry.id, worker },
      () =>
        this.ledger.update(entry, entry.revision, {
          data: { ...entry.data, worker },
        }),
    );
  }

  finish(input: z.infer<typeof finishIntake>, worker?: string) {
    return this.ledger.transaction(
      input.operationId,
      human,
      "intake.finish",
      input,
      () => {
        const entry = this.get(input.id);
        if (
          entry.state !== "drafting" ||
          entry.data.attempt !== input.attempt ||
          (worker && entry.data.worker !== worker)
        )
          return entry;
        const result = input.result;
        const updated = this.ledger.update(
          entry,
          entry.revision,
          result.ok
            ? {
                title: result.draft.title,
                state: "ready",
                data: { ...entry.data, draft: result.draft },
              }
            : { state: "failed", data: { ...entry.data, error: result.error } },
        );
        this.ledger.audit(
          result.ok ? "intake.ready" : "intake.failed",
          entry.id,
          human,
        );
        return updated;
      },
    );
  }

  discard(input: z.infer<typeof intakeAction>) {
    return this.ledger.transaction(
      input.operationId,
      human,
      "intake.discard",
      input,
      () => {
        const entry = this.get(input.id);
        if (entry.state === "claimed" || this.claiming === entry.id)
          throw new ContextoryError(
            "INTAKE_STATE",
            "This request is already being taken.",
          );
        return this.ledger.update(entry, entry.revision, {
          state: "discarded",
        });
      },
    );
  }

  private busy() {
    if (
      this.claiming ||
      this.ledger.all("spec").some((spec) => {
        const lease = spec.data.lease as { expiresAt?: number } | undefined;
        return (
          !isCompletedState(spec.state) && Number(lease?.expiresAt) > Date.now()
        );
      })
    )
      return true;
    return Boolean(
      this.ledger.db
        .prepare(
          `
      SELECT 1 FROM entities intake JOIN entities request
      ON request.id = json_extract(intake.data, '$.requestId')
      WHERE intake.kind = 'intake' AND intake.state = 'claimed'
        AND request.kind = 'request'
        AND request.state NOT IN ('completed','completed_with_waivers','cancelled')
      LIMIT 1
    `,
        )
        .get(),
    );
  }

  private activeNative() {
    return Boolean(
      this.ledger.db
        .prepare(
          `
      SELECT 1 FROM hooks current
      WHERE current.native_session <> 'unknown' AND current.event = 'UserPromptSubmit'
        AND NOT EXISTS (
          SELECT 1 FROM hooks later WHERE later.provider = current.provider
            AND later.native_session = current.native_session
            AND later.event IN ('Stop', 'Interrupt', 'SessionEnd') AND later.rowid > current.rowid
        )
      LIMIT 1
    `,
        )
        .get(),
    );
  }

  idleOffer(id?: string): IntakeNotice | undefined {
    if (this.busy() || this.activeNative()) return;
    const entry = this.entries().find(({ state }) => state === "ready");
    if (!entry || entry.data.offered) return;
    if (id === undefined) return { id: entry.id, title: entry.title };
    if (id === entry.id) return this.offer(entry);
  }

  nativeHandoff(provider: Provider, session: string) {
    if (
      (provider !== "codex" && provider !== "claude") ||
      session === "unknown" ||
      this.busy()
    )
      return;
    const entries = this.entries();
    if (!entries.length) return;
    const spec = this.ledger
      .all("spec")
      .filter((value) => {
        const origin = value.data.conversation as
          | { provider?: Provider; nativeSessionId?: string }
          | undefined;
        return (
          origin?.provider === provider && origin.nativeSessionId === session
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (!spec?.parentId || !isCompletedState(spec.state)) return;
    const milestone = this.ledger.get(spec.parentId);
    if (
      !milestone.parentId ||
      !isCompletedState(this.ledger.get(milestone.parentId).state)
    )
      return;
    const ready = entries.find(({ state }) => state === "ready");
    if (ready) return { queuedRequest: this.offer(ready) };
    if (entries.some(({ state, data }) => state === "drafting" && data.worker))
      return { draftingRequest: true };
  }

  private offer(entry: Entity) {
    if (entry.data.offered) return;
    this.ledger.transaction(
      `${entry.id}:offer`,
      human,
      "intake.offer",
      { id: entry.id },
      () =>
        this.ledger.update(entry, entry.revision, {
          data: { ...entry.data, offered: true },
        }),
    );
    return { id: entry.id, title: entry.title };
  }

  async take(
    id: string,
    create: (
      input: { operationId: string; title: string; description: string },
      actor: Actor,
      entry: Entity,
    ) => Promise<Entity>,
  ) {
    const entry = this.get(id);
    if (entry.state === "claimed")
      return this.ledger.get(String(entry.data.requestId));
    if (this.busy())
      throw new ContextoryError(
        "INTAKE_BUSY",
        "Finish the current implementation before taking another request.",
      );
    if (
      entry.state !== "ready" ||
      this.entries().find(({ state }) => state === "ready")?.id !== id
    )
      throw new ContextoryError(
        "INTAKE_STATE",
        "Take the first ready request in the project queue.",
      );
    const draft = entry.data.draft as RequestDraft;
    const description = [
      String(entry.data.original),
      draft.description,
      draft.criteria.map((criterion) => `- ${criterion}`).join("\n"),
    ].join("\n\n");
    this.claiming = id;
    try {
      const request = await create(
        { operationId: `${id}:request`, title: draft.title, description },
        human,
        entry,
      );
      this.ledger.transaction(
        `${id}:claim`,
        human,
        "intake.claim",
        { id, request: request.id },
        () => {
          const current = this.get(id);
          this.ledger.update(current, current.revision, {
            state: "claimed",
            data: { ...current.data, requestId: request.id },
          });
          this.ledger.audit("intake.claimed", id, human, {
            requestId: request.id,
          });
          return request;
        },
      );
      return request;
    } finally {
      this.claiming = undefined;
    }
  }
}
