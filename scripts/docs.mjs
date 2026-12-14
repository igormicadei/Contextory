/** PT-BR: Executa o gerador portátil com os layouts padrão da skill.
 * EN: Run the portable generator with the skill's default layouts.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateReleaseDocumentation } from "./release-docs-check.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const documentationCommand = process.argv[2] ?? "build";
if (["validate", "build"].includes(documentationCommand)) {
  const errors = await validateReleaseDocumentation(root);
  if (errors.length) {
    process.stderr.write(
      "Release documentation consistency check failed:\n" +
        errors.map((error) => `- ${error}`).join("\n") +
        "\n",
    );
    process.exit(1);
  }
}
const result = spawnSync(
  process.env.DOCUMENTATION_PYTHON || "python",
  [
    fileURLToPath(new URL("./documentation/build.py", import.meta.url)),
    ...process.argv.slice(2),
  ],
  { cwd: root, stdio: "inherit", windowsHide: true },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
