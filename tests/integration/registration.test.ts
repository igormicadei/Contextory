import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile, symlink, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "jsonc-parser";
import { parse as parseToml } from "smol-toml";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  configureProvider,
  registrationName,
  syncProviderSkills,
  rebuildProviderHooks,
  hookCommand,
  type Registration,
} from "../../src/providers/registration";
import { fixture } from "../helpers";
import { skillFiles } from "../../src/providers/skill-content";
import { productHelp } from "../../src/help/content";
import { tools } from "../../src/contracts/tools";
import { clientIds, clients, hookEvents } from "../../src/providers/clients";
import {
  carryCodexTrust,
  movedCodexThreads,
  resumeMovedCodexThread,
} from "../../src/providers/codex-relocation";
const registration = (
  root: string,
  provider: Registration["provider"],
): Registration => ({
  root,
  provider,
  node: process.execPath,
  proxy: "C:/path with spaces/mcp-proxy.mjs",
  hook: "C:/path with spaces/contextory-hook.mjs",
  descriptor: "C:/data/provider.json",
  hookDescriptor: "C:/data/hook.json",
});

test("product Help lists the bundled skills and the public commands from their owners", async (t) => {
  const root = process.cwd();
  const en = await productHelp(root, "en");
  const portuguese = await productHelp(root, "pt-BR");
  const manifest = JSON.parse(
    await readFile(join(root, "package.json"), "utf8"),
  );
  const corpus = JSON.parse(
    await readFile(join(root, ".documentation/project.json"), "utf8"),
  ) as { pages: { id: string }[] };
  const guideIds = (help: typeof en) =>
    help.directory.guideGroups
      .flatMap(({ guides }) => guides.map(({ id }) => id))
      .sort();
  const corpusIds = corpus.pages.map(({ id }) => id).sort();
  assert.deepEqual(guideIds(en), corpusIds);
  assert.deepEqual(guideIds(portuguese), corpusIds);
  const firstGroup = en.directory.guideGroups.find(({ id }) => id === "start");
  assert.equal(firstGroup?.title, "Getting started");
  assert.ok(firstGroup.guides.some(({ id }) => id === "install"));
  assert.equal(
    portuguese.directory.guideGroups.find(({ id }) => id === "start")?.title,
    "Primeiros passos",
  );
  const releaseGuides = en.directory.guideGroups.find(
    ({ id }) => id === "releases",
  )?.guides;
  assert.ok(releaseGuides);
  assert.ok(releaseGuides.some(({ id }) => id === "releases"));
  assert.ok(releaseGuides.some(({ id }) => id === "release-v0-2-3"));
  assert.deepEqual(
    en.directory.editor.map(({ name }) => name),
    manifest.contributes.commands.map(
      ({ command }: { command: string }) => command,
    ),
  );
  assert.deepEqual(
    en.directory.tools.map(({ name }) => name),
    Object.keys(tools),
  );
  assert.deepEqual(
    en.directory.agents.map(({ name }) => name),
    Object.values(clients).map(({ label }) => label),
  );
  assert.ok(en.directory.cli.some(({ name }) => name === "mcp"));
  assert.ok(
    en.directory.cli.some(({ name }) => name.startsWith("release-publish ")),
  );
  assert.equal(
    en.guide("../package.json", (name) => name),
    undefined,
  );
  assert.equal(en.guide("overview", (name) => name)?.title, "Contextory");
  assert.equal(
    portuguese.guide("overview", (name) => name)?.title,
    "Contextory",
  );
  assert.equal(
    en.guide("install", (name) => name)?.title,
    "Installation and upgrades",
  );
  assert.equal(
    portuguese.guide("install", (name) => name)?.title,
    "Instalação e atualização",
  );

  const { root: consumer } = await fixture(t);
  await syncProviderSkills(consumer, clientIds);
  for (const name of [
    "contextory-plan",
    "contextory-implement",
    "contextory-storage",
  ]) {
    const key = `${name}/SKILL.md`;
    assert.ok(
      en.directory.skills.some(
        (item) => item.name === name && item.description,
      ),
    );
    const canonical = await readFile(join(root, "skills", key), "utf8");
    for (const client of Object.values(clients)) {
      assert.equal(
        await readFile(join(consumer, client.skillsPath, key), "utf8"),
        canonical,
      );
    }
  }
});

