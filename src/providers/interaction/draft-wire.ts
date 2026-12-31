import { JsonLines, type Packet, type Launch } from "./protocol";
export type { Packet };
export type AgentLaunch = Launch;
export const record = (value: unknown): Packet =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Packet)
    : {};
export const string = (value: unknown): string =>
  typeof value === "string" ? value : "";
export const errorText = (value: unknown): string =>
  string(value)
    .replace(/(https?:\/\/)[^/@\s]+@/gi, "$1[redacted]@")
    .replace(
      /\b(?:sk-[\w-]+|Bearer\s+[\w.+/-]+|(?:api[_ -]?key|token|password)\s*[=:]\s*[\w.+/-]+)/gi,
      "[redacted]",
    )
    .slice(0, 600);

/** Draft correlation uses the same transport and process owner as interactive native agents. */
export class DraftWire {
  private readonly wire: JsonLines;
  private sequence = 0;
  constructor(
    launch: AgentLaunch,
    args: string[],
    private label: string,
  ) {
    this.wire = new JsonLines(
      { ...launch, args: [...(launch.args ?? []), ...args] },
      label,
    );
  }
  listen(listener: (packet: Packet) => void) {
    return this.wire.onMessage(listener);
  }
  send(packet: Packet) {
    this.wire.send(packet);
  }
  notify(packet: Packet) {
    try {
      this.send(packet);
    } catch {
      /* A completed process need not receive a final reply. */
    }
  }
  waitFor(
    match: (packet: Packet) => boolean,
    signal: AbortSignal,
    send?: Packet,
  ): Promise<Packet> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(signal.reason);
        return;
      }
      let done = false;
      let disconnect = () => {};
      let stop = () => {};
      const clear = () => {
        stop();
        disconnect();
        signal.removeEventListener("abort", abort);
      };
      const fail = (error: Error) => {
        if (done) return;
        done = true;
        clear();
        reject(error);
      };
      const abort = () =>
        fail(new Error("The agent draft was canceled or timed out."));
      stop = this.wire.onMessage((packet) => {
        if (done || !match(packet)) return;
        done = true;
        clear();
        resolve(packet);
      });
      disconnect = this.wire.onDisconnect(fail);
      signal.addEventListener("abort", abort, { once: true });
      if (send && !done)
        try {
          this.send(send);
        } catch (e) {
          fail(e as Error);
        }
    });
  }
  async call(method: string, params: object, signal: AbortSignal) {
    const id = ++this.sequence;
    const reply = await this.waitFor(
      (packet) => packet.id === id && !packet.method,
      signal,
      { jsonrpc: "2.0", id, method, params },
    );
    if (reply.error)
      throw new Error(
        this.label + ": " + errorText(record(reply.error).message),
      );
    return record(reply.result);
  }
  close() {
    return this.wire.close();
  }
}
