import * as vscode from "vscode";
import {
  draftDeadlineMs,
  requestDraft,
  type RequestDraft,
} from "../contracts/intake";
import { tx, type UiLanguage } from "../i18n";
import { codexConnection } from "../providers/interaction/codex";
import type { Launch } from "../providers/interaction/protocol";

export async function draftRequest(
  original: string,
  locale: UiLanguage,
  launch: () => Promise<Launch>,
): Promise<RequestDraft> {
  const prompt = [
    "Document the enclosed user request for another implementation agent. Keep its exact scope. Preserve uncertainty and avoid inventing requirements.",
    `Write in ${locale}. Return one JSON object with title (up to 180 characters), description (up to 2500), and criteria (one to eight checkable strings up to 250 characters each).`,
    JSON.stringify({ userRequest: original }),
  ].join("\n");
  const cancellation = new vscode.CancellationTokenSource();
  let connection: ReturnType<typeof codexConnection> | undefined;
  let response = "";
  const append = (part: string) => {
    response = (response + part).slice(0, 16_001);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const work = async () => {
      const [model] = await Promise.resolve(
        vscode.lm?.selectChatModels?.() ?? [],
      ).catch(() => []);
      if (cancellation.token.isCancellationRequested) return;
      if (model) {
        const result = await model.sendRequest(
          [vscode.LanguageModelChatMessage.User(prompt)],
          {},
          cancellation.token,
        );
        for await (const part of result.text) {
          append(part);
          if (response.length > 16_000) break;
        }
      } else {
        const executable = await launch();
        if (cancellation.token.isCancellationRequested) return;
        connection = codexConnection(
          executable,
          {
            text: append,
            permission: async () => false,
            disconnected: () => {},
          },
          undefined,
          true,
        );
        await connection.open();
        if (!cancellation.token.isCancellationRequested)
          await connection.prompt(prompt);
      }
    };
    await Promise.race([
      work(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          cancellation.cancel();
          reject(new Error(tx("Request drafting timed out.")));
        }, draftDeadlineMs - 5000);
      }),
    ]);
    if (response.length > 16_000)
      throw new Error(tx("The request draft was too large."));
    let data: unknown;
    try {
      data = JSON.parse(
        response
          .trim()
          .replace(/^\x60{3}(?:json)?\s*/i, "")
          .replace(/\s*\x60{3}$/, ""),
      );
    } catch {
      throw new Error(tx("The model returned an invalid request draft."));
    }
    const parsed = requestDraft.safeParse(data);
    if (!parsed.success)
      throw new Error(tx("The model returned an invalid request draft."));
    return parsed.data;
  } finally {
    clearTimeout(timer);
    cancellation.cancel();
    cancellation.dispose();
    await connection?.close().catch(() => {});
  }
}
