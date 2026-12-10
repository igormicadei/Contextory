import { queuePickup, type IntakeNotice } from "../contracts/intake";

export interface VisibleQueueStarter {
  canStart(root: string): boolean | Promise<boolean>;
  // Resolve only after a new chat for this root is visible in the native host.
  open(
    root: string,
  ): Promise<{ submit(prompt: string): Promise<void> } | undefined>;
}

export class VisibleQueue {
  private readonly starters = new Set<VisibleQueueStarter>();

  register(starter: VisibleQueueStarter) {
    this.starters.add(starter);
    return {
      dispose: () => {
        this.starters.delete(starter);
      },
    };
  }

  async start(
    root: string,
    offer: (id?: string) => Promise<IntakeNotice | null>,
  ) {
    for (const starter of this.starters) {
      if (!(await starter.canStart(root))) continue;
      const next = await offer();
      if (!next) return;
      const chat = await starter.open(root);
      if (!chat) continue;
      if (this.starters.has(starter) && (await offer(next.id)))
        await chat.submit(queuePickup(next.id));
      return;
    }
  }
}
