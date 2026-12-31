import { join } from "node:path";
import { Ledger } from "../storage/ledger";
import { CodebaseIndex } from "../codebase/index";
import { CodeQueries } from "../codebase/queries";
import { AnalysisManager } from "../analysis/manager";
import { Knowledge } from "../knowledge/search";
import { Worktrees } from "./manager";

/** Saved source projections are separate per checkout; workflow history stays project-owned. */
export class CheckoutSources {
  private runtimes = new Map<
    string,
    {
      ledger: Ledger;
      index: CodebaseIndex;
      queries: CodeQueries;
      analysis: AnalysisManager;
    }
  >();
  private pending = new Set<Promise<unknown>>();
  constructor(
    private worktrees: Worktrees,
    private storage: string,
    private worker: string,
    private knowledge: Knowledge,
  ) {}
  async use<T>(
    id: string,
    python: string,
    action: (
      runtime: {
        index: CodebaseIndex;
        queries: CodeQueries;
        analysis: AnalysisManager;
      },
      scope: { id: string; root: string; repositoryId: string },
    ) => Promise<T>,
  ) {
    const work = (async () => {
      const checkout = await this.worktrees.resolve(id);
      let runtime = this.runtimes.get(id);
      if (!runtime) {
        const ledger = new Ledger(
          join(this.storage, "worktrees", id, "source.sqlite3"),
          checkout.root,
        );
        const index = new CodebaseIndex(ledger, this.worker);
        runtime = {
          ledger,
          index,
          queries: new CodeQueries(index, this.knowledge),
          analysis: new AnalysisManager(checkout.root, this.worker),
        };
        this.runtimes.set(id, runtime);
      }
      runtime.index.pythonExecutable = python;
      runtime.analysis.python.executable = python;
      return action(runtime, {
        id: checkout.id,
        root: checkout.root,
        repositoryId: checkout.repositoryId,
      });
    })();
    this.pending.add(work);
    try {
      return await work;
    } finally {
      this.pending.delete(work);
    }
  }
  async close() {
    await Promise.allSettled([...this.pending]);
    for (const runtime of this.runtimes.values()) {
      await runtime.index.close();
      await runtime.analysis.close();
      runtime.ledger.close();
    }
    this.runtimes.clear();
  }
}
