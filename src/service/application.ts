import { createHash, randomUUID } from "node:crypto";
import { normalizeLanguage, contentLanguageInstruction } from "../i18n";
import { readFile, mkdir, writeFile, realpath } from "node:fs/promises";
import { join, relative, isAbsolute, dirname } from "node:path";
import { z } from "zod";
import {
  tools,
  scopedCodeTools,
  type Input,
  type ToolName,
} from "../contracts/tools";
import {
  ContextoryError,
  type Actor,
  type Entity,
  type Dashboard,
  type FlowGraph,
  type FlowInput,
  type Provider,
  isCompletedState,
} from "../contracts/model";
import { Ledger, digest } from "../storage/ledger";
import { diskUsage } from "../storage/disk-usage.mjs";
import { Workflow } from "../core/workflow";
import { RequestIntake } from "../core/intake";
import { queueDirective, startIntake } from "../contracts/intake";
import { LattixLink } from "./lattix";
import { Worktrees } from "../worktrees/manager";
import { CheckoutSources } from "../worktrees/sources";
import { Cleanup } from "../storage/cleanup";
import { ProjectPortfolio } from "../projects/service";
import { renderReport } from "../core/report";
import { historyPage } from "../core/history";
import { recordUsage, usageSummary } from "../core/usage";
import { hookObservation } from "../contracts/usage";
import {
  approvalGate,
  approvalSafeTool,
  type NativeApprovalScope,
} from "../hooks/approval";
import { hashNativeToolInput } from "../hooks/observation";
import { acknowledgeReviews, reviewMessages } from "../core/conversations";
import { AnalysisManager } from "../analysis/manager";
import { Knowledge, Embeddings } from "../knowledge/search";
import { Catalog } from "../knowledge/catalog";
import { projectExport } from "../knowledge/export";
import { ReleaseManager } from "../releases/manager";
import { RequestGitWorkflow } from "../git/request-workflow";
import { CheckRunner } from "../verification/checks";
import { CodebaseIndex } from "../codebase/index";
import { CodeQueries } from "../codebase/queries";
import { importGraphify } from "../codebase/import";
import { ReferenceCodebases } from "../codebase/references";
import { clients, clientIds } from "../providers/clients";
import { HookRecovery } from "../providers/recovery";
import { WorkspaceProjects } from "./workspace";
import { DocumentationManager } from "../documentation/manager";
import {
  completionNote,
  retrievalGuidance,
  retrievalReminder,
  workflowGuidance,
} from "../agents/instructions";
import {
  sourceSnapshot,
  workspaceFiles,
  workspacePath,
} from "../verification/workspace";
export class Application {
  get uiLanguage() {
    return normalizeLanguage(this.ledger.meta("ui.language"));
  }
  private catalogChangeResult(result: unknown) {
    if (!result || typeof result !== "object" || Array.isArray(result))
      return result;
    const entry = result as {
      kind?: unknown;
      state?: unknown;
      data?: Record<string, unknown>;
    };
    if (entry.kind !== "knowledge_change" || entry.state !== "auto_approved")
      return result;
    const review = (entry.data?.review ?? entry.data?.policyDecision) as
      | { mode?: unknown }
      | undefined;
    if (review?.mode !== "agent-auto" && review?.mode !== "delegated-policy")
      return result;
    const pt = this.uiLanguage === "pt-BR";
    const instruction =
      review.mode === "agent-auto"
        ? pt
          ? "Status de aprovação do Contextory: agent-auto. Esta alteração já foi aprovada automaticamente pelo agente, não por uma pessoa. Continue somente dentro do escopo aprovado e execute as verificações necessárias."
          : "Contextory approval status: agent-auto. This change was already auto-approved by the agent, not by a human. Continue only within the approved scope and run the required checks."
        : pt
          ? "Status de aprovação do Contextory: delegated-policy. Esta alteração já foi aprovada automaticamente pela política do projeto explicitamente habilitada, não por uma pessoa. Continue somente dentro do escopo aprovado e execute as verificações necessárias."
          : "Contextory approval status: delegated-policy. This change was already auto-approved under the explicitly enabled project policy, not by a human. Continue only within the approved scope and run the required checks.";
    return {
      ...entry,
      agentHint: {
        approvalMode: review.mode,
        humanApproved: false,
        instruction,
      },
    };
  }
  readonly hooks: HookRecovery;
  readonly workspace: WorkspaceProjects;
  readonly documentation: DocumentationManager;
  private readonly observations = new Set<string>();
  private readonly nativeHookPermits = new Map<
    string,
    {
      provider: Provider;
      nativeSession: string;
      agentScope: string;
      tool: string;
      toolUseId: string;
      inputHash: string;
      expiresAt: number;
    }
  >();
  readonly releases: ReleaseManager;
  readonly requestGit: RequestGitWorkflow;
  readonly workflow: Workflow;
  readonly intake: RequestIntake;
  readonly lattix: LattixLink;
  readonly worktrees: Worktrees;
  readonly checkoutSources: CheckoutSources;
  readonly cleanup: Cleanup;
  readonly portfolio: ProjectPortfolio;
  readonly knowledge: Knowledge;
  readonly catalog: Catalog;
  readonly analysis: AnalysisManager;
  readonly checks: CheckRunner;
  readonly codebase: CodebaseIndex;
  readonly codeQueries: CodeQueries;
  readonly references: ReferenceCodebases;
  editorTrace?: (input: FlowInput) => Promise<FlowGraph>;
  constructor(
    readonly ledger: Ledger,
    readonly storage: string,
    workerPath: string,
    embeddingDirectory: string,
  ) {
    this.hooks = new HookRecovery(
      ledger,
      storage,
      join(dirname(workerPath), "contextory-hook.mjs"),
    );
    this.workspace = new WorkspaceProjects(this);
    this.releases = new ReleaseManager(ledger);
    this.requestGit = new RequestGitWorkflow(ledger);
    this.workflow = new Workflow(ledger);
    this.worktrees = new Worktrees(ledger);
    this.cleanup = new Cleanup(ledger, this.worktrees);
    this.portfolio = new ProjectPortfolio(storage, ledger);
    this.intake = new RequestIntake(ledger);
    this.lattix = new LattixLink(ledger.root);
    this.documentation = new DocumentationManager(
      this.workflow,
      join(dirname(workerPath), "documentation"),
      storage,
    );
    this.catalog = new Catalog(ledger, this.workflow);
    this.knowledge = new Knowledge(ledger, new Embeddings(embeddingDirectory));
    this.checkoutSources = new CheckoutSources(
      this.worktrees,
      storage,
      workerPath,
      this.knowledge,
    );
    this.analysis = new AnalysisManager(ledger.root, workerPath);
    this.codebase = new CodebaseIndex(ledger, workerPath);
    this.codeQueries = new CodeQueries(this.codebase, this.knowledge);
    this.references = new ReferenceCodebases(
      ledger,
      storage,
      workerPath,
      this.knowledge.embeddings,
    );
    this.checks = new CheckRunner(
      this.workflow,
      join(storage, "artifacts"),
      [],
    );
    this.checks.resolveExecution = (id) =>
      this.worktrees.execution(undefined, id);
    this.releases.beforePrepare = async () => {
      const pending = await this.worktrees.integrations();
      if (pending.worktrees.some((w) => w.eligible))
        throw new ContextoryError(
          "WORKTREE_INTEGRATION_PENDING",
          "Review and integrate eligible completed worktrees before preparing the final release snapshot.",
        );
    };
  }
  async createRequestRecord(
    input: Input<"contextory_request_change">,
    actor: Actor,
    workspaceRequest?: import("../contracts/model").WorkspaceRequest,
  ) {
    const request = this.workflow.request(input, actor, workspaceRequest);
    if (input.action !== "create") return request;
    return this.requestGit.ensureRequestBranch(request.id, actor);
  }
  idleIntakeOffer(id?: string) {
    return this.catalog.pending().length
      ? undefined
      : this.intake.idleOffer(id);
  }
  submitIntake(raw: unknown, actor: Actor) {
    const input = startIntake.parse(raw);
    if (queueDirective(input.prompt)?.kind === "priority")
      throw new ContextoryError(
        "INTAKE_PRIORITY",
        "Handle a priority message in the current conversation.",
      );
    if (input.projectIds) {
      const info = this.workspace.info(input.workspaceId);
      if (
        new Set(input.projectIds).size !== input.projectIds.length ||
        !input.projectIds.includes(this.ledger.projectId) ||
        input.projectIds.some(
          (id) => !info.projects.some((project) => project.id === id),
        )
      )
        throw new ContextoryError(
          "INVALID_PROJECT_SCOPE",
          "Choose distinct active projects including this project.",
        );
      input.workspaceId = info.id;
    }
    return this.intake.start(input, actor);
  }
  private approvalPending() {
    return this.catalog.pending().map((proposal) => {
      const row = this.ledger.db
        .prepare(
          "SELECT data FROM audit WHERE type='approval.native_origin' AND entity_id=? ORDER BY sequence DESC LIMIT 1",
        )
        .get(proposal.id) as { data: string } | undefined;
      const nativeApprovalOrigin = row
        ? (JSON.parse(row.data) as Record<string, unknown>)
        : undefined;
      return {
        ...proposal,
        data: { ...proposal.data, nativeApprovalOrigin },
      };
    });
  }
  private nativeScope(
    provider: Provider,
    event: ReturnType<typeof hookObservation.parse>,
  ): NativeApprovalScope | undefined {
    if (
      provider !== "claude" ||
      event.agentIdentityVerified !== true ||
      event.nativeSession === "unknown"
    )
      return undefined;
    return {
      provider,
      nativeSession: event.nativeSession,
      agentScope: event.agentId ?? "main",
      identityVerified: true,
    };
  }
  private captureNativeProposal(
    provider: Provider,
    event: ReturnType<typeof hookObservation.parse>,
  ) {
    const proposalRef = event.nativeProposal;
    if (
      provider !== "claude" ||
      event.agentIdentityVerified !== true ||
      !event.toolUseId ||
      !proposalRef ||
      !["pending", "auto_approved"].includes(proposalRef.state)
    )
      return;
    let proposal: import("../contracts/model").Entity;
    try {
      proposal = this.ledger.get(proposalRef.id);
    } catch {
      return;
    }
    if (
      proposal.kind !== "knowledge_change" ||
      proposal.state !== proposalRef.state ||
      proposal.revision !== proposalRef.revision ||
      (proposalRef.specId && proposal.parentId !== proposalRef.specId) ||
      (proposalRef.targetId &&
        proposal.data.targetId !== proposalRef.targetId) ||
      (proposalRef.targetRevision &&
        proposal.data.targetRevision !== proposalRef.targetRevision)
    )
      return;
    const policyDecision = proposal.data.policyDecision as
      | { mode?: string; policyRevision?: number; targetRevision?: number }
      | undefined;
    const delegatedPolicyDecision =
      proposal.state === "auto_approved" &&
      policyDecision?.mode === "delegated-policy";
    if (proposal.state === "auto_approved" && !delegatedPolicyDecision) return;
    this.ledger.audit(
      delegatedPolicyDecision
        ? "catalog.policy_agent_attributed"
        : "approval.native_origin",
      proposal.id,
      { id: "hook:claude", provider, human: false },
      {
        provider,
        nativeSession: event.nativeSession,
        agentScope: event.agentId ?? "main",
        agentId: event.agentId,
        toolUseId: event.toolUseId,
        proposalRevision: proposal.revision,
        targetId: proposal.data.targetId,
        targetRevision:
          policyDecision?.targetRevision ?? proposal.data.targetRevision,
        policyRevision: policyDecision?.policyRevision,
      },
    );
    this.ledger.onChange();
  }
  private makeNativeApprovalPrompt(
    event: ReturnType<typeof hookObservation.parse>,
    scope: NativeApprovalScope | undefined,
    pending: import("../contracts/model").Entity[],
  ) {
    if (
      !scope ||
      event.event !== "PreToolUse" ||
      event.tool !== "AskUserQuestion" ||
      !event.toolUseId
    )
      return undefined;
    const proposal = pending.find((item) => {
      const origin = item.data.nativeApprovalOrigin as
        | { provider?: string; nativeSession?: string; agentScope?: string }
        | undefined;
      return (
        item.state === "pending" &&
        origin?.provider === scope.provider &&
        origin.nativeSession === scope.nativeSession &&
        origin.agentScope === scope.agentScope
      );
    });
    if (!proposal) return undefined;
    const pt = this.uiLanguage === "pt-BR";
    const labels = pt
      ? { approve: "Aprovar", reject: "Rejeitar" }
      : { approve: "Approve", reject: "Reject" };
    const content = proposal.data.content as {
      title?: string;
      description?: string;
    };
    const explanation = proposal.data.explanation as
      | { change?: string; approvalReason?: string; behavior?: string }
      | undefined;
    const title = (content.title ?? proposal.title).slice(0, 160);
    const change = String(
      explanation?.change ?? content.description ?? proposal.data.reason,
    ).slice(0, 500);
    const question = pt
      ? `Revisão do Contextory: ${proposal.id}, revisão ${proposal.revision}, alvo ${proposal.data.targetId} revisão ${proposal.data.targetRevision}. Proposta do agente: ${title}. ${change}. Escolha Aprovar ou Rejeitar. Sempre mostre o campo “Other” para que o usuário possa escrever instruções de revisão. Essas instruções deixam a proposta pendente; o agente deve revisá-la e perguntar novamente antes de implementar.`
      : `Contextory review: ${proposal.id}, proposal revision ${proposal.revision}, target ${proposal.data.targetId} revision ${proposal.data.targetRevision}. Agent proposal: ${title}. ${change}. Choose Approve or Reject. Always show the “Other” field so the user can write review instructions. Those instructions keep the proposal pending; the agent must revise it and ask again before implementing.`;
    const prompt = {
      question: question.slice(0, 2000),
      header: pt ? "Revisão" : "Review",
      options: [
        {
          label: labels.approve,
          description: pt
            ? "Aprovar esta revisão exata da proposta."
            : "Approve this exact proposal revision.",
        },
        {
          label: labels.reject,
          description: pt
            ? "Rejeitar esta revisão exata da proposta."
            : "Reject this exact proposal revision.",
        },
      ],
      approveLabel: labels.approve,
      rejectLabel: labels.reject,
    };
    const previousChallenge = this.nativeAnswerChallenge(event.toolUseId);
    if (previousChallenge?.proposalId === proposal.id)
      return {
        question: String(previousChallenge.data.question),
        header: pt ? "Revisão" : "Review",
        options: [
          {
            label: String(previousChallenge.data.approveLabel),
            description: pt
              ? "Aprovar esta revisão exata da proposta."
              : "Approve this exact proposal revision.",
          },
          {
            label: String(previousChallenge.data.rejectLabel),
            description: pt
              ? "Rejeitar esta revisão exata da proposta."
              : "Reject this exact proposal revision.",
          },
        ],
      };
    this.ledger.audit(
      "approval.native_prompted",
      proposal.id,
      { id: "hook:claude", provider: scope.provider, human: false },
      {
        provider: scope.provider,
        nativeSession: scope.nativeSession,
        agentScope: scope.agentScope,
        toolUseId: event.toolUseId,
        question: prompt.question,
        approveLabel: prompt.approveLabel,
        rejectLabel: prompt.rejectLabel,
        proposalRevision: proposal.revision,
        targetRevision: proposal.data.targetRevision,
        uiLanguage: this.uiLanguage,
      },
    );
    this.ledger.onChange();
    return {
      question: prompt.question,
      header: prompt.header,
      options: prompt.options,
    };
  }
  private nativeAnswerChallenge(toolUseId: string) {
    const rows = this.ledger.db
      .prepare(
        "SELECT entity_id,data FROM audit WHERE type='approval.native_prompted' ORDER BY sequence DESC LIMIT 500",
      )
      .all() as { entity_id: string; data: string }[];
    for (const row of rows) {
      const data = JSON.parse(row.data) as Record<string, unknown>;
      if (data.toolUseId === toolUseId)
        return { proposalId: row.entity_id, data };
    }
    return undefined;
  }
  private hasNativeAnswer(toolUseId: string) {
    const rows = this.ledger.db
      .prepare(
        "SELECT data FROM audit WHERE type='approval.native_answer' ORDER BY sequence DESC LIMIT 500",
      )
      .all() as { data: string }[];
    return rows.some(
      (row) =>
        (JSON.parse(row.data) as Record<string, unknown>).toolUseId ===
        toolUseId,
    );
  }
  private async captureNativeAnswer(
    provider: Provider,
    event: ReturnType<typeof hookObservation.parse>,
  ) {
    if (
      provider !== "claude" ||
      event.event !== "PostToolUse" ||
      event.tool !== "AskUserQuestion" ||
      event.agentIdentityVerified !== true ||
      !event.toolUseId ||
      !event.nativeAnswer
    )
      return undefined;
    const challenge = this.nativeAnswerChallenge(event.toolUseId);
    if (!challenge || this.hasNativeAnswer(event.toolUseId)) return undefined;
    const scope = {
      provider,
      nativeSession: event.nativeSession,
      agentScope: event.agentId ?? "main",
    };
    if (
      challenge.data.provider !== scope.provider ||
      challenge.data.nativeSession !== scope.nativeSession ||
      challenge.data.agentScope !== scope.agentScope ||
      challenge.data.question !== event.nativeAnswer.question
    ) {
      this.ledger.audit(
        "approval.native_answer_ignored",
        challenge.proposalId,
        { id: "hook:claude", provider, human: false },
        { toolUseId: event.toolUseId, reason: "mismatched-caller-or-question" },
      );
      return undefined;
    }
    const actor = {
      id: "claude-native-user",
      provider,
      human: true,
    } as const;
    const answer = event.nativeAnswer.answer.trim();
    let action: "approve" | "reject" | "feedback";
    let reason: string;
    if (answer === challenge.data.approveLabel) {
      action = "approve";
      reason = "Approved from Claude Code's native user question.";
    } else if (answer === challenge.data.rejectLabel) {
      action = "reject";
      reason = "Rejected from Claude Code's native user question.";
    } else if (answer && answer !== "Other") {
      action = "feedback";
      reason = answer;
    } else {
      return undefined;
    }
    let proposal: import("../contracts/model").Entity;
    try {
      proposal = this.ledger.get(challenge.proposalId);
      if (
        proposal.kind !== "knowledge_change" ||
        proposal.state !== "pending" ||
        proposal.revision !== challenge.data.proposalRevision ||
        proposal.data.targetRevision !== challenge.data.targetRevision
      )
        throw new ContextoryError(
          "REVISION_CONFLICT",
          "The proposal changed after this question was opened.",
        );
      const operationId = `native-review-${createHash("sha256")
        .update(`${provider}:${event.nativeSession}:${event.toolUseId}`)
        .digest("hex")
        .slice(0, 32)}`;
      await this.catalog.review(
        {
          operationId,
          id: proposal.id,
          expectedRevision: proposal.revision,
          action,
          reason,
        },
        actor,
        {
          provider,
          nativeSession: event.nativeSession,
          agentScope: event.agentId ?? "main",
          toolUseId: event.toolUseId,
          proposalRevision: proposal.revision,
          targetRevision: Number(proposal.data.targetRevision),
          answer: action === "feedback" ? answer : action,
        },
      );
      this.ledger.audit("approval.native_answer", proposal.id, actor, {
        provider,
        nativeSession: event.nativeSession,
        agentScope: event.agentId ?? "main",
        toolUseId: event.toolUseId,
        proposalRevision: proposal.revision,
        targetRevision: proposal.data.targetRevision,
        action,
        answer: action === "feedback" ? answer : action,
      });
      this.ledger.onChange();
      if (action === "feedback")
        return this.uiLanguage === "pt-BR"
          ? `O usuário pediu alterações na proposta ${proposal.id}, agora na revisão ${this.ledger.get(proposal.id).revision}, sob a especificação ${proposal.parentId}, e deixou estas instruções: ${answer}. Concentre o trabalho em atender a revisão: confira as fontes e verificações relevantes e atualize essa mesma proposta e sua explicação com contextory_catalog_change. A proposta continua pendente; não implemente a mudança. Depois de revisar, faça uma nova pergunta de aprovação. Se o usuário pedir mais alterações, repita este ciclo.`
          : `The user requested changes to proposal ${proposal.id}, now at revision ${this.ledger.get(proposal.id).revision}, under spec ${proposal.parentId}, and left these instructions: ${answer}. Focus your work on addressing this review: inspect the relevant sources and checks, then update this same proposal and its explanation with contextory_catalog_change. The proposal remains pending; do not implement it. After revising, ask a fresh approval question. If the user requests more changes, repeat this cycle.`;
      return undefined;
    } catch (error) {
      this.ledger.audit(
        "approval.native_answer_ignored",
        challenge.proposalId,
        { id: "hook:claude", provider, human: false },
        {
          toolUseId: event.toolUseId,
          reason:
            error instanceof ContextoryError ? error.code : "review-failed",
        },
      );
      this.ledger.onChange();
      return this.uiLanguage === "pt-BR"
        ? "A pergunta nativa não alterou a proposta porque sua revisão mudou ou suas fontes estão desatualizadas. Consulte a fila Aprovações no Contextory e deixe a proposta pendente até uma revisão válida."
        : "The native answer did not change this proposal because its revision changed or its sources are stale. Use Contextory's Approvals queue and keep the proposal pending until it can be reviewed safely.";
    }
  }
  private consumeNativePermit(
    token: string | undefined,
    actor: Actor,
    tool: string,
    input: unknown,
  ) {
    if (!token) return false;
    const permit = this.nativeHookPermits.get(token);
    this.nativeHookPermits.delete(token);
    return Boolean(
      permit &&
        permit.expiresAt >= Date.now() &&
        actor.provider === permit.provider &&
        tool === permit.tool &&
        hashNativeToolInput(input) === permit.inputHash,
    );
  }
  private makeNativePermit(
    event: ReturnType<typeof hookObservation.parse>,
    scope: NativeApprovalScope | undefined,
    gate: ReturnType<typeof approvalGate>,
  ) {
    if (
      !scope ||
      !gate.siblingAgent ||
      event.event !== "PreToolUse" ||
      !event.tool?.startsWith("contextory_") ||
      !event.toolUseId ||
      !event.toolInputHash
    )
      return undefined;
    const now = Date.now();
    for (const [key, permit] of this.nativeHookPermits)
      if (permit.expiresAt < now) this.nativeHookPermits.delete(key);
    const token = randomUUID();
    this.nativeHookPermits.set(token, {
      provider: scope.provider,
      nativeSession: scope.nativeSession,
      agentScope: scope.agentScope,
      tool: event.tool,
      toolUseId: event.toolUseId,
      inputHash: event.toolInputHash,
      expiresAt: now + 30000,
    });
    return token;
  }
  dashboard(): Dashboard {
    const attemptStartedAt: Record<string, string> = {};
    for (const row of this.ledger.db
      .prepare(
        "SELECT entity_id,time FROM audit WHERE type='spec.claimed' ORDER BY sequence",
      )
      .all())
      attemptStartedAt[String(row.entity_id)] = String(row.time);
    return {
      uiLanguage: this.uiLanguage,
      intake: this.intake.entries(),
      approvalPolicy: this.catalog.approvalPolicy(),
      checkSkipPolicy: this.checks.skipPolicyStatus(),
      catalog: this.catalog.summary(),
      attemptStartedAt,
      checks: [...this.checks.running.keys()].map((id) => {
        const job = this.checks.job(id);
        const data = job.data as { specId: string; recipe: { name: string } };
        return {
          id,
          specId: data.specId,
          name: data.recipe.name,
          state: job.state,
        };
      }),
      workspace: this.workspace.info(),
      versioning: this.releases.status(),
      root: this.ledger.root,
      projectId: this.ledger.projectId,
      sequence: this.ledger.sequence(),
      entities: this.ledger
        .all()
        .filter((e) => e.kind !== "release" && e.kind !== "intake")
        .map((e) => ({ ...e, projectId: this.ledger.projectId })),
      events: historyPage(this.ledger, 3).events,
      recipes: this.checks.recipes,
      connections: clientIds
        .filter(
          (id) =>
            id !== "generic" ||
            this.ledger.meta("configured:generic") === "true" ||
            this.ledger.meta("mcp:generic"),
        )
        .map((provider) => ({
          provider,
          configured: this.ledger.meta(`configured:${provider}`) === "true",
          mcpSeen: this.ledger.meta(`mcp:${provider}`),
          hookSeen: this.ledger.meta(`hook:${provider}`),
          lastEvent: this.ledger.meta(`event:${provider}`),
          mcpCurrent: this.observations.has(`mcp:${provider}`),
          hookCurrent: this.observations.has(`hook:${provider}`),
        })),
      semantic: this.knowledge.embeddings.status(),
      codebase: this.codebase.status(),
      references: this.references.list(),
    };
  }
  brief(specId?: string) {
    const specs = this.ledger
      .all("spec")
      .filter((s) =>
        specId
          ? s.id === specId
          : !isCompletedState(s.state) && s.state !== "cancelled",
      );
    return {
      uiLanguage: this.uiLanguage,
      contentLanguageInstruction: contentLanguageInstruction(this.uiLanguage),
      root: this.ledger.root,
      projectId: this.ledger.projectId,
      workspace: this.workspace.info(),
      sequence: this.ledger.sequence(),
      specs: specs.slice(0, 20),
      recipes: this.checks.recipes,
      codebase: this.codebase.status(),
      catalog: this.catalog.summary(),
      versioning: this.releases.status(),
      references: this.references.list(),
      requests: this.ledger
        .all("request")
        .filter((r) => !isCompletedState(r.state) && r.state !== "cancelled"),
      retrieval: retrievalGuidance,
      workflow: workflowGuidance,
      note: `${retrievalReminder} ${completionNote}`,
      clients: clientIds.map((id) => ({
        id,
        label: clients[id].label,
        hooks: Boolean(clients[id].hooksPath),
        contextFormat: clients[id].contextFormat,
      })),
      architecture: this.codebase.status().snapshotId
        ? {
            ...JSON.parse(this.ledger.meta("code.orientation") ?? "{}"),
            contextTool: "contextory_code_context_get",
          }
        : {
            contextTool: "contextory_code_context_get",
            detail:
              "The local code graph is prepared in the background or on the first code query.",
          },
    };
  }
  async call(name: string, raw: unknown, actor: Actor): Promise<unknown> {
    const rawRecord =
      raw && typeof raw === "object"
        ? ({ ...(raw as Record<string, unknown>) } as Record<string, unknown>)
        : {};
    const nativePermit =
      typeof rawRecord.__contextoryNativePermit === "string"
        ? rawRecord.__contextoryNativePermit
        : undefined;
    delete rawRecord.__contextoryNativePermit;
    const permitValid = this.consumeNativePermit(
      nativePermit,
      actor,
      name,
      rawRecord,
    );
    if (nativePermit && !permitValid)
      throw new ContextoryError(
        "APPROVAL_REQUIRED",
        "The native hook permission is invalid or expired. Retry through the trusted Claude Code hook.",
      );
    const scope = {
      projectId: name.startsWith("lattix_")
        ? rawRecord.contextoryProjectId
        : rawRecord.projectId,
      workspaceId: rawRecord.workspaceId,
    };
    const worktreeId =
      typeof rawRecord.worktreeId === "string"
        ? rawRecord.worktreeId
        : undefined;
    if (rawRecord.worktreeId !== undefined && !worktreeId)
      throw new ContextoryError(
        "INVALID_ARGUMENT",
        "worktreeId must identify a verified checkout.",
      );
    for (const value of [scope.projectId, scope.workspaceId])
      if (
        value !== undefined &&
        (typeof value !== "string" || !value.length || value.length > 160)
      )
        throw new ContextoryError(
          "INVALID_ARGUMENT",
          "Project and workspace scope must be nonempty IDs.",
        );
    if (
      scope.projectId &&
      scope.projectId !== "current" &&
      scope.projectId !== this.ledger.projectId
    )
      throw new ContextoryError(
        "WRONG_PROJECT",
        "This application owns a different project; route explicitly through its workspace service.",
      );
    if (scope.workspaceId)
      this.workspace.assertContext(String(scope.workspaceId));
    if (!(name in tools))
      throw new ContextoryError("UNKNOWN_TOOL", `Unknown tool: ${name}`);
    const key = name as ToolName;
    const parsed = tools[key].schema.safeParse(rawRecord);
    if (!parsed.success)
      throw new ContextoryError(
        "INVALID_ARGUMENT",
        parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ")
          .slice(0, 2000),
      );
    const a = parsed.data;
    if (
      !actor.human &&
      !approvalSafeTool(key) &&
      !key.startsWith("lattix_") &&
      !["contextory_catalog_review", "contextory_outcome_submit"].includes(
        key,
      ) &&
      !(
        key === "contextory_spec_change" &&
        (a as Input<"contextory_spec_change">).action === "complete"
      )
    ) {
      const gate = approvalGate(this.approvalPending(), "PreToolUse", key);
      if (gate.blocked && !permitValid)
        throw new ContextoryError("APPROVAL_REQUIRED", gate.reason);
    }
    if (
      raw &&
      typeof raw === "object" &&
      "codebaseId" in raw &&
      !scopedCodeTools.includes(key) &&
      key !== "contextory_codebase_change"
    )
      throw new ContextoryError(
        "INVALID_ARGUMENT",
        "codebaseId scopes source analysis only; workflow records always belong to the current project.",
      );
    const codebaseId = (a as { codebaseId?: string }).codebaseId;
    if (key.startsWith("lattix_"))
      return this.portfolio.call(key, a as Record<string, unknown>);
    if (
      codebaseId &&
      codebaseId !== "current" &&
      (a as { specId?: string }).specId
    )
      throw new ContextoryError(
        "INVALID_ARGUMENT",
        "Reference source retrieval cannot use a current-project specification.",
      );
    const boundWorktree = this.worktrees.binding(
      (a as { specId?: string }).specId,
    );
    if ((worktreeId || boundWorktree) && scopedCodeTools.includes(key)) {
      if (codebaseId && codebaseId !== "current")
        throw new ContextoryError(
          "INVALID_ARGUMENT",
          "Choose a worktree or a read-only reference, not both.",
        );
      if (boundWorktree && worktreeId && boundWorktree !== worktreeId)
        throw new ContextoryError(
          "WRONG_WORKTREE",
          "Source retrieval must use the specification's checkout.",
        );
      return this.checkoutSources.use(
        worktreeId ?? boundWorktree!,
        this.codebase.pythonExecutable,
        async (runtime, checkout) => {
          let result: unknown;
          const p = a as Record<string, any>;
          switch (key) {
            case "contextory_search":
              result = await runtime.queries.search(p.query, p.mode, p.limit);
              break;
            case "contextory_code_context_get":
              result = await runtime.queries.context(
                p.query,
                p.paths,
                undefined,
                p.budgetTokens,
              );
              break;
            case "contextory_code_architecture_get":
              if (p.refresh) await runtime.index.fresh();
              result = runtime.queries.architecture();
              break;
            case "contextory_code_path_get":
              result = await runtime.queries.path(
                p.from,
                p.to,
                p.direction,
                p.maxDepth,
              );
              break;
            case "contextory_code_index_refresh":
              result = p.graphifyPath
                ? await importGraphify(runtime.index, p.graphifyPath)
                : await runtime.index.refresh();
              break;
            case "contextory_impact_get":
              result = await runtime.queries.impact(
                p.id,
                p.direction,
                p.depth,
                p.limit,
              );
              break;
            case "contextory_flow_trace":
              await workspacePath(checkout.root, p.root.path);
              result = await runtime.analysis.trace(p as FlowInput);
              break;
            case "contextory_flow_expand":
              result = await this.expand(
                a as Input<"contextory_flow_expand">,
                runtime.analysis,
                async (input) => {
                  await workspacePath(checkout.root, input.root.path);
                  return runtime.analysis.trace(input);
                },
              );
              break;
          }
          const scoped = (value: any): any =>
            Array.isArray(value)
              ? value.map(scoped)
              : value && typeof value === "object"
                ? {
                    ...Object.fromEntries(
                      Object.entries(value).map(([k, v]) => [k, scoped(v)]),
                    ),
                    ...(typeof value.path === "string"
                      ? {
                          worktreeId: checkout.id,
                          projectId: this.ledger.projectId,
                        }
                      : {}),
                  }
                : value;
          return {
            ...scoped(result),
            worktree: checkout,
            projectId: this.ledger.projectId,
          };
        },
      );
    }
    if (
      codebaseId &&
      codebaseId !== "current" &&
      scopedCodeTools.includes(key)
    ) {
      return this.references.use(
        codebaseId,
        this.codebase.pythonExecutable,
        async (runtime, info) => {
          let result: object;
          switch (key) {
            case "contextory_search": {
              const p = a as Input<typeof key>;
              result = await runtime.queries.search(p.query, p.mode, p.limit);
              break;
            }
            case "contextory_code_context_get": {
              const p = a as Input<typeof key>;
              if (p.specId)
                throw new ContextoryError(
                  "INVALID_ARGUMENT",
                  "Reference analysis cannot use current-project specifications.",
                );
              return runtime.queries.context(
                p.query,
                p.paths,
                undefined,
                p.budgetTokens,
              );
            }
            case "contextory_code_architecture_get": {
              if ((a as Input<typeof key>).refresh) await runtime.index.fresh();
              result = runtime.queries.architecture();
              break;
            }
            case "contextory_code_path_get": {
              const p = a as Input<typeof key>;
              result = await runtime.queries.path(
                p.from,
                p.to,
                p.direction,
                p.maxDepth,
              );
              break;
            }
            case "contextory_code_index_refresh": {
              const p = a as Input<typeof key>;
              result = p.graphifyPath
                ? await importGraphify(runtime.index, p.graphifyPath)
                : await runtime.index.refresh();
              break;
            }
            case "contextory_impact_get": {
              const p = a as Input<typeof key>;
              result = await runtime.queries.impact(
                p.id,
                p.direction,
                p.depth,
                p.limit,
              );
              break;
            }
            case "contextory_flow_trace": {
              const input = a as Input<typeof key>;
              await workspacePath(info.root, input.root.path);
              result = await runtime.analysis.trace(input);
              break;
            }
            case "contextory_flow_expand":
              result = await this.expand(
                a as Input<typeof key>,
                runtime.analysis,
                async (input) => {
                  await workspacePath(info.root, input.root.path);
                  return runtime.analysis.trace(input);
                },
              );
              break;
            default:
              throw new ContextoryError(
                "UNKNOWN_TOOL",
                "Unsupported reference analysis.",
              );
          }
          return { ...result, codebase: info };
        },
      );
    }
    switch (key) {
      case "contextory_worktree_get":
        return this.worktrees.inspect();
      case "contextory_worktree_change":
        return this.worktrees.change(a as Input<typeof key>, actor);
      case "contextory_cleanup_plan":
        return this.cleanup.plan(a as Input<typeof key>);
      case "contextory_cleanup_change": {
        const p = a as Input<typeof key>;
        if (p.action === "get") return this.cleanup.get(p.planId);
        if (
          !p.expectedRevision ||
          !p.selected ||
          !p.operationId ||
          !p.authorization
        )
          throw new ContextoryError(
            "INVALID_ARGUMENT",
            "Supply the current plan revision, selected candidate IDs, operationId and authorized scope.",
          );
        return this.cleanup.apply(
          {
            planId: p.planId,
            expectedRevision: p.expectedRevision,
            selected: p.selected,
            operationId: p.operationId,
            authorization: p.authorization,
          },
          actor,
        );
      }
      case "contextory_release_integrations_get":
        return this.worktrees.integrations();
      case "contextory_release_integrations_change":
        return this.integrateWorktrees(a as Input<typeof key>, actor);
      case "contextory_docs_get":
        return this.documentation.get(a as Input<typeof key>);
      case "contextory_docs_run":
        return this.documentation.run(
          a as Input<typeof key>,
          actor,
          this.codebase.pythonExecutable,
        );
      case "contextory_docs_link":
        return this.documentation.link(a as Input<typeof key>, actor);
      case "contextory_hooks_rebuild":
        return {
          ...(await this.hooks.rebuild(a as Input<typeof key>, actor)),
          observations: {
            mcp: this.observations.has(
              `mcp:${(a as Input<typeof key>).provider}`,
            ),
            hooks: this.observations.has(
              `hook:${(a as Input<typeof key>).provider}`,
            ),
          },
        };
      case "contextory_workspace_get":
        return this.workspace.get(
          (a as Input<typeof key>).groupId,
          scope.workspaceId as string | undefined,
          actor,
        );
      case "contextory_workspace_request_create":
        return this.workspace.create(
          a as Input<typeof key>,
          scope.workspaceId as string | undefined,
          actor,
        );
      case "contextory_disk_usage_get":
        return {
          ...(await diskUsage(
            (await this.worktrees.execution(undefined, worktreeId)).root,
            (a as Input<typeof key>).paths,
          )),
          projectId: this.ledger.projectId,
        };
      case "contextory_version_get":
        return this.releases.get(a as Input<typeof key>);
      case "contextory_release_prepare":
        return this.releases.prepare(a as Input<typeof key>, actor);
      case "contextory_release_change":
        return this.releases.change(a as Input<typeof key>, actor);
      case "contextory_release_reconcile":
        return this.releases.reconcile(a as Input<typeof key>, actor);
      case "contextory_project_export":
        return projectExport(this, a as Input<typeof key>);
      case "contextory_catalog_get":
        return this.catalog.get(a as Input<typeof key>);
      case "contextory_catalog_change":
        return this.catalogChangeResult(
          await new Catalog(
            this.ledger,
            this.workflow,
            await this.worktrees.execution(
              (a as Input<typeof key>).specId,
              worktreeId,
            ),
          ).change(a as Input<typeof key>, actor),
        );
      case "contextory_catalog_review":
        return this.catalog.review(a as Input<typeof key>, actor);
      case "contextory_catalog_migrate":
        await this.codebase.fresh();
        return this.catalog.migrate(a as Input<typeof key>, actor);
      case "contextory_codebase_list":
        return {
          current: {
            id: "current",
            name: this.ledger.root.split(/[\\/]/).pop(),
            root: this.ledger.root,
            role: "current",
          },
          references: this.references.list(),
        };
      case "contextory_codebase_change": {
        const p = a as Input<typeof key>;
        return p.action === "add"
          ? this.references.add({ ...p, root: p.root! }, actor)
          : this.references.remove({ ...p, codebaseId: p.codebaseId! }, actor);
      }
      case "contextory_context_get":
        return this.brief((a as Input<typeof key>).specId);
      case "contextory_history_get": {
        const p = a as Input<typeof key>;
        return historyPage(this.ledger, p.limit, p.before, p.entityId);
      }
      case "contextory_usage_get":
        return usageSummary(this.ledger, a as Input<typeof key>);
      case "contextory_entity_get": {
        const p = a as Input<typeof key>;
        if (/^ART-[\da-f-]{36}$/.test(p.id)) {
          const content = await readFile(
            join(this.storage, "artifacts", `${p.id}.json`),
            "utf8",
          );
          const start = p.offset * 400;
          return {
            artifactId: p.id,
            content: content.slice(start, start + p.limit * 400),
            offset: p.offset,
            nextOffset:
              start + p.limit * 400 < content.length
                ? p.offset + p.limit
                : null,
            totalCharacters: content.length,
            encoding: "JSON text in 400-character pages",
          };
        }
        return p.id.startsWith("JOB-")
          ? this.checks.job(p.id)
          : {
              entity: this.ledger.get(p.id, p.revision),
              children: this.ledger.list(p.id, p.limit, p.offset),
              offset: p.offset,
            };
      }
      case "contextory_request_change":
        return this.createRequestRecord(
          a as Input<"contextory_request_change">,
          actor,
        );
      case "contextory_request_queue_get":
        return {
          entries: this.intake
            .entries()
            .map(({ id, title, state, createdAt }) => ({
              id,
              title,
              state,
              createdAt,
            })),
        };
      case "contextory_request_queue_take":
        if (this.catalog.pending().length)
          throw new ContextoryError(
            "INTAKE_BUSY",
            "Finish pending project reviews before taking another request.",
          );
        return this.intake.take(
          (a as Input<typeof key>).id,
          async (input, submitter, entry) => {
            const projectIds = entry.data.projectIds as string[] | undefined;
            if (!projectIds)
              return this.createRequestRecord(
                { action: "create", ...input },
                submitter,
              );
            const group = await this.workspace.create(
              { ...input, projectIds },
              String(entry.data.workspaceId),
              submitter,
            );
            const branch = this.workspace.localBranch(group.id);
            if (!branch)
              throw new ContextoryError(
                "INTAKE_SCOPE",
                "The queued request could not create its project branch.",
              );
            return this.ledger.get(branch.request.id);
          },
        );
      case "contextory_request_queue_add": {
        const p = a as Input<typeof key>;
        this.workflow.assertLease(p.specId, p.leaseId, actor);
        return this.submitIntake(
          { operationId: p.operationId, prompt: p.prompt },
          actor,
        );
      }
      case "contextory_lattix_get": {
        const project = await this.portfolio.match(this.ledger.root);
        if (project)
          return {
            status: "connected",
            project: {
              id: project.id,
              root: this.ledger.root,
              metadata: project.metadata,
            },
            dependencies: (await this.portfolio.data()).dependencies.filter(
              (d) => d.consumerId === project.id,
            ),
            source: "bundled-portfolio",
          };
        return this.lattix.get();
      }
      case "contextory_spec_change": {
        const p = a as Input<typeof key>;
        let snapshot: Awaited<ReturnType<typeof sourceSnapshot>> | undefined;
        let gitCommit: Record<string, unknown> | undefined;
        if (p.action === "complete" && p.id) {
          const spec = this.ledger.get(p.id);
          const outcome = spec.data.latestOutcome
            ? this.ledger.get(String(spec.data.latestOutcome))
            : undefined;
          await new Catalog(
            this.ledger,
            this.workflow,
            await this.worktrees.execution(p.id, worktreeId),
          ).verify(
            p.id,
            outcome?.data
              .catalog as Input<"contextory_outcome_submit">["catalog"],
          );
          snapshot = await this.worktrees.snapshot(p.id, worktreeId);
          this.workflow.assertCanComplete(p.id, p.expectedRevision!, snapshot);
          gitCommit = await new RequestGitWorkflow(
            this.ledger,
            (await this.worktrees.execution(p.id, worktreeId)).root,
          ).commitSpec(p.id, actor, p.operationId);
        }
        const result = this.workflow.spec(p, actor, snapshot, gitCommit);
        if (p.action === "milestone")
          return this.requestGit.ensureMilestoneBranch(result.id, actor);
        return result;
      }
      case "contextory_criterion_waive":
        return this.workflow.waiver(
          a as Input<typeof key>,
          actor,
          await this.worktrees.snapshot(
            (a as Input<typeof key>).specId,
            worktreeId,
          ),
        );
      case "contextory_git_change": {
        const p = a as Input<typeof key>;
        if (p.action === "status") return this.requestGit.status(p.targetId);
        if (p.action === "sync") return this.requestGit.sync(p.targetId, actor);
        if (p.action === "ready") return this.requestGit.readiness(p, actor);
        return this.requestGit.merge(p, actor);
      }
      case "contextory_session_attach": {
        const session = this.workflow.session(a as Input<typeof key>, actor);
        if (worktreeId && !session.data.worktreeId)
          return this.worktrees.change(
            {
              action: "session",
              worktreeId,
              sessionId: session.id,
              expectedRevision: session.revision,
              operationId: (a as Input<typeof key>).operationId + ":checkout",
            },
            actor,
          );
        return session;
      }
      case "contextory_spec_lease": {
        const p = a as Input<typeof key>;
        if (p.action === "claim" && worktreeId) {
          const assigned = (await this.worktrees.change(
            {
              action: "associate",
              worktreeId,
              recordId: p.specId,
              expectedRevision: p.expectedRevision,
              operationId: p.operationId + ":checkout",
            },
            actor,
          )) as Entity;
          const session = this.ledger.get(p.sessionId);
          if (!session.data.worktreeId)
            await this.worktrees.change(
              {
                action: "session",
                worktreeId,
                sessionId: session.id,
                expectedRevision: session.revision,
                operationId: p.operationId + ":session",
              },
              actor,
            );
          else if (session.data.worktreeId !== worktreeId)
            throw new ContextoryError(
              "WRONG_WORKTREE",
              "This session is already associated with a different checkout.",
            );
          return this.workflow.lease(
            { ...p, expectedRevision: assigned.revision },
            actor,
          );
        }
        return this.workflow.lease(p, actor);
      }
      case "contextory_finding_record": {
        const p = a as Input<typeof key>;
        const scope = await this.worktrees.execution(p.specId, worktreeId);
        p.sources = p.sources.map((source) => ({
          ...source,
          ...(scope.worktreeId ? { worktreeId: scope.worktreeId } : {}),
        }));
        for (const source of p.sources)
          await workspacePath(scope.root, source.path);
        return this.workflow.finding(p, actor);
      }
      case "contextory_decision_record": {
        const p = a as Input<typeof key>;
        const scope = await this.worktrees.execution(p.specId, worktreeId);
        p.sources = p.sources.map((source) => ({
          ...source,
          ...(scope.worktreeId ? { worktreeId: scope.worktreeId } : {}),
        }));
        for (const source of p.sources)
          await workspacePath(scope.root, source.path);
        return this.workflow.decision(p, actor);
      }
      case "contextory_evidence_record":
        return this.workflow.evidence(
          a as Input<typeof key>,
          actor,
          await this.worktrees.snapshot(
            (a as Input<typeof key>).specId,
            worktreeId,
          ),
        );
      case "contextory_check_run":
        return this.checks.start(
          a as Input<typeof key>,
          actor,
          await this.worktrees.execution(
            (a as Input<typeof key>).specId,
            worktreeId,
          ),
        );
      case "contextory_check_skip":
        return this.checks.skip(
          a as Input<typeof key>,
          actor,
          await this.worktrees.snapshot(
            (a as Input<typeof key>).specId,
            worktreeId,
          ),
        );
      case "contextory_outcome_submit": {
        const p = a as Input<typeof key>;
        await new Catalog(
          this.ledger,
          this.workflow,
          await this.worktrees.execution(p.specId, worktreeId),
        ).verify(p.specId, p.catalog);
        const spec = this.workflow.outcome(
          a as Input<typeof key>,
          actor,
          await this.worktrees.snapshot(
            (a as Input<typeof key>).specId,
            worktreeId,
          ),
        );
        return {
          ...spec,
          nextAction: {
            tool: "contextory_spec_change",
            arguments: {
              action: "complete",
              id: spec.id,
              expectedRevision: spec.revision,
            },
            instruction:
              "Use a new operationId and call this now to mark the spec done. If verification fails, resolve or report the blocker.",
          },
        };
      }
      case "contextory_search": {
        const p = a as Input<typeof key>;
        return this.codeQueries.search(p.query, p.mode, p.limit);
      }
      case "contextory_code_context_get": {
        const p = a as Input<typeof key>;
        const documentation =
          p.budgetTokens >= 1024
            ? await this.documentationContext(
                p.query,
                p.paths[0],
                p.specId,
                Math.min(2400, p.budgetTokens),
              )
            : undefined;
        const reserved = documentation
          ? Math.ceil(
              Buffer.byteLength(JSON.stringify(documentation), "utf8") / 3,
            ) + 64
          : 0;
        const context = await this.codeQueries.context(
          p.query,
          p.paths,
          p.specId,
          p.budgetTokens - reserved,
        );
        return documentation
          ? {
              ...context,
              budgetTokens: p.budgetTokens,
              budgetBytes: p.budgetTokens * 3,
              documentation,
            }
          : context;
      }
      case "contextory_code_architecture_get": {
        const p = a as Input<typeof key>;
        if (p.refresh) await this.codebase.fresh();
        return {
          ...this.codeQueries.architecture(),
          documentation: {
            tool: "contextory_docs_get",
            section: "sections",
            hint: "Filter by a source path to explain this area; source freshness and approved records remain distinct.",
          },
        };
      }
      case "contextory_code_path_get": {
        const p = a as Input<typeof key>;
        return this.codeQueries.path(p.from, p.to, p.direction, p.maxDepth);
      }
      case "contextory_code_index_refresh": {
        const p = a as Input<typeof key>;
        return p.graphifyPath
          ? importGraphify(this.codebase, p.graphifyPath)
          : this.codebase.refresh();
      }
      case "contextory_relationship_change": {
        const p = a as Input<typeof key>;
        this.ledger.get(p.from);
        if (p.to) this.ledger.get(p.to);
        if (!p.to && !p.source)
          throw new ContextoryError(
            "INVALID_ARGUMENT",
            "Supply a target record or source reference.",
          );
        if (p.source) await workspacePath(this.ledger.root, p.source.path);
        return this.ledger.transaction(p.operationId, actor, key, p, () => {
          const target =
            p.to ??
            `source:${p.source!.path}${p.source!.symbol ? `#${p.source!.symbol}` : ""}`;
          const id = this.ledger.edge(p.from, target, p.kind, p.rationale);
          this.ledger.audit("relationship.added", p.from, actor, {
            target,
            kind: p.kind,
          });
          return { id };
        });
      }
      case "contextory_impact_get": {
        const p = a as Input<typeof key>;
        return this.codeQueries.impact(p.id, p.direction, p.depth, p.limit);
      }
      case "contextory_flow_trace": {
        const input: FlowInput = a as Input<typeof key>;
        if (actor.human && raw && typeof raw === "object" && "overlays" in raw)
          input.overlays = z
            .record(z.string().max(2000), z.string().max(524288))
            .parse(raw.overlays);
        return this.trace(input);
      }
      case "contextory_flow_expand": {
        const p = a as Input<typeof key>;
        return this.expand(p, this.analysis, (input) => this.trace(input));
      }
      case "contextory_report_export": {
        const p = a as Input<typeof key>;
        const content = renderReport(this.ledger, p.format, p.requestId);
        const artifact = `report-${randomUUID()}.${p.format === "json" ? "json" : "md"}`;
        const artifactId = `ART-${randomUUID()}`;
        await mkdir(join(this.storage, "artifacts"), { recursive: true });
        await writeFile(
          join(this.storage, "artifacts", artifact),
          content,
          "utf8",
        );
        await writeFile(
          join(this.storage, "artifacts", `${artifactId}.json`),
          JSON.stringify({
            format: p.format,
            content,
            sequence: this.ledger.sequence(),
          }),
          "utf8",
        );
        return {
          artifact,
          artifactId,
          content: content.slice(0, 12000),
          truncated: content.length > 12000,
          sequence: this.ledger.sequence(),
        };
      }
    }
  }
  private async expand(
    p: Input<"contextory_flow_expand">,
    analysis: AnalysisManager,
    trace: (input: FlowInput) => Promise<FlowGraph>,
  ) {
    const stored = analysis.graphs.get(p.graphId);
    if (!stored || stored.graph.snapshotId !== p.snapshotId)
      throw new ContextoryError(
        "STALE_GRAPH",
        "Graph was evicted or its snapshot differs. Trace from the current source again.",
      );
    if (!p.nodeId)
      return {
        ...stored.graph,
        nodes: stored.graph.nodes.slice(p.offset, p.offset + p.limit),
        offset: p.offset,
        totalNodes: stored.graph.nodes.length,
      };
    const node = stored.graph.nodes.find((n) => n.id === p.nodeId);
    if (!node?.source)
      throw new ContextoryError(
        "INVALID_FRONTIER",
        "Choose a graph node with a source location.",
      );
    const current = await trace(stored.input);
    if (current.snapshotId !== p.snapshotId)
      throw new ContextoryError(
        "STALE_GRAPH",
        "Source changed. Refresh before expanding.",
      );
    return trace({
      ...stored.input,
      root: stored.graph.frontier.find((f) => f.nodeId === p.nodeId)
        ?.target ?? {
        path: node.source.path,
        position: {
          line: node.source.line ?? 0,
          character: node.source.character ?? 0,
        },
        start: "function",
      },
      limits: p.limits ?? stored.input.limits,
    });
  }
  async trace(input: FlowInput) {
    const generation = this.analysis.generation;
    const current = () => {
      if (generation !== this.analysis.generation)
        throw new ContextoryError(
          "CANCELLED",
          "Source analysis was cancelled.",
        );
    };
    await workspacePath(this.ledger.root, input.root.path);
    current();
    if (
      !/\.py$/i.test(input.root.path) &&
      (input.view === "calls" || input.direction === "incoming")
    ) {
      try {
        if (this.editorTrace) {
          const graph = await this.editorTrace(input);
          current();
          this.analysis.remember(graph, input);
          return graph;
        }
      } catch (error) {
        current();
        if (
          !/\.[cm]?[jt]sx?$/.test(input.root.path) ||
          input.direction === "incoming"
        )
          throw error;
      }
    }
    return this.analysis.trace(input);
  }
  private async integrateWorktrees(
    p: Input<"contextory_release_integrations_change">,
    actor: Actor,
  ) {
    const journalKey = "worktree.integration:" + p.operationId;
    const signature = digest({ actor: actor.id, input: p });
    let journal = JSON.parse(this.ledger.meta(journalKey) ?? "null") as null | {
      signature: string;
      completed: boolean;
      lastHead: string;
      entries: { id: string; head: string; milestones: string[] }[];
      steps: Record<string, unknown>;
      result?: unknown;
    };
    const save = () =>
      this.ledger.db
        .prepare(
          "INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        )
        .run(journalKey, JSON.stringify(journal));
    if (journal) {
      if (journal.signature !== signature)
        throw new ContextoryError(
          "OPERATION_CONFLICT",
          "Reuse the exact integration operation input and actor.",
        );
      if (journal.completed) return journal.result;
      if ((await this.worktrees.git.head()) !== journal.lastHead)
        throw new ContextoryError(
          "MOVED_REF",
          "The primary checkout moved after interrupted integration. Review a fresh plan.",
        );
    } else {
      const preview = await this.worktrees.integrations();
      if (
        preview.fingerprint !== p.fingerprint ||
        preview.head !== p.expectedHead
      )
        throw new ContextoryError(
          "STALE_PLAN",
          "Worktree or primary source state changed after integration review.",
        );
      if (new Set(p.worktreeIds).size !== p.worktreeIds.length)
        throw new ContextoryError(
          "INVALID_SELECTION",
          "Choose distinct worktrees.",
        );
      const entries = p.worktreeIds.map((id) => {
        const wt = preview.worktrees.find((w) => w.id === id);
        if (!wt?.eligible)
          throw new ContextoryError(
            "WORKTREE_BLOCKED",
            wt?.integrationBlockers.join(" ") ?? "Unknown checkout.",
          );
        return {
          id: wt.id,
          head: wt.head,
          milestones: [
            ...new Set(
              wt.records
                .filter((r) => r.kind === "spec")
                .map((r) => this.ledger.get(r.id).parentId!)
                .filter(Boolean),
            ),
          ],
        };
      });
      journal = {
        signature,
        completed: false,
        lastHead: preview.head,
        entries,
        steps: {},
      };
      save();
    }
    const mergeTarget = async (id: string) => {
      const step = journal!.steps[id] as
        | {
            head: string;
            readyInput: Input<"contextory_git_change">;
            readyRevision?: number;
            merged?: boolean;
          }
        | undefined;
      if (step?.merged) return;
      let current = step;
      if (!current) {
        const target = this.ledger.get(id);
        const git = target.data.git as
          | {
              branch?: string;
              mergeSha?: string;
              readiness?: { ready: boolean; headSha: string };
            }
          | undefined;
        if (!git?.branch)
          throw new ContextoryError(
            "GIT_BRANCH_MISSING",
            "Synchronize the tracked source branch before integration.",
          );
        const head = await this.worktrees.git.run([
          "rev-parse",
          "--verify",
          "refs/heads/" + git.branch,
        ]);
        current = {
          head,
          readyInput: {
            action: "ready",
            targetId: id,
            expectedRevision: target.revision,
            headSha: head,
            ready: true,
            summary:
              "All tracked children and required source checks are complete; no further work is needed for this release integration.",
            operationId: p.operationId + ":ready:" + id,
          },
        };
        if (actor.human) {
          if (!git.readiness?.ready || git.readiness.headSha !== head)
            throw new ContextoryError(
              "AGENT_READINESS_REQUIRED",
              "Ask the implementing agent to record readiness for the exact finished branch before merging it.",
            );
          current.readyRevision = target.revision;
        }
        journal!.steps[id] = current;
        save();
      }
      if (!current.readyRevision) {
        const ready = await this.requestGit.readiness(
          current.readyInput,
          actor,
        );
        current.readyRevision = ready.revision;
        save();
      }
      await this.requestGit.merge(
        {
          action: "merge",
          targetId: id,
          expectedRevision: current.readyRevision,
          headSha: current.head,
          operationId: p.operationId + ":merge:" + id,
        },
        actor,
      );
      current.merged = true;
      journal!.lastHead = await this.worktrees.git.head();
      save();
    };
    for (const entry of journal.entries) {
      const wt = await this.worktrees.resolve(entry.id);
      if (wt.head !== entry.head)
        throw new ContextoryError(
          "MOVED_REF",
          "A source checkout moved during release integration.",
        );
      await this.worktrees.change(
        {
          action: "retain",
          worktreeId: entry.id,
          operationId: p.operationId + ":retain:" + entry.id,
        },
        actor,
      );
      const requests = new Set<string>();
      for (const id of entry.milestones) {
        const ms = this.ledger.get(id);
        const branch = (ms.data.git as { branch?: string })?.branch;
        if (
          !branch ||
          !(await this.worktrees.git
            .run([
              "merge-base",
              "--is-ancestor",
              entry.head,
              "refs/heads/" + branch,
            ])
            .then(
              () => true,
              () => false,
            ))
        )
          throw new ContextoryError(
            "SOURCE_NOT_ON_TRACKED_BRANCH",
            "Preserve and reconcile the finished commits into their owning milestone branch through the normal specification workflow first.",
          );
        await mergeTarget(id);
        if (ms.parentId) requests.add(ms.parentId);
      }
      for (const id of requests) await mergeTarget(id);
    }
    journal.completed = true;
    journal.lastHead = await this.worktrees.git.head();
    journal.result = {
      head: journal.lastHead,
      integrated: journal.entries.map((e) => ({
        worktreeId: e.id,
        head: e.head,
      })),
      authorization: p.authorization,
    };
    save();
    this.ledger.audit(
      "worktree.release_integrated",
      this.ledger.projectId,
      actor,
      { operationId: p.operationId, ...(journal.result as object) },
    );
    return journal.result;
  }
  async resolveSource(path: string, codebaseId?: string, worktreeId?: string) {
    if (worktreeId) {
      if (codebaseId && codebaseId !== "current")
        throw new ContextoryError(
          "INVALID_ARGUMENT",
          "Choose a worktree or a reference.",
        );
      return workspacePath(
        (await this.worktrees.resolve(worktreeId)).root,
        path,
      );
    }
    if (!codebaseId || codebaseId === "current")
      return workspacePath(this.ledger.root, path);
    return this.references.use(
      codebaseId,
      this.codebase.pythonExecutable,
      async (_runtime, info) => workspacePath(info.root, path),
    );
  }
  async cancelReferenceAnalysis(codebaseId: string) {
    return this.references.use(
      codebaseId,
      this.codebase.pythonExecutable,
      async (runtime) => {
        await runtime.analysis.close();
        return { cancelled: true };
      },
    );
  }
  async hook(provider: Provider, raw: unknown) {
    const event = hookObservation.parse(raw);
    if (!isAbsolute(event.cwd))
      throw new ContextoryError(
        "WRONG_WORKSPACE",
        "Hook cwd must identify this workspace.",
      );
    const cwd = relative(this.ledger.root, await realpath(event.cwd));
    if (cwd.startsWith("..") || isAbsolute(cwd))
      throw new ContextoryError(
        "WRONG_WORKSPACE",
        "Hook cwd belongs to a different workspace.",
      );
    const command = (raw as { intakeCommand?: unknown }).intakeCommand;
    const intakeAccepted =
      event.event === "UserPromptSubmit" &&
      (provider === "codex" || provider === "claude") &&
      event.nativeSession !== "unknown" &&
      queueDirective(command)?.kind === "add-queue"
        ? this.submitIntake(
            {
              operationId: `native-intake:${provider}:${event.id}`,
              prompt: queueDirective(command)!.body,
            },
            { id: `hook:${provider}`, human: true, provider },
          ).id
        : undefined;
    this.captureNativeProposal(provider, event);
    if (
      provider === "claude" &&
      event.tool === "AskUserQuestion" &&
      event.toolUseId &&
      (event.event === "PostToolUseFailure" ||
        (event.event === "PostToolUse" && !event.nativeAnswer))
    ) {
      this.ledger.audit(
        event.event === "PostToolUseFailure"
          ? "approval.native_question_failed"
          : "approval.native_answer_missing",
        this.ledger.projectId,
        { id: "hook:claude", provider, human: false },
        {
          provider,
          nativeSession: event.nativeSession,
          agentScope: event.agentId ?? "main",
          toolUseId: event.toolUseId,
          reason:
            event.event === "PostToolUseFailure"
              ? "question-cancelled-or-failed"
              : "host-returned-no-structured-answer",
        },
      );
      this.ledger.onChange();
    }
    const nativeApprovalInstruction = await this.captureNativeAnswer(
      provider,
      event,
    );
    const scope = this.nativeScope(provider, event);
    const pending = this.approvalPending();
    const gate = approvalGate(pending, event.event, event.tool, scope);
    const approvalPrompt = this.makeNativeApprovalPrompt(event, scope, pending);
    const nativePermit = this.makeNativePermit(event, scope, gate);
    const response = () => {
      const messages = reviewMessages(
        this.ledger,
        provider,
        event.nativeSession,
        scope?.agentScope,
      );
      const queueHandoff =
        event.event === "Stop" &&
        !pending.length &&
        !messages.length &&
        !event.reviewAck?.length &&
        (!event.agentId || event.agentId === "main")
          ? this.intake.nativeHandoff(provider, event.nativeSession)
          : undefined;
      return {
        ...(["SessionStart", "UserPromptSubmit", "PostCompact"].includes(
          event.event,
        )
          ? this.brief()
          : { observed: true }),
        uiLanguage: this.uiLanguage,
        reviewMessages: messages,
        intakeAccepted,
        ...queueHandoff,
        approvalGate: gate,
        approvalPrompt,
        nativePermit,
        nativeApprovalInstruction,
      };
    };
    acknowledgeReviews(
      this.ledger,
      provider,
      event.nativeSession,
      event.reviewAck,
      scope?.agentScope,
    );
    if (intakeAccepted || event.tool?.includes("contextory_"))
      return response();
    const now = new Date().toISOString();
    this.ledger.db.exec("BEGIN IMMEDIATE");
    let changed = false;
    try {
      const result = this.ledger.db
        .prepare("INSERT OR IGNORE INTO hooks VALUES (?,?,?,?,?)")
        .run(
          `${provider}:${event.id}`,
          provider,
          event.nativeSession,
          event.event,
          now,
        );
      changed = Boolean(result.changes);
      if (changed) {
        recordUsage(this.ledger, provider, event, now);
        this.seen(`hook:${provider}`, now);
        this.seen(`event:${provider}`, event.event);
        // Per-request telemetry stays in its own indexed records, so it does not
        // displace meaningful project activity in the Overview or history.
        if (event.event !== "PostModelRequest")
          this.ledger.audit(
            `native.${event.event}`,
            provider,
            { id: provider, provider, human: false },
            {
              session: event.nativeSession,
              tool: event.tool,
              model: event.model,
            },
          );
      }
      this.ledger.db.exec("COMMIT");
    } catch (error) {
      this.ledger.db.exec("ROLLBACK");
      throw error;
    }
    if (changed) this.ledger.onChange();
    return response();
  }
  seen(key: string, value = new Date().toISOString()) {
    this.observations.add(key);
    this.ledger.db
      .prepare(
        "INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(key, value);
  }
  async indexSources() {
    const codebase = await this.codebase.refresh();
    const files = (await workspaceFiles(this.ledger.root, 100000)).filter(
      (path) =>
        /\.(?:[cm]?[jt]sx?|py|rs|go|java|cs|md|json|ya?ml)$/.test(path) &&
        !/(^|[\\/])(?:\.env|secrets?|credentials)([.\\/]|$)/i.test(path),
    );
    const keep = new Set<string>();
    let chunks = 0;
    for (const path of files) {
      if (chunks >= 10000) break;
      const resolved = await workspacePath(this.ledger.root, path).catch(
        () => undefined,
      );
      if (!resolved) continue;
      const text = await readFile(resolved, "utf8");
      if (text.length > 512 * 1024 || text.includes("\0")) continue;
      const lines = text.split("\n");
      const fileHash = digest(text);
      for (let line = 0; line < lines.length && chunks < 10000; line += 30) {
        const id = `source:${path}:${line}`;
        const body = lines
          .slice(line, line + 30)
          .join("\n")
          .slice(0, Math.min(8000, (10000 - chunks) * 900));
        for (const key of this.ledger.index(id, path, {
          text: body,
          hash: digest(body),
          fileHash,
          source: { path, line },
        })) {
          keep.add(key);
          chunks++;
        }
      }
    }
    for (const row of this.ledger.db
      .prepare("SELECT id FROM search WHERE id LIKE 'source:%'")
      .all())
      if (!keep.has(String(row.id)))
        this.ledger.db
          .prepare("DELETE FROM search WHERE id=?")
          .run(String(row.id));
    return { files: files.length, chunks, partial: chunks >= 10000, codebase };
  }
  private async documentationContext(
    query: string,
    path: string | undefined,
    recordId: string | undefined,
    budgetBytes: number,
  ) {
    try {
      const p = tools.contextory_docs_get.schema.parse({
        section: "sections",
        query,
        path,
        limit: 2,
      });
      let result = await this.documentation.reader.get(p);
      // A new specification has no documentation associations yet. Source/topic
      // relevance must still recover the explanations it needs before editing.
      if (!result.sections.length && recordId)
        result = await this.documentation.reader.get(
          tools.contextory_docs_get.schema.parse({
            section: "sections",
            recordId,
            limit: 2,
          }),
        );
      if (!result.sections.length) return undefined;
      const output = {
        state: result.state,
        tool: "contextory_docs_get",
        corpusFingerprint: result.corpusFingerprint,
        note: "Authored explanations; inspect source freshness and record approval separately. Page docs_get for full content.",
        sections: result.sections.map((s) => ({
          ...s,
          text: s.text.slice(0, 800),
          truncated: s.truncated || s.text.length > 800,
        })),
      };
      while (
        Buffer.byteLength(JSON.stringify(output), "utf8") > budgetBytes &&
        output.sections.length
      ) {
        const last = output.sections.at(-1)!;
        if (last.text.length > 100) {
          last.text = last.text.slice(0, Math.floor(last.text.length / 2));
          last.truncated = true;
        } else output.sections.pop();
      }
      return output.sections.length ? output : undefined;
    } catch (error) {
      return undefined;
    }
  }
  async close() {
    await this.checkoutSources.close();
    await this.documentation.close();
    await this.releases.close();
    await this.references.close();
    await this.codebase.close();
    await this.checks.close();
    await this.analysis.close();
    await this.knowledge.embeddings.close();
    this.ledger.close();
  }
}
