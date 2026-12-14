import { runProjectLayoutCli } from "./audit-layout.mjs";

try {
  const result = await runProjectLayoutCli(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}
