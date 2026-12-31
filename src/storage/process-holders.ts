import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isAbsolute } from "node:path";
import { lstat } from "node:fs/promises";

export interface HolderInspection {
  verified: boolean;
  holders: { pid: number; description: string }[];
  reason?: string;
}
export type HolderProbe = (target: string) => Promise<HolderInspection>;
const exec = promisify(execFile);

/** Inspection only. This module never stops a process or accepts license dialogs. */
export function holderProbe(handleExecutable?: string): HolderProbe {
  return async (target) => {
    if (process.platform === "win32") {
      if (
        !handleExecutable ||
        !isAbsolute(handleExecutable) ||
        !(await lstat(handleExecutable).catch(() => undefined))?.isFile()
      )
        return {
          verified: false,
          holders: [],
          reason:
            "Configure the local Sysinternals Handle executable to verify Windows file consumers. No process is stopped automatically.",
        };
      try {
        const result = await exec(handleExecutable, ["-nobanner", target], {
          windowsHide: true,
          timeout: 15000,
          maxBuffer: 4 * 1024 * 1024,
        });
        const output = result.stdout + result.stderr;
        if (
          /access is denied|unable to|error opening|accept.*eula/i.test(output)
        )
          return {
            verified: false,
            holders: [],
            reason:
              "The process inspection tool could not verify all consumers.",
          };
        const holders = [...output.matchAll(/^(.+?)\s+pid:\s*(\d+).*$/gm)].map(
          (m) => ({ pid: Number(m[2]), description: m[0].trim() }),
        );
        return holders.length
          ? { verified: true, holders }
          : /no matching handles/i.test(output)
            ? { verified: true, holders: [] }
            : {
                verified: false,
                holders: [],
                reason: "The process inspection result was incomplete.",
              };
      } catch (e) {
        const result = e as { code?: number; stdout?: string; stderr?: string };
        if (
          result.code === 1 &&
          /no matching handles/i.test(result.stdout ?? "") &&
          !(result.stderr ?? "").trim()
        )
          return { verified: true, holders: [] };
        return {
          verified: false,
          holders: [],
          reason: "Windows process inspection is unavailable or was denied.",
        };
      }
    }
    try {
      const result = await exec("lsof", ["-nP", "-Fpcn", "+D", target], {
        timeout: 15000,
        maxBuffer: 4 * 1024 * 1024,
      });
      if (result.stderr.trim())
        return {
          verified: false,
          holders: [],
          reason:
            "The operating system returned an incomplete consumer inventory.",
        };
      const holders: { pid: number; description: string }[] = [];
      for (const block of result.stdout.split(/(?=^p\d+$)/m)) {
        const pid = Number(/^p(\d+)$/m.exec(block)?.[1]);
        if (pid)
          holders.push({
            pid,
            description: block.trim().replaceAll("\n", " "),
          });
      }
      return { verified: true, holders };
    } catch (e) {
      const result = e as { code?: number; stdout?: string; stderr?: string };
      if (result.code === 1 && !result.stdout?.trim() && !result.stderr?.trim())
        return { verified: true, holders: [] };
      return {
        verified: false,
        holders: [],
        reason:
          "Install or enable the local lsof consumer inspector before cleanup.",
      };
    }
  };
}