test("Codex carries verified prior trust with a conditional user-config edit", async (t) => {
  const { directory } = await fixture(t);
  const previous = join(directory, "old folder"),
    current = join(directory, "new.folder");
  await mkdir(current);
  const projects: Record<string, { trust_level: string }> = {
    [previous]: { trust_level: "trusted" },
  };
  const writes: object[] = [];
  const call = async <T>(method: string, params: object): Promise<T> => {
    if (method === "config/read")
      return {
        config: { projects },
        layers: [
          { name: { type: "user" }, config: { projects }, version: "loaded" },
        ],
      } as T;
    writes.push(params);
    return {} as T;
  };
  assert.equal(await carryCodexTrust(call, previous, current), true);
  assert.deepEqual(writes, [
    {
      keyPath: "projects",
      value: { [current]: { trust_level: "trusted" } },
      mergeStrategy: "upsert",
      expectedVersion: "loaded",
    },
  ]);
  projects[current] = { trust_level: "untrusted" };
  assert.equal(await carryCodexTrust(call, previous, current), false);
  delete projects[current];
  projects[directory] = { trust_level: "untrusted" };
  assert.equal(await carryCodexTrust(call, previous, current), false);
  delete projects[directory];
  await mkdir(previous);
  assert.equal(await carryCodexTrust(call, previous, current), false);
  assert.equal(writes.length, 1);
});

test("Codex relocation resumes only the chosen chat from the verified missing path", async (t) => {
  const { directory } = await fixture(t);
  const previous = join(directory, "old"),
    root = join(directory, "new");
  const thread = { id: "exact-chat", cwd: previous };
  const other = { id: "another-chat", cwd: join(directory, "unrelated") };
  const resumes: object[] = [];
  let selected = thread;
  const call = async <T>(method: string, params: object): Promise<T> => {
    if (method === "thread/list") return { data: [thread, other] } as T;
    if (method === "thread/read") return { thread: selected } as T;
    resumes.push(params);
    return { thread, cwd: root } as T;
  };
  const choices = await movedCodexThreads(call, [previous]);
  assert.deepEqual(choices, [thread]);
  assert.equal(await resumeMovedCodexThread(call, choices[0], root), thread.id);
  selected = other;
  await assert.rejects(
    resumeMovedCodexThread(call, choices[0], root),
    /no longer/,
  );
  assert.deepEqual(resumes, [
    { threadId: thread.id, cwd: root, excludeTurns: true },
  ]);
});

