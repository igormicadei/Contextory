import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Workflow } from "../core/workflow";
import { sourceSnapshot } from "./workspace";
import {
  ContextoryError,
  type Actor,
  type CheckRecipe,
  type CheckSkipPolicy,
  type SourceSnapshot,
} from "../contracts/model";
import type { Input } from "../contracts/tools";
import { digest } from "../storage/ledger";

type StoredSkipPolicy = {
  revision: number;
  allowed: Record<string, string>;
  changedAt?: string;
};

function recipeFingerprint(recipe: CheckRecipe) {
  return digest({
    id: recipe.id,
    name: recipe.name,
    executable: recipe.executable,
    args: recipe.args,
    timeoutMs: recipe.timeoutMs ?? null,
    category: recipe.category ?? "other",
  });
}

export class CheckRunner {
  readonly running = new Map<string, AbortController>();
  resolveExecution?: (
    id: string,
  ) => Promise<{ root: string; worktreeId?: string; repositoryId?: string }>;
  constructor(
    private workflow: Workflow,
    private artifactRoot: string,
    public recipes: CheckRecipe[],
  ) {}

  private skipPolicy(): StoredSkipPolicy {
    try {
      const value = JSON.parse(
        this.workflow.ledger.meta("check.skip.policy") ?? "{}",
      ) as Partial<StoredSkipPolicy>;
      const allowed =
        value.allowed && typeof value.allowed === "object"
          ? Object.fromEntries(
              Object.entries(value.allowed).filter(
                ([id, fingerprint]) =>
                  /^[A-Za-z0-9_-]{1,100}$/.test(id) &&
                  typeof fingerprint === "string" &&
                  /^[a-f0-9]{64}$/i.test(fingerprint),
              ),
            )
          : {};
      return {
        revision:
          Number.isSafeInteger(value.revision) && Number(value.revision) >= 0
            ? Number(value.revision)
            : 0,
        allowed,
        changedAt:
          typeof value.changedAt === "string" ? value.changedAt : undefined,
      };
    } catch {
      return { revision: 0, allowed: {} };
    }
  }

  skipPolicyStatus(): CheckSkipPolicy {
    const policy = this.skipPolicy();
    const current = new Map(
      this.recipes
        .filter((recipe) => recipe.category === "test")
        .map((recipe) => [recipe.id, recipeFingerprint(recipe)]),
    );
    const allowedRecipeIds: string[] = [];
    const staleRecipeIds: string[] = [];
    for (const [id, fingerprint] of Object.entries(policy.allowed)) {
      (current.get(id) === fingerprint
        ? allowedRecipeIds
        : staleRecipeIds
      ).push(id);
    }
    return {
      revision: policy.revision,
      allowedRecipeIds: allowedRecipeIds.sort(),
      staleRecipeIds: staleRecipeIds.sort(),
      changedAt: policy.changedAt,
    };
  }

  changeSkipPolicy(
    recipeIds: string[],
    expectedRevision: number,
    operationId: string,
    actor: Actor,
  ) {
    if (!actor.human)
      throw new ContextoryError(
        "FORBIDDEN",
        "Only the authenticated project UI can allow test check skips.",
      );
    return this.workflow.ledger.transaction(
      operationId,
      actor,
      "check.skip_policy_change",
      { recipeIds, expectedRevision },
      () => {
        const before = this.skipPolicy();
        const beforeStatus = this.skipPolicyStatus();
        if (before.revision !== expectedRevision)
          throw new ContextoryError(
            "REVISION_CONFLICT",
            `Check skip policy changed. Reload revision ${before.revision} before updating it.`,
          );
        if (new Set(recipeIds).size !== recipeIds.length)
          throw new ContextoryError(
            "INVALID_ARGUMENT",
            "Choose each test recipe at most once.",
          );
        const allowed: Record<string, string> = {};
        const recipes: CheckRecipe[] = [];
        for (const id of recipeIds) {
          const recipe = this.recipes.find((candidate) => candidate.id === id);
          if (!recipe || recipe.category !== "test")
            throw new ContextoryError(
              "NON_SKIPPABLE_CHECK",
              "Only currently configured recipes categorized as test can be allowed to skip.",
            );
          allowed[id] = recipeFingerprint(recipe);
          recipes.push(recipe);
        }
        const after: StoredSkipPolicy = {
          revision: before.revision + 1,
          allowed,
          changedAt: new Date().toISOString(),
        };
        this.workflow.ledger.setMeta(
          "check.skip.policy",
          JSON.stringify(after),
        );
        this.workflow.ledger.audit(
          "check.skip_policy_changed",
          this.workflow.ledger.projectId,
          actor,
          {
            before: beforeStatus,
            after: {
              revision: after.revision,
              allowedRecipeIds: [...recipeIds].sort(),
              recipes: recipes.map((recipe) => ({
                id: recipe.id,
                name: recipe.name,
                executable: recipe.executable,
                args: recipe.args,
                fingerprint: allowed[recipe.id],
              })),
              changedAt: after.changedAt,
            },
          },
        );
        this.workflow.ledger.onChange();
        return this.skipPolicyStatus();
      },
    );
  }

