/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";

import { AppBrowser } from "./app-browser.ts";
import { MachineState } from "./machine-state.ts";
import { NewestText } from "./newest-text.ts";
import { TestAppLayout } from "./test-app-layout.ts";

// What an app's start waits for while it hangs on a GitHub-hosted Mac: the state and stacks of the app and of the system services a start
// can need, and their lines in the system log. The reports are public, so every other program's entries are cut out.
export class HangingStart {
  public static readonly PROCESSES: string = "processes.txt";
  public static readonly STACKS: string = "stacks.txt";
  public static readonly LOG: string = "system-log.txt";
  public static readonly PROCESSES_HEADER: string = "pid, parent, state, age, processor time, name";
  private static readonly FOLDER: string = path.join(TestAppLayout.REPORT_FOLDER, "hanging-start");
  // An ordinary start ends well before it, and a recording that takes its whole limit still ends before the test's timeout.
  private static readonly AFTER: number = 30_000;
  private static readonly LIMIT: number = 85;
  private static readonly MARGIN: number = 5;
  private static readonly SECOND: number = 1_000;
  private static readonly MOST: number = 16 * 1024 * 1024;
  // On macOS the development app and its helpers carry the product's name, not Electron's.
  private static readonly NAMES: string = `(${AppBrowser.escape(AppBrowser.productName)}|X[Pp]rotect|CacheDelete|mds).*|syspolicyd|trustd|amfid|taskgated|tccd`
    + "|runningboardd|launchservicesd|lsd|coreservicesd|WindowServer|launchd";
  private static readonly NAMED: RegExp = new RegExp(`^(?:${HangingStart.NAMES})$`, "u");
  private static readonly PS_ARGUMENTS: readonly string[] = ["-A", "-o", "pid=,ppid=,state=,etime=,time=,ucomm="];
  private static readonly PS_LINE: RegExp = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.*?)\s*$/u;
  private static readonly LIMITED: readonly string[] = ["-n", "perl", "-e", "alarm shift; exec(@ARGV) or die $!"];
  private static readonly SPINDUMP: readonly string[] = ["spindump", "-notarget", "1", "-noFile", "-noBinary"];
  private static readonly SYSTEM_LOG: readonly string[] = ["log", "show", "--last", "5m", "--style", "compact", "--predicate",
    `eventType == logEvent AND process MATCHES "${HangingStart.NAMES}"`];
  private static readonly SECTION: RegExp = /^(?=Process: )/mu;
  private static readonly SECTION_NAME: RegExp = /^Process:\s+(.+?) \[\d+\]/u;

  private readonly folder: string;
  private readonly ps: string;
  private readonly sudo: string;
  private readonly limit: number;
  private readonly most: number;

  public constructor(folder: string = HangingStart.FOLDER, ps: string = "ps", sudo: string = "sudo", limit: number = HangingStart.LIMIT,
    most: number = HangingStart.MOST) {
    this.folder = folder;
    this.ps = ps;
    this.sudo = sudo;
    this.limit = limit;
    this.most = most;
  }

  public async watchAsync<T>(start: Promise<T>, isWatched: boolean = MachineState.isHostedMac, after: number = HangingStart.AFTER): Promise<T> {
    if (!isWatched)
      return start;
    const timer = setTimeout(() => void this.recordAsync(), after);
    try {
      return await start;
    }
    finally {
      clearTimeout(timer);
    }
  }

  public async recordAsync(): Promise<boolean> {
    try {
      mkdirSync(path.dirname(this.folder), { recursive: true });
      if (Object.isUndefined(mkdirSync(this.folder, { recursive: true })))
        return false;
      process.stdout.write("The app's start hangs; what it and the system's services wait for goes into _build/e2e/hanging-start.\n");
      await Promise.all([
        this.writeAsync(HangingStart.PROCESSES, this.ps, HangingStart.PS_ARGUMENTS, HangingStart.namedOf),
        this.writeAsync(HangingStart.STACKS, this.sudo, this.limitedOf(HangingStart.SPINDUMP), HangingStart.sectionsOf),
        this.writeAsync(HangingStart.LOG, this.sudo, this.limitedOf(HangingStart.SYSTEM_LOG), t => t, new NewestText(this.most))
      ]);
      return true;
    }
    catch (error: unknown) {
      process.stdout.write(`What the hanging start waits for wasn't recorded: ${MachineState.unreadOf(error)}\n`);
      return false;
    }
  }

  public static namedOf(listing: string): string {
    const named = listing.split("\n").map(t => HangingStart.PS_LINE.exec(t)).filter(t => !Object.isNull(t))
      .map(([, pid, parent, state, age, time, name]) => [pid, parent, state, age, time, path.posix.basename(name ?? "")])
      .filter(t => HangingStart.NAMED.test(t[5] ?? ""));
    return [HangingStart.PROCESSES_HEADER, ...named.map(t => t.join(" "))].join("\n");
  }

  public static sectionsOf(report: string): string {
    const sections = report.split(HangingStart.SECTION).filter(t => HangingStart.NAMED.test(HangingStart.SECTION_NAME.exec(t)?.[1] ?? ""));
    return sections.length === 0 ? "spindump listed none of the named programs." : sections.join("");
  }

  private limitedOf(command: readonly string[]): readonly string[] {
    return [...HangingStart.LIMITED, String(this.limit), ...command];
  }

  private async writeAsync(name: string, command: string, args: readonly string[], cut: (text: string) => string,
    output: NewestText = new NewestText()): Promise<void> {
    const lines: string[] = [];
    try {
      await MachineState.outputAsync(command, args, (this.limit + HangingStart.MARGIN) * HangingStart.SECOND, output);
    }
    catch (error: unknown) {
      const unread = MachineState.unreadOf(error);
      process.stdout.write(`${name}: ${unread}\n`);
      lines.push(unread);
    }
    const isRead = lines.length === 0;
    if (!isRead && output.text.length > 0)
      lines.push("what came before:");
    if (output.isCut)
      lines.push(output.cutNote);
    if (isRead || output.text.length > 0)
      lines.push(cut(output.text));
    writeFileSync(path.join(this.folder, name), `${lines.join("\n")}\n`);
  }
}
