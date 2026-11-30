import { createHash, randomUUID } from "node:crypto";
import type { Provider } from "../contracts/model";
import type { HookObservation, TokenUsage } from "../contracts/usage";

const text = (value: unknown, max = 200) =>
  typeof value === "string" && value.trim()
    ? value.trim().slice(0, max)
    : undefined;
const count = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
const object = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const record = object(value);
  if (!record) return JSON.stringify(value);
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
    .join(",")}}`;
};
export const hashNativeToolInput = (value: unknown) =>
  createHash("sha256").update(canonical(value)).digest("hex");

function canonicalTool(value: unknown) {
  const tool = text(value, 300);
  if (!tool) return undefined;
  const name = tool.replace(/^mcp__[^\s]+__/, "");
  return name.startsWith("contextory_") ? name : tool;
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

function toolResult(
  value: unknown,
  depth = 0,
): Record<string, unknown> | undefined {
  if (depth > 4) return undefined;
  const parsed = parseJson(value);
  const record = object(parsed);
  if (!record) return undefined;
  if (record.kind === "knowledge_change" && typeof record.id === "string")
    return record;
  for (const key of ["result", "structuredContent", "proposal", "entity"]) {
    const found = toolResult(record[key], depth + 1);
    if (found) return found;
  }
  if (Array.isArray(record.content))
    for (const block of record.content) {
      const found = toolResult(object(block)?.text, depth + 1);
      if (found) return found;
    }
  return undefined;
}

interface StructuredAnswer {
  question: string;
  answer: string;
}

function structuredAnswer(
  value: unknown,
  depth = 0,
): StructuredAnswer | undefined {
  if (depth > 4) return undefined;
  const parsed = parseJson(value);
  const record = object(parsed);
  if (!record) return undefined;
  const answers = object(record.answers);
  if (answers) {
    const entries = Object.entries(answers).filter(
      ([question, answer]) =>
        typeof question === "string" &&
        typeof answer === "string" &&
        question.length > 0 &&
        answer.trim().length > 0,
    );
    if (entries.length === 1)
      return {
        question: entries[0][0].slice(0, 2000),
        answer: (entries[0][1] as string).trim().slice(0, 4000),
      };
  }
  for (const key of ["result", "structuredContent", "tool_response"])
    if (record[key] !== undefined) {
      const found: StructuredAnswer | undefined = structuredAnswer(
        record[key],
        depth + 1,
      );
      if (found) return found;
    }
  if (Array.isArray(record.content))
    for (const block of record.content) {
      const found: StructuredAnswer | undefined = structuredAnswer(
        object(block)?.text,
        depth + 1,
      );
      if (found) return found;
    }
  return undefined;
}

// Hook inputs/results are transient. Persist only the call ID, a one-way input
// hash and the exact proposal/structured answer fields needed for audit.
export function normalizeHook(
  raw: Record<string, unknown>,
  provider: Provider,
): HookObservation {
  const event = text(raw.hook_event_name, 100) ?? "unknown";
  const nativeSession = text(raw.session_id) ?? "unknown";
  const tool = canonicalTool(raw.tool_name);
  const modelRequest = provider === "codex" && event === "PostModelRequest";
  let usage: TokenUsage | undefined;
  if (modelRequest && raw.token_usage && typeof raw.token_usage === "object") {
    const tokens = raw.token_usage as Record<string, unknown>;
    const parsed: TokenUsage = {
      inputTokens: count(tokens.input_tokens),
      outputTokens: count(tokens.output_tokens),
      cachedInputTokens: count(tokens.cached_input_tokens),
      reasoningTokens: count(tokens.reasoning_output_tokens),
      totalTokens: count(tokens.total_tokens),
    };
    if (Object.values(parsed).some((value) => value !== undefined))
      usage = parsed;
  }
  const nativeEvent =
    provider === "claude" &&
    ["PreToolUse", "PostToolUse", "PostToolUseFailure", "Stop"].includes(event);
  const agentIdentityVerified =
    nativeEvent &&
    (raw.agent_id === undefined ||
      (typeof raw.agent_id === "string" && raw.agent_id.length > 0));
  const input = object(raw.tool_input);
  const result =
    provider === "claude" &&
    event === "PostToolUse" &&
    tool === "contextory_catalog_change"
      ? toolResult(raw.tool_response)
      : undefined;
  const proposalData = object(result?.data);
  const nativeProposal =
    result && ["pending", "auto_approved"].includes(String(result.state))
      ? {
          id: String(result.id),
          revision: Number(result.revision),
          specId: text(result.parentId, 160),
          targetId: text(proposalData?.targetId, 160),
          targetRevision:
            Number.isSafeInteger(proposalData?.targetRevision) &&
            Number(proposalData?.targetRevision) > 0
              ? Number(proposalData?.targetRevision)
              : undefined,
          state: String(result.state),
        }
      : undefined;
  const nativeAnswer =
    provider === "claude" &&
    event === "PostToolUse" &&
    tool === "AskUserQuestion"
      ? structuredAnswer(raw.tool_response)
      : undefined;
  const observation: HookObservation = {
    id: "",
    event,
    nativeSession,
    cwd: text(raw.cwd, 4000) ?? "",
    tool,
    model: text(event === "PostModelSwitch" ? raw.to_model : raw.model),
    turnId: text(raw.turn_id),
    agentId: text(raw.agent_id),
    agentIdentityVerified: agentIdentityVerified || undefined,
    toolUseId: text(raw.tool_use_id),
    toolInputHash:
      provider === "claude" &&
      event === "PreToolUse" &&
      tool?.startsWith("contextory_") &&
      input
        ? hashNativeToolInput(input)
        : undefined,
    nativeProposal,
    nativeAnswer,
    status:
      modelRequest &&
      ["completed", "failed", "cancelled"].includes(String(raw.status))
        ? (raw.status as HookObservation["status"])
        : undefined,
    usage,
  };
  // Identical usage can belong to separate attempts. Hashing the full payload
  // would silently undercount them when a client supplies no request ID.
  observation.id = modelRequest
    ? text(raw.request_id)
      ? createHash("sha256")
          .update(
            JSON.stringify([
              provider,
              nativeSession,
              raw.turn_id,
              raw.request_id,
            ]),
          )
          .digest("hex")
      : randomUUID()
    : randomUUID();
  return observation;
}
