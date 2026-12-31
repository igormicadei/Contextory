import { readFile } from "node:fs/promises";
import { ContextoryError, type Descriptor } from "../contracts/model";
export async function readDescriptor(path: string): Promise<Descriptor> {
  const d = JSON.parse(await readFile(path, "utf8")) as Descriptor;
  const url = new URL(d.url);
  if (
    d.schema !== 1 ||
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    url.pathname !== "/rpc" ||
    url.username ||
    url.password ||
    !/^[a-f0-9]{64}$/.test(d.token)
  )
    throw new ContextoryError(
      "INVALID_DESCRIPTOR",
      "Contextory service descriptor is invalid.",
    );
  return d;
}
export async function rpc<T = unknown>(
  descriptorPath: string,
  method: string,
  params: unknown = {},
  timeoutMs = method === "tools/call" ? 120000 : 30000,
): Promise<T> {
  let d: Descriptor;
  try {
    d = await readDescriptor(descriptorPath);
  } catch {
    throw new ContextoryError(
      "SERVICE_UNAVAILABLE",
      "Open Contextory in the connected workspace and retry.",
    );
  }
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(d.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${d.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ method, params }),
      signal,
      redirect: "error",
    });
    if (!response.ok)
      throw new ContextoryError(
        "SERVICE_UNAVAILABLE",
        `Contextory service returned HTTP ${response.status}.`,
      );
    // Receiving headers does not finish an RPC. Body reads share its timeout
    // and connection diagnostics; a dispatched operation is never replayed.
    const packet = (await response.json()) as {
      result: T;
      error?: { code: string; message: string };
    };
    if (packet.error)
      throw new ContextoryError(packet.error.code, packet.error.message);
    return packet.result;
  } catch (error) {
    if (error instanceof ContextoryError) throw error;
    const timedOut =
      signal.aborted ||
      (error instanceof Error && error.name === "TimeoutError");
    throw new ContextoryError(
      timedOut ? "REQUEST_TIMEOUT" : "SERVICE_UNAVAILABLE",
      timedOut
        ? "The Contextory operation exceeded its request timeout. The service may still be working; check connection status before retrying. The operation was not replayed."
        : "Contextory service connection was interrupted. The editor reconnects automatically; retry the requested operation after it recovers.",
    );
  }
}
