import { nativeClientIds } from "../clients";

export type AgentProvider = (typeof nativeClientIds)[number];
export const isAgentProvider = (value: unknown): value is AgentProvider =>
  nativeClientIds.some((id) => id === value);

export interface AgentMessage {
  id: string;
  role: "user" | "agent";
  text: string;
}

export interface AgentPermission {
  id: string;
  title: string;
  detail: string;
}

export interface AgentRun {
  id: string;
  provider: AgentProvider;
  status: "starting" | "running" | "stopping" | "ready" | "stopped" | "failed";
  messages: AgentMessage[];
  permissions: AgentPermission[];
  error?: string;
}

export const maxAgentPrompt = 32_000;

export interface AgentProject {
  id: string;
  root: string;
}

export interface McpServer {
  name: string;
  command: string;
  args: string[];
}

export interface AgentEvents {
  text(value: string): void;
  permission(
    title: string,
    detail: unknown,
    signal?: AbortSignal,
  ): Promise<boolean>;
  disconnected(error: Error): void;
}

export interface AgentConnection {
  open(): Promise<void>;
  prompt(text: string): Promise<void>;
  cancel(): Promise<void>;
  close(): Promise<void>;
}