for (const provider of clientIds)
  test(`${provider}: registration reconciles stale editor-owned routes and preserves unowned settings`, async (t) => {
    const { root, directory } = await fixture(t);
    const projects = join(directory, "editor storage", "projects");
    const make = (key: string): Registration => {
      const storage = join(projects, key);
      return {
        root,
        provider,
        node: process.execPath,
        editorProjects: projects,
        hook: join(storage, "runtime/contextory-hook.mjs"),
        hookDescriptor: join(storage, `${provider}-hook.json`),
        proxy: join(storage, "runtime/mcp-proxy.mjs"),
        descriptor: join(storage, `${provider}.json`),
      };
    };
    const previous = make("a".repeat(24));
    const current = make("b".repeat(24));
    const initial = await configureProvider(previous);
    const configPath = initial.files[0];
    const config = await readFile(configPath, "utf8");
    const personal = { command: "user-tool", args: ["personal"] };
    await writeFile(
      configPath,
      provider === "codex"
        ? `# Personal setting\n[mcp_servers.personal]\ncommand = "user-tool"\nargs = ["personal"]\n\n${config}`
        : JSON.stringify({
            userSetting: true,
            mcpServers: { personal, ...parse(config).mcpServers },
          }),
    );

    if (provider !== "generic") {
      const hooksPath = join(root, clients[provider].hooksPath);
      const hooks = JSON.parse(await readFile(hooksPath, "utf8")).hooks;
      const userHook = { type: "command", command: "echo personal" };
      const wrapper = {
        type: "command",
        command: `wrapper ${hookCommand(previous)}`,
      };
      const foreign = {
        type: "command",
        command: hookCommand({
          ...previous,
          hookDescriptor: join(directory, "foreign", `${provider}-hook.json`),
        }),
      };
      hooks.Stop.push({
        hooks: [userHook, hooks.Stop[0].hooks[0], wrapper, foreign],
      });
      hooks.UnsupportedEvent = [{ hooks: [hooks.Stop[0].hooks[0], userHook] }];
      await writeFile(
        hooksPath,
        JSON.stringify({ hooks, permissions: { allow: ["custom"] } }),
      );
      const beforeRepair = await readFile(configPath, "utf8");
      await rebuildProviderHooks(current);
      assert.equal(await readFile(configPath, "utf8"), beforeRepair);
      const repaired = JSON.parse(await readFile(hooksPath, "utf8"));
      for (const event of hookEvents(provider)) {
        const commands = repaired.hooks[event].flatMap(
          (row: { hooks: { command: string }[] }) =>
            row.hooks.map(({ command }) => command),
        );
        assert.equal(
          commands.filter((command: string) => command === hookCommand(current))
            .length,
          1,
        );
        assert.ok(!commands.includes(hookCommand(previous)));
      }
      assert.deepEqual(repaired.hooks.Stop[0].hooks, [
        userHook,
        wrapper,
        foreign,
      ]);
      assert.deepEqual(repaired.hooks.UnsupportedEvent, [
        { hooks: [userHook] },
      ]);
      assert.deepEqual(repaired.permissions, { allow: ["custom"] });
      assert.deepEqual(await rebuildProviderHooks(current), []);
    }

    const renamed = await configureProvider(current);
    const after = await readFile(configPath, "utf8");
    const servers =
      provider === "codex"
        ? parseToml(after).mcp_servers
        : parse(after).mcpServers;
    assert.deepEqual(
      Object.keys(servers as object).sort(),
      [renamed.name, "personal"].sort(),
    );
    assert.deepEqual(
      { ...(servers as Record<string, typeof personal>).personal },
      personal,
    );
    assert.deepEqual((await configureProvider(current)).changedFiles, []);
  });

test("hook-only rebuild repairs all native providers, deduplicates stale launchers and preserves user config", async (t) => {
  for (const provider of ["codex", "claude", "bob"] as const) {
    const { root } = await fixture(t),
      r = registration(root, provider);
    await configureProvider(r);
    const configPath = join(root, clients[provider].mcpPath);
    const configBefore = await readFile(configPath, "utf8");
    const hooksPath = join(root, clients[provider].hooksPath);
    const otherProject = hookCommand({
      ...r,
      hookDescriptor: "C:/another/project/hook.json",
    });
    const stale = hookCommand({
      ...r,
      hook: "C:/older/runtime/contextory-hook.mjs",
    });
    const userHook = { type: "command", command: "echo user-hook", timeout: 9 };
    const body = {
      permissions: { allow: ["user-rule"] },
      hooks: {
        SessionStart: [
          {
            matcher: "startup",
            hooks: [
              userHook,
              { type: "command", command: stale },
              { type: "command", command: stale },
              { type: "command", command: otherProject },
            ],
          },
        ],
        SessionEnd: [{ hooks: [userHook] }],
      },
    };
    await writeFile(hooksPath, JSON.stringify(body));
    assert.deepEqual(await rebuildProviderHooks(r), [hooksPath]);
    const rebuilt = JSON.parse(await readFile(hooksPath, "utf8"));
    assert.deepEqual(rebuilt.permissions, body.permissions);
    assert.deepEqual(rebuilt.hooks.SessionEnd, body.hooks.SessionEnd);
    assert.deepEqual(rebuilt.hooks.SessionStart[0], {
      matcher: "startup",
      hooks: [userHook, { type: "command", command: otherProject }],
    });
    assert.equal(
      rebuilt.hooks.SessionStart[1].hooks[0].command,
      hookCommand(r),
    );
    assert.equal(rebuilt.hooks.PreToolUse.at(-1).hooks[0].timeout, 300);
    assert.equal(rebuilt.hooks.Stop.at(-1).hooks[0].timeout, 300);
    assert.equal(await readFile(configPath, "utf8"), configBefore);
    assert.deepEqual(await rebuildProviderHooks(r), []);
  }
});

