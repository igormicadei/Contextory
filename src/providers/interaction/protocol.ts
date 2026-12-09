import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";

export interface Launch {
  executable: string;
  args?: string[];
  cwd: string;
  env?: NodeJS.ProcessEnv;
}

export type Packet = Record<string, unknown>;
export const record = (value: unknown): Packet =>
  value && typeof value === "object" ? (value as Packet) : {};
export const string = (value: unknown) =>
  typeof value === "string" ? value : "";

export class JsonLines {
  private readonly child;
  private readonly output;
  private readonly listeners = new Set<(message: Packet) => void>();
  private readonly disconnectListeners = new Set<(error: Error) => void>();
  private readonly exited: Promise<void>;
  private failure?: Error;

  constructor({ executable, args = [], cwd, env }: Launch, name: string) {
    const child = (this.child = spawn(executable, args, {
      cwd,
      env,
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    }));
    this.exited = new Promise((resolve) =>
      child.once("close", () => resolve()),
    );
    this.output = createInterface({ input: child.stdout });
    this.output.on("line", (line) => {
      let message: Packet;
      try {
        message = record(JSON.parse(line));
      } catch {
        return;
      }
      for (const listener of this.listeners) listener(message);
    });
    child.once("error", () =>
      this.disconnect(new Error(`${name} could not start.`)),
    );
    child.once("close", (code) =>
      this.disconnect(
        new Error(`${name} disconnected${code ? ` (exit ${code})` : ""}.`),
      ),
    );
    child.stdin.on("error", () =>
      this.disconnect(new Error(`${name} disconnected.`)),
    );
  }

  private disconnect(error: Error) {
    if (this.failure) return;
    this.failure = error;
    for (const listener of this.disconnectListeners) listener(error);
    this.disconnectListeners.clear();
    this.listeners.clear();
  }

  onMessage(listener: (message: Packet) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onDisconnect(listener: (error: Error) => void) {
    if (this.failure) listener(this.failure);
    else this.disconnectListeners.add(listener);
    return () => this.disconnectListeners.delete(listener);
  }

  send(message: Packet) {
    if (this.failure) throw this.failure;
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  async close() {
    this.disconnect(new Error("Agent connection closed."));
    this.child.stdin.end();
    this.output.close();
    await Promise.race([this.exited, delay(1_000, undefined, { ref: false })]);
    if (this.child.exitCode === null && this.child.signalCode === null)
      this.child.kill();
  }
}

export function exchange<T>(
  wire: JsonLines,
  message: Packet,
  match: (reply: Packet) => boolean,
  decode: (reply: Packet) => T,
  name: string,
  timeout = 15_000,
) {
  return new Promise<T>((resolve, reject) => {
    let disconnected: (() => void) | undefined;
    function clear() {
      clearTimeout(timer);
      stop();
      disconnected?.();
    }
    const stop = wire.onMessage((reply) => {
      if (!match(reply)) return;
      try {
        resolve(decode(reply));
      } catch (error) {
        reject(error);
      } finally {
        clear();
      }
    });
    const timer = setTimeout(() => {
      clear();
      reject(new Error(`${name} did not respond in time.`));
    }, timeout);
    disconnected = wire.onDisconnect((error) => {
      clear();
      reject(error);
    });
    try {
      wire.send(message);
    } catch (error) {
      clear();
      reject(error);
    }
  });
}

export class Rpc {
  private sequence = 0;
  constructor(
    readonly wire: JsonLines,
    private versioned = false,
  ) {}

  private send(packet: Packet) {
    return this.versioned ? { jsonrpc: "2.0", ...packet } : packet;
  }

  call = <T>(method: string, params: object, timeout?: number) => {
    const id = ++this.sequence;
    return exchange(
      this.wire,
      this.send({ id, method, params }),
      (reply) => reply.id === id && !("method" in reply),
      (reply) => {
        if (reply.error) {
          const reason = string(record(reply.error).message).slice(0, 1_200);
          throw new Error(reason || `Agent rejected ${method}.`);
        }
        return reply.result as T;
      },
      method,
      timeout,
    );
  };

  notify(method: string, params?: object) {
    this.wire.send(this.send({ method, params }));
  }

  reply(id: unknown, result: unknown) {
    this.wire.send(this.send({ id, result }));
  }

  unsupported(id: unknown) {
    this.wire.send(
      this.send({
        id,
        error: { code: -32601, message: "Method unavailable in Contextory." },
      }),
    );
  }
}
