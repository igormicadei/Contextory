import { build, context } from "esbuild";
import { copyFile, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  copyDocumentation,
  documentationOutputs,
} from "./documentation-resources.mjs";
import {
  outputDirectory,
  plainPath,
  pythonCaches,
  removeOutputs,
} from "./build-paths.mjs";
import { checkBuildSpace } from "../src/storage/disk-usage.mts";
const requireBanner = {
  js: "import { createRequire as contextoryRequire } from 'node:module'; import { fileURLToPath as contextoryFilePath } from 'node:url'; import { dirname as contextoryDirname } from 'node:path'; const require = contextoryRequire(import.meta.url); const __filename = contextoryFilePath(import.meta.url); const __dirname = contextoryDirname(__filename);",
};
// Compile the catalog from its single source of truth at build time. Native
// discovery stays independent of service startup without loading another schema
// runtime in every stdio proxy. Watch mode rebuilds it when contracts change.
const toolCatalog = {
  name: "contextory-tool-catalog",
  setup(builder) {
    builder.onResolve({ filter: /^contextory:tool-definitions$/ }, () => ({
      path: "catalog",
      namespace: "contextory",
    }));
    builder.onLoad(
      { filter: /^catalog$/, namespace: "contextory" },
      async () => {
        const compiled = await build({
          entryPoints: ["src/contracts/tools.ts"],
          bundle: true,
          platform: "node",
          format: "esm",
          write: false,
          metafile: true,
          logLevel: "silent",
        });
        const catalog = await import(
          `data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString("base64")}`
        );
        return {
          contents: `export default ${JSON.stringify(catalog.toolDefinitions())};`,
          loader: "js",
          watchFiles: Object.keys(compiled.metafile.inputs)
            .filter((path) => !path.startsWith("node_modules/"))
            .map((path) => resolve(path)),
        };
      },
    );
  },
};
const jobs = [
  {
    entryPoints: ["src/extension.ts"],
    outfile: "extension.js",
    platform: "node",
    format: "cjs",
    external: ["vscode"],
  },
  {
    entryPoints: ["src/webview/main.ts"],
    outfile: "webview.js",
    platform: "browser",
    format: "iife",
  },
  {
    entryPoints: ["src/projects/lattix/view.ts"],
    outfile: "portfolio-view.js",
    platform: "browser",
    format: "iife",
  },
  {
    entryPoints: ["src/projects/lattix/intake-view.ts"],
    outfile: "portfolio-intake.js",
    platform: "browser",
    format: "iife",
  },
  ...[
    ["src/service/main.ts", "service"],
    ["src/analysis/worker.ts", "analysis-worker"],
    ["src/codebase/worker.ts", "codebase-worker"],
    ["src/cli.ts", "contextory"],
    ["src/mcp/proxy.ts", "mcp-proxy"],
    ["src/hooks/launcher.ts", "contextory-hook"],
  ].map(([entry, name]) => ({
    entryPoints: [entry],
    outfile: `${name}.mjs`,
    platform: "node",
    format: "esm",
    banner: requireBanner,
    ...(name === "mcp-proxy" ? { plugins: [toolCatalog] } : {}),
  })),
];
const helpers = {
  "python-flow.py": "src/analysis/python-flow.py",
  "python-index.py": "src/codebase/python-index.py",
};
const outputs = [
  ...jobs.flatMap(({ outfile }) => [outfile, outfile + ".map"]),
  ...Object.keys(helpers),
];
const shared = {
  bundle: true,
  target: "es2022",
  mainFields: ["module", "main"],
  loader: { ".svg": "text" },
  logLevel: "info",
};
export async function buildDist(
  dist,
  { watch = false, sourcemap = true } = {},
) {
  const target = await outputDirectory(dist);
  await checkBuildSpace(target);
  await import("./package-skills.mjs");
  for (const file of outputs) await plainPath(join(target, file));
  await copyDocumentation(target);
  for (const [file, source] of Object.entries(helpers))
    await copyFile(source, join(target, file));
  const options = jobs.map((job) => ({
    ...shared,
    ...job,
    outfile: join(target, job.outfile),
    sourcemap,
  }));
  if (watch)
    for (const config of options) await (await context(config)).watch();
  else {
    // A rejected job must not leave other writers running during scratch cleanup.
    const results = await Promise.allSettled(
      options.map((config) => build(config)),
    );
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
  }
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const dist = join(await realpath("."), "dist");
  if (process.argv.includes("--clean")) {
    const files = [...outputs, ...documentationOutputs];
    const caches = await pythonCaches(dist, files);
    await removeOutputs(dist, [...files, ...caches]);
  } else await buildDist(dist, { watch: process.argv.includes("--watch") });
}
