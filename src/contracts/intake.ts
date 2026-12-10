import { z } from "zod";

export const maxRequestPrompt = 6000;
export const draftDeadlineMs = 180_000;
const key = z.string().min(8).max(160);
export const requestDraft = z.strictObject({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(2500),
  criteria: z.array(z.string().trim().min(1).max(250)).min(1).max(8),
});
export const startIntake = z.object({
  operationId: key,
  projectIds: z.array(key).min(2).max(12).optional(),
  workspaceId: key.optional(),
  prompt: z.string().trim().min(1).max(maxRequestPrompt),
});
export function queueDirective(prompt: unknown) {
  if (typeof prompt !== "string") return;
  const command = /^\s*([$\/])(add-queue|priority)(?=\s|$)/.exec(prompt);
  if (command)
    return { kind: command[2], body: prompt.slice(command[0].length).trim() };
}
export const intakeAction = z.object({ id: key, operationId: key });
export const finishIntake = intakeAction.extend({
  attempt: key,
  result: z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), draft: requestDraft }),
    z.object({
      ok: z.literal(false),
      error: z.string().trim().min(1).max(400),
    }),
  ]),
});
export type RequestDraft = z.infer<typeof requestDraft>;
export type IntakeNotice = { id: string; title: string };
export const queuePickup = (id: string) =>
  `Use contextory_request_queue_take with id=${JSON.stringify(id)} to load the next queued request. Follow the normal Contextory workflow. If it is unavailable, stop without creating a replacement.`;
