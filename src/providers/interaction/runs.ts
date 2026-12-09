import { randomUUID } from "node:crypto";
import { sameProjectPath } from "../../storage/project-location";
import {
  maxAgentPrompt,
  type AgentConnection,
  type AgentEvents,
  type AgentProject,
  type AgentProvider,
  type AgentRun,
} from "./types";

type Run = {
  project: AgentProject;
  view: AgentRun;
  connection?: AgentConnection;
  pending: Map<string, (allow: boolean) => void>;
  timeout?: NodeJS.Timeout;
};

const active = ({ status }: AgentRun) =>
  status === "running" || status === "starting" || status === "stopping";

export class AgentRuns {
  private readonly runs = new Map<string, Run>();

  constructor(
    private readonly connect: (
      project: AgentProject,
      provider: AgentProvider,
      events: AgentEvents,
    ) => Promise<AgentConnection>,
    private readonly changed: (project: AgentProject) => void,
  ) {}

  private find(project: AgentProject) {
    const run = this.runs.get(project.id);
    return run && sameProjectPath(run.project.root, project.root)
      ? run
      : undefined;
  }

  snapshot(project: AgentProject) {
    const view = this.find(project)?.view;
    return view ? structuredClone(view) : undefined;
  }

  async send(
    project: AgentProject,
    runId: unknown,
    provider: AgentProvider,
    text: string,
  ) {
    if (!text.trim() || text.length > maxAgentPrompt)
      throw new Error("Enter an agent prompt within the character limit.");
    let run = this.find(project);
    if (
      run
        ? run.view.id !== runId ||
          run.view.provider !== provider ||
          run.view.status !== "ready"
        : runId
    )
      throw new Error(
        "This agent conversation is no longer available for that action.",
      );
    if (!run) {
      const previous = this.runs.get(project.id);
      if (previous) void this.release(previous);
      run = {
        project,
        pending: new Map(),
        view: {
          id: randomUUID(),
          provider,
          status: "starting",
          messages: [],
          permissions: [],
        },
      };
      this.runs.set(project.id, run);
    }
    const current = run;
    const response = { id: randomUUID(), role: "agent" as const, text: "" };
    current.view.messages = [
      ...current.view.messages,
      { id: randomUUID(), role: "user" as const, text },
      response,
    ].slice(-30);
    current.view.status = current.connection ? "running" : "starting";
    current.timeout = setTimeout(
      () => this.finish(current, new Error("The agent turn timed out.")),
      3_600_000,
    );
    current.timeout.unref();
    this.changed(project);
    try {
      if (!current.connection) {
        const connection = await this.connect(project, provider, {
          text: (value) => {
            const message = current.view.messages.at(-1);
            if (
              !value ||
              current.view.status !== "running" ||
              message?.role !== "agent"
            )
              return;
            const remaining = 24_000 - message.text.length;
            if (remaining <= 0) return;
            message.text +=
              value.length > remaining
                ? `${value.slice(0, remaining)}…`
                : value;
            this.changed(project);
          },
          permission: (title, detail, signal) =>
            this.permission(current, title, detail, signal),
          disconnected: (error) => {
            if (current.connection) this.finish(current, error);
          },
        });
        if (!this.isCurrent(current) || current.view.status !== "starting") {
          await connection.close();
          return;
        }
        current.connection = connection;
        await connection.open();
        if (!this.isCurrent(current) || current.view.status !== "starting")
          return;
        current.view.status = "running";
        this.changed(project);
      }
      await current.connection.prompt(text);
      this.completeTurn(current);
    } catch (error) {
      this.finish(current, error);
    }
  }

  private completeTurn(run: Run) {
    if (!this.isCurrent(run)) return;
    if (run.view.status === "stopping") this.finish(run);
    if (run.view.status !== "running") return;
    clearTimeout(run.timeout);
    this.denyPending(run);
    run.view.status = "ready";
    this.changed(run.project);
  }

  private isCurrent(run: Run) {
    return this.find(run.project) === run;
  }

  private denyPending(run: Run) {
    for (const resolve of run.pending.values()) resolve(false);
    run.pending.clear();
    run.view.permissions = [];
  }

  private release(run: Run) {
    clearTimeout(run.timeout);
    this.denyPending(run);
    const connection = run.connection;
    run.connection = undefined;
    return connection?.close();
  }

  private finish(run: Run, error?: unknown) {
    if (!this.isCurrent(run) || ["failed", "stopped"].includes(run.view.status))
      return;
    run.view.status = run.view.status === "stopping" ? "stopped" : "failed";
    if (run.view.status === "failed")
      run.view.error =
        error instanceof Error
          ? error.message.slice(0, 1_200)
          : "Agent conversation failed.";
    void this.release(run);
    this.changed(run.project);
  }

  async stop(project: AgentProject, runId: unknown) {
    const run = this.find(project);
    if (
      !run ||
      run.view.id !== runId ||
      !active(run.view) ||
      run.view.status === "stopping"
    )
      return;
    const starting = run.view.status === "starting";
    run.view.status = "stopping";
    this.denyPending(run);
    this.changed(project);
    if (starting) return this.finish(run);
    clearTimeout(run.timeout);
    run.timeout = setTimeout(() => this.finish(run), 8_000);
    run.timeout.unref();
    try {
      await run.connection?.cancel();
    } catch {
      this.finish(run);
    }
  }

  private async permission(
    run: Run,
    title: string,
    detail: unknown,
    signal?: AbortSignal,
  ) {
    if (
      !this.isCurrent(run) ||
      run.view.status !== "running" ||
      run.pending.size >= 8 ||
      signal?.aborted
    )
      return false;
    const id = randomUUID();
    const description =
      typeof detail === "string" ? detail : JSON.stringify(detail, null, 2);
    return new Promise<boolean>((resolve) => {
      const abort = () => this.decide(run.project, run.view.id, id, false);
      signal?.addEventListener("abort", abort, { once: true });
      run.pending.set(id, (allowed) => {
        signal?.removeEventListener("abort", abort);
        resolve(allowed);
      });
      run.view.permissions.push({
        id,
        title: title.slice(0, 180),
        detail: (description ?? "").slice(0, 4_000),
      });
      this.changed(run.project);
    });
  }

  decide(
    project: AgentProject,
    runId: unknown,
    permissionId: string,
    allowed: boolean,
  ) {
    const run = this.find(project);
    if (!run || run.view.id !== runId || run.view.status !== "running") return;
    const resolve = run.pending.get(permissionId);
    if (!resolve) return;
    run.pending.delete(permissionId);
    run.view.permissions = run.view.permissions.filter(
      (permission) => permission.id !== permissionId,
    );
    resolve(allowed);
    this.changed(project);
  }

  async reset(project: AgentProject, runId: unknown) {
    const run = this.find(project);
    if (!run || run.view.id !== runId || active(run.view)) return;
    this.runs.delete(project.id);
    this.changed(project);
    await this.release(run);
  }

  async removeRoot(root: string) {
    await Promise.all(
      [...this.runs.values()]
        .filter(({ project }) => sameProjectPath(root, project.root))
        .map(async (run) => {
          this.runs.delete(run.project.id);
          await this.release(run);
        }),
    );
  }

  async dispose() {
    const runs = [...this.runs.values()];
    this.runs.clear();
    await Promise.all(runs.map((run) => this.release(run)));
  }
}