test("hook-only rebuild creates missing hooks but preserves malformed files and rejects generic", async (t) => {
  const { root } = await fixture(t),
    r = registration(root, "codex");
  await rebuildProviderHooks(r);
  const path = join(root, clients.codex.hooksPath);
  for (const invalid of [
    '{"hooks":{"SessionStart":7}}',
    '{"hooks":null}',
    "{invalid",
  ]) {
    await writeFile(path, invalid);
    await assert.rejects(rebuildProviderHooks(r), { code: "INVALID_CONFIG" });
    assert.equal(await readFile(path, "utf8"), invalid);
  }
  await assert.rejects(rebuildProviderHooks({ ...r, provider: "generic" }), {
    code: "INVALID_PROVIDER",
  });
});
test("registration distinguishes connection changes from portable resource updates and unchanged reopen", async (t) => {
  const { root } = await fixture(t),
    r = registration(root, "codex");
  const first = await configureProvider(r);
  assert.equal(first.connectionChanged, true);
  assert.ok(first.changedFiles.includes(join(root, ".codex/config.toml")));
  const again = await configureProvider(r);
  assert.deepEqual(again.changedFiles, []);
  assert.equal(again.connectionChanged, false);
  assert.equal(again.connectionFingerprint, first.connectionFingerprint);
  await writeFile(
    join(root, ".agents/skills/contextory-workflow/SKILL.md"),
    "<!-- contextory-managed-workflow -->\nold\n",
  );
  const resources = await configureProvider(r);
  assert.equal(resources.connectionChanged, false);
  assert.equal(resources.changedFiles.length, 1);
  const moved = await configureProvider({
    ...r,
    proxy: "C:/new runtime/proxy.mjs",
  });
  assert.equal(moved.connectionChanged, true);
  assert.notEqual(moved.connectionFingerprint, first.connectionFingerprint);
});
test("skill-only sync updates every client resource, preserves config and detects drift", async (t) => {
  const { root } = await fixture(t);
  const configs = new Map<string, string>();
  for (const id of clientIds) {
    for (const path of [clients[id].mcpPath, clients[id].hooksPath].filter(
      Boolean,
    )) {
      const file = join(root, path),
        body = `user-owned ${id}: ${path}\n`;
      await mkdir(join(file, ".."), { recursive: true });
      await writeFile(file, body);
      configs.set(file, body);
    }
  }
  const oldPath = join(
    root,
    clients.codex.skillsPath,
    "contextory-workflow/SKILL.md",
  );
  await mkdir(join(oldPath, ".."), { recursive: true });
  await writeFile(
    oldPath,
    "<!-- contextory-managed-workflow -->\nolder version\n",
  );
  await syncProviderSkills(root, clientIds);
  await syncProviderSkills(root, clientIds);
  for (const id of clientIds)
    for (const [path, body] of Object.entries(skillFiles))
      assert.equal(
        await readFile(join(root, clients[id].skillsPath, path), "utf8"),
        body,
      );
  for (const [path, body] of configs)
    assert.equal(await readFile(path, "utf8"), body);
  const exec = promisify(execFile);
  const args = [
    "--import",
    "tsx",
    "scripts/sync-workspace-skills.ts",
    "--root",
    root,
    "--check",
  ];
  await exec(process.execPath, args, { windowsHide: true });
  await writeFile(oldPath, "<!-- contextory-managed-workflow -->\ndrift\n");
  await assert.rejects(exec(process.execPath, args, { windowsHide: true }), {
    code: 1,
  });
  await exec(process.execPath, args.slice(0, -1), { windowsHide: true });
  assert.equal(
    await readFile(oldPath, "utf8"),
    skillFiles["contextory-workflow/SKILL.md"],
  );
});