  skip(
    a: Input<"contextory_check_skip">,
    actor: Actor,
    snapshot: SourceSnapshot,
  ) {
    const recipe = this.recipes.find(
      (candidate) => candidate.id === a.recipeId,
    );
    if (!recipe || recipe.category !== "test")
      throw new ContextoryError(
        "NON_SKIPPABLE_CHECK",
        "Only a configured test recipe can be skipped.",
      );
    const policy = this.skipPolicy();
    const fingerprint = recipeFingerprint(recipe);
    if (policy.allowed[recipe.id] !== fingerprint)
      throw new ContextoryError(
        "CHECK_SKIP_NOT_ALLOWED",
        "The user has not allowed this exact test recipe to be skipped. Review check skip settings in the Approvals panel.",
      );
    return this.workflow.skipCheck(a, actor, snapshot, {
      id: recipe.id,
      name: recipe.name,
      executable: recipe.executable,
      args: recipe.args,
      timeoutMs: recipe.timeoutMs,
      category: recipe.category,
      fingerprint,
      policyRevision: policy.revision,
    });
  }

  start(
    a: Input<"contextory_check_run">,
    actor: Actor,
    execution?: { root: string; worktreeId?: string; repositoryId?: string },
  ) {
    const ledger = this.workflow.ledger;
    const result = ledger.transaction(a.operationId, actor, "check", a, () => {
      const spec = this.workflow.assertLease(a.specId, a.leaseId, actor);
      this.workflow.criteria(spec, a.criteria);
      const recipe = this.recipes.find((r) => r.id === a.recipeId);
      if (!recipe)
        throw new ContextoryError(
          "UNKNOWN_RECIPE",
          "Choose a check recipe configured by the developer.",
        );
      const id = `JOB-${randomUUID()}`;
      ledger.db.prepare("INSERT INTO jobs VALUES (?,?,?)").run(
        id,
        "queued",
        JSON.stringify({
          specId: spec.id,
          criteria: a.criteria,
          contract: spec.data.contract,
          generation: spec.data.generation,
          recipe,
          ...(execution ?? {}),
        }),
      );
      ledger.audit("check.queued", spec.id, actor, {
        jobId: id,
        recipe: recipe.id,
      });
      return { jobId: id, state: "queued" };
    });
    const row = ledger.db
      .prepare("SELECT state,data FROM jobs WHERE id=?")
      .get(result.jobId);
    if (row?.state === "queued") {
      ledger.db
        .prepare("UPDATE jobs SET state='running' WHERE id=?")
        .run(result.jobId);
      void this.execute(result.jobId, JSON.parse(String(row.data))).catch(
        (error) => {
          ledger.db
            .prepare("UPDATE jobs SET state=?,data=? WHERE id=?")
            .run(
              "failed",
              JSON.stringify({ error: String(error) }),
              result.jobId,
            );
          ledger.onChange();
        },
      );
    }
    return result;
  }
  private async execute(
    id: string,
    job: {
      specId: string;
      criteria: string[];
      contract: string;
      generation: number;
      recipe: CheckRecipe;
      root?: string;
      worktreeId?: string;
      repositoryId?: string;
    },
  ) {
    const ledger = this.workflow.ledger;
    const actor = { id: "contextory-runner", human: false };
    const controller = new AbortController();
    this.running.set(id, controller);
    let detail = "";
    let result = "failed";
    let before: SourceSnapshot | undefined;
    let after: SourceSnapshot | undefined;
    let exitCode: number | null = null;
    const startedAt = new Date().toISOString();
    try {
      const execution =
        job.worktreeId && this.resolveExecution
          ? await this.resolveExecution(job.worktreeId)
          : { root: ledger.root };
      if (job.root && execution.root !== job.root)
        throw new Error("The checkout moved after this check was queued.");
      before = await sourceSnapshot(execution.root, job);
      if (controller.signal.aborted)
        throw new Error("Check was cancelled before execution.");
      const output = await new Promise<{ text: string; code: number | null }>(
        (resolve, reject) => {
          const child = spawn(job.recipe.executable, job.recipe.args, {
            cwd: execution.root,
            shell: false,
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"],
          });
          let text = "";
          let truncated = false;
          const append = (chunk: Buffer) => {
            if (text.length < 128 * 1024)
              text += chunk.toString("utf8").slice(0, 128 * 1024 - text.length);
            else truncated = true;
          };
          child.stdout.on("data", append);
          child.stderr.on("data", append);
          const stop = () => {
            if (process.platform === "win32" && child.pid)
              spawn("taskkill.exe", ["/pid", String(child.pid), "/T", "/F"], {
                windowsHide: true,
                stdio: "ignore",
              });
            else child.kill("SIGTERM");
          };
          const timer = setTimeout(() => {
            controller.abort();
          }, job.recipe.timeoutMs ?? 120000);
          controller.signal.addEventListener("abort", stop, { once: true });
          child.once("error", (error) => {
            clearTimeout(timer);
            controller.signal.removeEventListener("abort", stop);
            reject(error);
          });
          child.once("close", (code) => {
            clearTimeout(timer);
            controller.signal.removeEventListener("abort", stop);
            resolve({
              text: text + (truncated ? "\n[Output truncated at 128 KiB]" : ""),
              code,
            });
          });
        },
      );
      if (job.worktreeId && this.resolveExecution)
        await this.resolveExecution(job.worktreeId);
      after = await sourceSnapshot(execution.root, job);
      detail = output.text;
      exitCode = output.code;
      result = controller.signal.aborted
        ? "interrupted"
        : before.hash !== after.hash
          ? "stale"
          : output.code === 0
            ? "passed"
            : "failed";
    } catch (error) {
      detail = error instanceof Error ? error.message : "Check failed";
      result = controller.signal.aborted ? "interrupted" : "failed";
    }
    try {
      await mkdir(this.artifactRoot, { recursive: true });
      await writeFile(join(this.artifactRoot, `${id}.txt`), detail, "utf8");
      ledger.transaction(`runner:${id}`, actor, "runner-result", { id }, () => {
        const evidence = ledger.create(
          "evidence",
          job.recipe.name,
          {
            origin: "contextory-runner",
            recipeId: job.recipe.id,
            recipe: job.recipe,
            criteria: job.criteria,
            contract: job.contract,
            generation: job.generation,
            snapshot: before ?? after,
            afterSnapshot: after,
            exitCode,
            detail: detail.slice(-4000),
            artifact: `${id}.txt`,
            startedAt,
            finishedAt: new Date().toISOString(),
          },
          job.specId,
          result,
        );
        ledger.db
          .prepare("UPDATE jobs SET state=?,data=? WHERE id=?")
          .run(
            result,
            JSON.stringify({ ...job, evidenceId: evidence.id, exitCode }),
            id,
          );
        ledger.audit(`check.${result}`, job.specId, actor, {
          jobId: id,
          evidenceId: evidence.id,
        });
        return evidence;
      });
    } finally {
      this.running.delete(id);
    }
  }
  cancel(id: string) {
    const running = this.running.get(id);
    if (!running)
      throw new ContextoryError(
        "NOT_RUNNING",
        "This job is no longer running.",
      );
    running.abort();
  }
  job(id: string): { state: string; data: unknown } {
    const row = this.workflow.ledger.db
      .prepare("SELECT * FROM jobs WHERE id=?")
      .get(id);
    if (!row)
      throw new ContextoryError("NOT_FOUND", "Check job was not found.");
    return { state: String(row.state), data: JSON.parse(String(row.data)) };
  }
  async close() {
    for (const job of this.running.values()) job.abort();
    while (this.running.size)
      await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
