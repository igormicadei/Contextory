import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { strToU8, zipSync } from "fflate";
import { Catalog } from "../../src/projects/lattix/catalog";
import { Dependencies } from "../../src/projects/lattix/dependencies";
import { run } from "../../src/projects/lattix/host";
import type { Source } from "../../src/projects/lattix/model";

const name = "lattix-fixture";
function archive(version: string): Buffer {
  const data = Buffer.from(JSON.stringify({ name, version }));
  const head = Buffer.alloc(512);
  head.write("package/package.json");
  head.write("0000644\0", 100);
  head.write("0000000\0", 108);
  head.write("0000000\0", 116);
  head.write(data.length.toString(8).padStart(11, "0") + "\0", 124);
  head.write("00000000000\0", 136);
  head.fill(32, 148, 156);
  head.write("0", 156);
  head.write("ustar\0", 257);
  head.write("00", 263);
  head.write(
    head
      .reduce((total, value) => total + value, 0)
      .toString(8)
      .padStart(6, "0") + "\0 ",
    148,
  );
  return gzipSync(
    Buffer.concat([
      head,
      data,
      Buffer.alloc(((512 - (data.length % 512)) % 512) + 1024),
    ]),
  );
}

function wheel(version: string) {
  const info = "lattix_fixture-" + version + ".dist-info/";
  return zipSync({
    "lattix_fixture/__init__.py": strToU8('VERSION = "' + version + '"\n'),
    [info + "METADATA"]: strToU8(
      "Metadata-Version: 2.1\nName: " + name + "\nVersion: " + version + "\n",
    ),
    [info + "WHEEL"]: strToU8(
      "Wheel-Version: 1.0\nGenerator: Lattix fixture\nRoot-Is-Purelib: true\nTag: py3-none-any\n",
    ),
    [info + "RECORD"]: strToU8(
      [
        "lattix_fixture/__init__.py",
        info + "METADATA",
        info + "WHEEL",
        info + "RECORD",
      ]
        .map((file) => file + ",,\n")
        .join(""),
    ),
  });
}

test("npm and pip resolve versions and update only their selected target, using a local fixture registry", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "lattix-packages-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const registry = createServer((request, response) => {
    const url = request.url ?? "";
    if (url === "/" + name) {
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify({
          name,
          "dist-tags": { latest: available.at(-1) },
          versions: Object.fromEntries(
            available.map((version) => [
              version,
              {
                name,
                version,
                dist: {
                  tarball: endpoint + "/archive/" + version + ".tgz",
                  integrity:
                    "sha512-" +
                    createHash("sha512")
                      .update(archive(version))
                      .digest("base64"),
                },
              },
            ]),
          ),
        }),
      );
    } else if (url.startsWith("/archive/")) {
      response.end(archive(path.basename(url, ".tgz")));
    } else if (url === "/simple/" + name + "/") {
      response.setHeader("Content-Type", "text/html");
      response.end(
        available
          .map(
            (version) =>
              '<a href="/wheels/lattix_fixture-' +
              version +
              '-py3-none-any.whl">lattix_fixture-' +
              version +
              "-py3-none-any.whl</a>",
          )
          .join("\n"),
      );
    } else if (url.startsWith("/wheels/")) {
      response.end(wheel(path.basename(url).split("-")[1]));
    } else response.writeHead(404).end();
  });
  let available = ["1.0.0"];
  await new Promise<void>((resolve) =>
    registry.listen(0, "127.0.0.1", resolve),
  );
  t.after(() => {
    registry.closeAllConnections();
    registry.close();
  });
  const address = registry.address();
  assert.ok(address && typeof address !== "string");
  const endpoint = "http://127.0.0.1:" + address.port;
  const npm = path.join(root, "npm");
  const python = path.join(root, "python");
  await mkdir(npm);
  await mkdir(python);
  await writeFile(
    path.join(npm, ".npmrc"),
    "registry=" + endpoint + "\naudit=false\nfund=false\n",
  );
  await writeFile(
    path.join(npm, "package.json"),
    JSON.stringify({
      name: "fixture-consumer",
      version: "1.0.0",
      dependencies: { [name]: "^1.0.0" },
    }),
  );
  const service = new Dependencies(
    new Catalog(path.join(root, "catalog")),
    () => process.execPath,
  );
  const npmSource: Source = { manager: "npm", name };
  const npmInput = { root: npm, providerId: "npm-fixture", source: npmSource };
  const first = await service.apply(await service.plan(npmInput));
  assert.equal(first.installed, "1.0.0");
  assert.equal(first.declared, "^1.0.0");
  available = ["1.0.0", "1.2.0", "2.0.0"];
  const update = await service.plan(npmInput);
  assert.equal(update.chosen.value, "1.2.0");
  assert.deepEqual(
    update.candidates.map((candidate) => candidate.value),
    ["2.0.0", "1.2.0", "1.0.0"],
  );
  const updated = await service.apply(update);
  assert.equal(updated.installed, "1.2.0");
  assert.equal(updated.locked, "1.2.0");
  assert.equal(updated.declared, "^1.0.0");
  const lock = JSON.parse(
    await readFile(path.join(npm, "package-lock.json"), "utf8"),
  );
  assert.equal(lock.packages["node_modules/" + name].version, "1.2.0");
  await service.refresh(updated);
  const pending = (await new Catalog(path.join(root, "catalog")).read())
    .dependencies[0];
  assert.equal(pending.status, "available");
  assert.equal(pending.available, "2.0.0");
  assert.equal(pending.requiresRangeChange, true);
  assert.equal((await service.plan(npmInput)).preserveRange, false);
  const exact = await service.apply(await service.plan(npmInput, "2.0.0"));
  assert.equal(exact.installed, "2.0.0");
  assert.equal(exact.declared, "2.0.0");

  const env = path.join(python, "env");
  const pythonCommand = process.env.LATTIX_TEST_PYTHON ?? "python";
  await run(pythonCommand, ["-m", "venv", env], python);
  const interpreter = path.join(
    env,
    process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
  );
  const originalIndex = process.env.PIP_INDEX_URL;
  const originalExtra = process.env.PIP_EXTRA_INDEX_URL;
  process.env.PIP_INDEX_URL = endpoint + "/simple/";
  delete process.env.PIP_EXTRA_INDEX_URL;
  try {
    const pipSource: Source = { manager: "pip", name };
    const pipInput = {
      root: python,
      providerId: "pip-fixture",
      interpreter,
      source: pipSource,
    };
    const old = await service.apply(await service.plan(pipInput, "1.0.0"));
    assert.equal(old.installed, "1.0.0");
    const newest = await service.apply(await service.plan(pipInput));
    assert.equal(newest.installed, "2.0.0");
    assert.equal(newest.previous, "1.0.0");
    assert.equal(
      await run(
        interpreter,
        ["-c", "import lattix_fixture; print(lattix_fixture.VERSION)"],
        python,
      ),
      "2.0.0",
    );
  } finally {
    if (originalIndex === undefined) delete process.env.PIP_INDEX_URL;
    else process.env.PIP_INDEX_URL = originalIndex;
    if (originalExtra !== undefined)
      process.env.PIP_EXTRA_INDEX_URL = originalExtra;
  }
});