test("skill-only sync preflights conflicts across all clients before changing any resource", async (t) => {
  const { root } = await fixture(t);
  const preserved = join(
    root,
    clients.generic.skillsPath,
    "contextory-codebase/references/retrieval.md",
  );
  await mkdir(join(preserved, ".."), { recursive: true });
  await writeFile(preserved, "user-owned reference");
  await assert.rejects(syncProviderSkills(root, clientIds), {
    code: "CONFIG_CONFLICT",
  });
  await assert.rejects(access(join(root, clients.codex.skillsPath)));
  assert.equal(await readFile(preserved, "utf8"), "user-owned reference");
});
test("generic MCP exports portable skills and resources without hooks or native config", async (t) => {
  const { root } = await fixture(t),
    r = registration(root, "generic");
  const result = await configureProvider(r);
  assert.ok(
    parse(await readFile(result.files[0], "utf8")).mcpServers[
      registrationName(root)
    ],
  );
  for (const [path, body] of Object.entries(skillFiles))
    assert.equal(
      await readFile(join(root, ".contextory/skills", path), "utf8"),
      body,
    );
  for (const path of [
    ".codex/config.toml",
    ".claude/settings.local.json",
    ".bob/settings.json",
  ])
    await assert.rejects(access(join(root, path)));
  await configureProvider(r, true);
  await assert.rejects(
    access(join(root, ".contextory/skills/contextory-codebase/SKILL.md")),
  );
});
for (const provider of ["codex", "claude", "bob"] as const)
  test(`${provider}: preserves settings, repeated connect is idempotent and owned disconnect works`, async (t) => {
    const { root } = await fixture(t);
    const r = registration(root, provider);
    const folder =
      provider === "codex"
        ? ".codex"
        : provider === "claude"
          ? ".claude"
          : ".bob";
    await mkdir(join(root, folder));
    const hooksFile = join(
      root,
      folder,
      provider === "codex"
        ? "hooks.json"
        : provider === "claude"
          ? "settings.local.json"
          : "settings.json",
    );
    const existing = {
      hooks: {
        Stop: [
          {
            matcher: "custom",
            hooks: [{ type: "command", command: "echo user-owned" }],
          },
          { matcher: "empty", hooks: [] },
        ],
      },
      userSetting: true,
    };
    await writeFile(
      hooksFile,
      "// existing comment\n" + JSON.stringify(existing, null, 2),
    );
    if (provider === "codex")
      await writeFile(
        join(root, ".codex/config.toml"),
        '# user comment\nmodel = "user-model"\n',
      );
    const result = await configureProvider(r);
    const workflow = await readFile(result.files[2], "utf8");
    assert.match(workflow, /action=complete/);
    assert.match(workflow, /contextory_flow_trace/);
    assert.match(workflow, /contextory_search/);
    const first = await readFile(hooksFile, "utf8");
    await configureProvider(r);
    assert.equal(await readFile(hooksFile, "utf8"), first);
    assert.ok(first.includes("// existing comment"));
    assert.equal(parse(first).hooks.Stop.length, 3);
    assert.equal(
      Boolean(parse(first).hooks.PostModelRequest),
      provider === "codex",
    );
    assert.equal(
      Boolean(parse(first).hooks.PostModelSwitch),
      provider === "claude",
    );
    if (provider === "codex")
      assert.match(
        await readFile(result.files[0], "utf8"),
        /model = "user-model"/,
      );
    else
      assert.ok(
        parse(await readFile(result.files[0], "utf8")).mcpServers[
          registrationName(root)
        ],
      );
    await configureProvider(r, true);
    assert.deepEqual(parse(await readFile(hooksFile, "utf8")), existing);
    await assert.rejects(access(result.files[2]));
  });
test("late configuration conflict leaves every earlier file untouched", async (t) => {
  const { root } = await fixture(t);
  const skillDirectory = join(root, ".claude/skills/contextory-workflow");
  await mkdir(skillDirectory, { recursive: true });
  await writeFile(join(skillDirectory, "SKILL.md"), "user-owned skill");
  await assert.rejects(configureProvider(registration(root, "claude")), {
    code: "CONFIG_CONFLICT",
  });
  await assert.rejects(access(join(root, ".mcp.json")));
  await assert.rejects(access(join(root, ".claude/settings.local.json")));
  assert.equal(
    await readFile(join(skillDirectory, "SKILL.md"), "utf8"),
    "user-owned skill",
  );
});
test("linked config ancestor is rejected before creating anything outside the workspace", async (t) => {
  const { root, directory } = await fixture(t);
  const outside = join(directory, "outside");
  await mkdir(outside);
  await symlink(
    outside,
    join(root, ".bob"),
    process.platform === "win32" ? "junction" : "dir",
  );
  await assert.rejects(configureProvider(registration(root, "bob")), {
    code: "LINKED_CONFIG",
  });
  await assert.rejects(access(join(outside, "mcp.json")));
});
