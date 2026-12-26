/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { open, rm } from "node:fs/promises";
import { availableParallelism, freemem, loadavg, tmpdir, totalmem } from "node:os";
import path from "node:path";
import { setTimeout as waitAsync } from "node:timers/promises";

import "@noldova/context.core";
import type { TestInfo } from "playwright/test";

import { NewestText } from "./newest-text.ts";

// What takes the machine when a test fails: its load, memory, how long a small write to the disk takes, and its busiest programs, by name only, since the reports are public.
export class MachineState {
  public static readonly FILE: string = "machine.txt";
  public static readonly HEADER: string = "pid, parent, processor %, processor time, age, memory in MB, name";
  private static readonly LIMIT: number = 10_000;
  private static readonly PROGRAMS: number = 10;
  private static readonly PS: string = "ps";
  private static readonly PS_ARGUMENTS: readonly string[] = ["-A", "-o", "pid=,ppid=,pcpu=,time=,etime=,rss=,ucomm="];
  private static readonly PS_LINE: RegExp = /^\s*(\d+)\s+(\d+)\s+([\d.]+)\s+(\S+)\s+(\S+)\s+(\d+)\s+(.*?)\s*$/u;
  private static readonly KERNEL_THREADS: string = "2";
  private static readonly ALARM: string = "SIGALRM";
  private static readonly KILOBYTES: number = 1024;
  private static readonly WRITTEN_KILOBYTES: number = 4;
  private static readonly MEGABYTES: number = 1024 * 1024;

  public static get isHostedMac(): boolean {
    return process.platform === "darwin" && process.env["RUNNER_ENVIRONMENT"] === "github-hosted";
  }

  public static async attachAsync(testInfo: TestInfo): Promise<void> {
    if (process.platform === "win32")
      return;
    const body = await MachineState.readAsync();
    await testInfo.attach(MachineState.FILE, { body, contentType: "text/plain" });
    process.stdout.write(`the machine after the test failed:\n${body}\n`);
  }

  public static async readAsync(ps: string = MachineState.PS, limit: number = MachineState.LIMIT): Promise<string> {
    const [swap, disk, programs] = await Promise.all([MachineState.swapAsync(limit), MachineState.diskAsync(MachineState.writeAsync(tmpdir()), limit), MachineState.programsAsync(ps, limit)]);
    return [
      `load averages: ${loadavg().map(t => t.toFixed(2)).join(", ")} on ${availableParallelism()} processors`,
      `memory: ${MachineState.megabytes(freemem())} MB free of ${MachineState.megabytes(totalmem())} MB`,
      `swap: ${swap}`,
      `disk: ${disk}`,
      `busiest programs (${MachineState.HEADER}):`,
      programs
    ].join("\n");
  }

  public static busiestOf(listing: string, platform: NodeJS.Platform = process.platform): string {
    return listing.split("\n").map(t => MachineState.PS_LINE.exec(t)).filter(t => !Object.isNull(t))
      .sort((a, b) => Number(b[3]) - Number(a[3])).slice(0, MachineState.PROGRAMS)
      .map(([, pid, parent, share, time, age, memory, name]) =>
        [pid, parent, share, time, age, Math.round(Number(memory) / MachineState.KILOBYTES),
          MachineState.nameOf(name ?? "", platform === "linux" && [pid, parent].includes(MachineState.KERNEL_THREADS), platform)].join(" "))
      .join("\n");
  }

  // A write that hangs can't be stopped, so the state says that it still runs instead of waiting for it.
  public static async diskAsync(write: Promise<void>, limit: number): Promise<string> {
    const started = performance.now();
    try {
      const isWritten = await Promise.race([write.then(() => true), waitAsync(limit, false, { ref: false })]);
      return isWritten ? `${MachineState.WRITTEN_KILOBYTES} KB written and synced in ${(performance.now() - started).toFixed(1)} ms` : `${MachineState.WRITTEN_KILOBYTES} KB not written and synced within ${limit} ms`;
    }
    catch (error: unknown) {
      return MachineState.unreadOf(error);
    }
  }

  public static async writeAsync(folder: string): Promise<void> {
    const file = path.join(folder, `browser-disk-${randomUUID()}`);
    try {
      const handle = await open(file, "wx");
      try {
        await handle.writeFile(Buffer.alloc(MachineState.WRITTEN_KILOBYTES * MachineState.KILOBYTES));
        await handle.sync();
      }
      finally {
        await handle.close();
      }
    }
    finally {
      await rm(file, { force: true });
    }
  }

  private static nameOf(name: string, isKernelThread: boolean, platform: NodeJS.Platform): string {
    const shown = platform === "darwin" ? name : name.split(" ")[0] ?? "";
    return isKernelThread ? shown : path.posix.basename(shown);
  }

  private static async programsAsync(ps: string, limit: number): Promise<string> {
    try {
      return MachineState.busiestOf(await MachineState.outputAsync(ps, MachineState.PS_ARGUMENTS, limit));
    }
    catch (error: unknown) {
      return MachineState.unreadOf(error);
    }
  }

  private static async swapAsync(limit: number): Promise<string> {
    try {
      const read = process.platform === "darwin"
        ? await MachineState.outputAsync("sysctl", ["vm.swapusage", "kern.memorystatus_vm_pressure_level"], limit)
        : await MachineState.outputAsync("grep", ["Swap", "/proc/meminfo"], limit);
      return read.trim().split("\n").map(t => t.replace(/\s+/gu, " ")).join("; ");
    }
    catch (error: unknown) {
      return MachineState.unreadOf(error);
    }
  }

  public static outputAsync(command: string, args: readonly string[], limit: number, output: NewestText = new NewestText()): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const errors = new NewestText();
      const child = spawn(command, args, { env: { ...process.env, LC_ALL: "C" }, stdio: ["ignore", "pipe", "pipe"] });
      child.stdout.setEncoding("utf8").on("data", (part: string) => output.add(part));
      child.stderr.setEncoding("utf8").on("data", (part: string) => errors.add(part));
      const timer = setTimeout(() => {
        reject(new Error(`${path.basename(command)} ran past its ${limit} ms and was stopped.`));
        child.kill("SIGKILL");
        child.stdout.destroy();
        child.stderr.destroy();
        child.unref();
      }, limit);
      child.once("error", error => {
        clearTimeout(timer);
        reject(error);
      });
      child.once("close", (code, signal) => {
        clearTimeout(timer);
        if (code === 0)
          resolve(output.text);
        else
          reject(new Error(signal === MachineState.ALARM ? `${path.basename(command)} was stopped at its limit.`
            : `Command failed: ${[command, ...args].join(" ")}\n${errors.text}`));
      });
    });
  }

  public static unreadOf(error: unknown): string {
    return `not read: ${error instanceof Error ? error.message.trim() : String(error)}`;
  }

  private static megabytes(bytes: number): number {
    return Math.round(bytes / MachineState.MEGABYTES);
  }
}
