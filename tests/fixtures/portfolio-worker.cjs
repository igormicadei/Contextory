const { appendFile } = require("node:fs/promises");
(async () => {
  const { ProjectWorkers } = await import(
    "../../src/projects/lattix/coordination.ts"
  );
  const [directory, root, output] = process.argv.slice(2);
  if (output === "observe") {
    const { Catalog } = await import("../../src/projects/lattix/catalog.ts");
    const catalog = new Catalog(directory);
    const stop = catalog.watch(() => {
      void catalog.read().then((data) => {
        if (process.connected)
          process.send({ type: "catalog", folder: data.discovery.folder });
      });
    }, 25);
    process.once("message", () => {
      stop();
      process.disconnect();
    });
    process.send({ type: "watching" });
    return;
  }
  const result = await new ProjectWorkers(directory, 2000).run(
    root,
    async (worker) => {
      process.send({ type: "entered", pid: process.pid });
      const command = await new Promise((resolve) =>
        process.once("message", resolve),
      );
      if (command === "exit") process.exit(0);
      await worker.assertCurrent();
      await appendFile(output, "saved\n");
    },
  );
  process.send({ type: "finished", acquired: result.acquired });
  process.disconnect();
})().catch((error) => {
  process.send?.({ type: "error", message: error.message });
  process.exitCode = 1;
  process.disconnect?.();
});
