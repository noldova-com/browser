/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { type TestInfo, expect, test } from "playwright/test";

import { AppBrowser } from "../fixtures/app-browser.ts";
import { HangingStart } from "../fixtures/hanging-start.ts";
import { MachineState } from "../fixtures/machine-state.ts";
import { ProcessControl } from "../fixtures/process-control.ts";

class MadeUpCommands {
  public readonly folder: string;
  public readonly ps: string;
  public readonly sudo: string;

  public constructor(testInfo: TestInfo, ps: string, spindump: string, log: string) {
    this.folder = testInfo.outputPath("kept", "hanging-start");
    this.ps = testInfo.outputPath("made-up-ps");
    this.sudo = testInfo.outputPath("programs", "made-up-sudo");
    mkdirSync(path.dirname(this.sudo));
    writeFileSync(this.ps, `#!/bin/sh\n${ps}\n`, { mode: 0o755 });
    writeFileSync(this.sudo, `#!/bin/sh\nshift\nPATH="${path.dirname(this.sudo)}:$PATH" exec "$@"\n`, { mode: 0o755 });
    writeFileSync(testInfo.outputPath("programs", "spindump"), `#!/bin/sh\n${spindump}\n`, { mode: 0o755 });
    writeFileSync(testInfo.outputPath("programs", "log"), `#!/bin/sh\n${log}\n`, { mode: 0o755 });
  }

  public read(name: string): string {
    return readFileSync(path.join(this.folder, name), "utf8");
  }
}

test.describe("what a hanging start of the app waits for", () => {
  test.skip(process.platform === "win32", "The fixture records it on GitHub's hosted Macs only.");

  test("keeps the named programs' state, their stacks and their lines in the system log, and nothing of the others", async ({}, testInfo) => {
    const app = AppBrowser.productName;
    const helper = `${app} Helper (Renderer)`;
    // ps cuts a name to 16 characters.
    const listed = helper.slice(0, 16);
    const made = new MadeUpCommands(testInfo,
      `printf '  1 0 Ss 10:00 0:01.00 launchd\\n 70 1 S 01:00 0:00.20 ${app}\\n 73 70 S 01:00 0:00.10 ${listed}\\n 71 1 S 01:00 0:09.00 Mail\\n'`,
      `printf 'Machine: made up\\n\\nProcess:          ${app} [70]\\nwaits for trustd\\n\\nProcess:          Mail [71]\\nits stack\\n\\n'
      printf 'Process:          ${helper} [73]\\nwaits for its page\\n\\nProcess:          trustd [72]\\nidle\\n'`,
      "echo \"trustd: checked $*\"");

    expect(await new HangingStart(made.folder, made.ps, made.sudo).recordAsync()).toBe(true);

    expect(made.read(HangingStart.PROCESSES)).toBe(`${HangingStart.PROCESSES_HEADER}\n1 0 Ss 10:00 0:01.00 launchd\n70 1 S 01:00 0:00.20 ${app}\n73 70 S 01:00 0:00.10 ${listed}\n`);
    expect(made.read(HangingStart.STACKS)).toBe([`Process:          ${app} [70]\nwaits for trustd\n`,
      `Process:          ${helper} [73]\nwaits for its page\n`, "Process:          trustd [72]\nidle\n\n"].join("\n"));
    expect(made.read(HangingStart.LOG)).toMatch(/^trustd: checked show --last 5m .*process MATCHES ".*syspolicyd\|trustd.*"/u);
    expect(made.read(HangingStart.LOG)).toContain(`process MATCHES "(${app}|`);
  });

  test("says what couldn't be read, and doesn't throw", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "exit 3", "exit 0", "echo 'a password is required' >&2; exit 1");

    expect(await new HangingStart(made.folder, "trb-no-such-ps", made.sudo).recordAsync()).toBe(true);

    expect(made.read(HangingStart.PROCESSES)).toBe("not read: spawn trb-no-such-ps ENOENT\n");
    expect(made.read(HangingStart.STACKS)).toBe("spindump listed none of the named programs.\n");
    expect(made.read(HangingStart.LOG)).toMatch(/^not read: Command failed: [\s\S]*a password is required\n$/u);
  });

  test("stops a program that hangs at its limit, and keeps what it had written", async ({}, testInfo) => {
    const file = testInfo.outputPath("log.pid");
    const made = new MadeUpCommands(testInfo, "echo", "echo", `echo $$ > "${file}"; echo "trustd: checked"; exec sleep 600`);

    expect(await new HangingStart(made.folder, made.ps, made.sudo, 10).recordAsync()).toBe(true);

    expect(made.read(HangingStart.LOG)).toBe("not read: made-up-sudo was stopped at its limit.\nwhat came before:\ntrustd: checked\n\n");
    expect(() => { ProcessControl.stopWritten(file); }).toThrow("ESRCH");
  });

  test("keeps the newest lines of a system log over the limit, and says that it was cut", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", "echo", "awk 'BEGIN { for (i = 1; i <= 200000; i++) print \"WindowServer: Timer delayed \" i }'");

    expect(await new HangingStart(made.folder, made.ps, made.sudo, undefined, 100).recordAsync()).toBe(true);

    expect(made.read(HangingStart.LOG)).toBe(`cut: these are the newest of 6888895 characters.\n${[199999, 200000].map(t => `WindowServer: Timer delayed ${t}\n`).join("")}\n`);
  });

  test("doesn't throw when its folder can't be made", async ({}, testInfo) => {
    const file = testInfo.outputPath("a-file");
    writeFileSync(file, "");

    expect(await new HangingStart(path.join(file, "hanging-start")).recordAsync()).toBe(false);
  });

  test("records once a start takes longer than its time, once per run, and gives the start's own result or error", async ({}, testInfo) => {
    const made = new MadeUpCommands(testInfo, "echo", "echo", "echo once");
    const hanging = new HangingStart(made.folder, made.ps, made.sudo);
    const others = [testInfo.outputPath("quick"), testInfo.outputPath("not-watched")];
    const [quick, unwatched] = others.map(t => new HangingStart(t, made.ps, made.sudo));
    const start = Promise.withResolvers<string>();

    expect(await quick?.watchAsync(Promise.resolve("quick"), true, 1)).toBe("quick");
    const left = unwatched?.watchAsync(start.promise, false, 1);
    const watched = hanging.watchAsync(start.promise, true, 100);
    await expect.poll(() => [HangingStart.STACKS, HangingStart.LOG].map(t => existsSync(path.join(made.folder, t)))).toEqual([true, true]);
    start.reject(new Error("the start's own limit"));

    await expect(watched).rejects.toThrow("the start's own limit");
    await expect(left).rejects.toThrow("the start's own limit");
    expect(made.read(HangingStart.STACKS)).toBe("spindump listed none of the named programs.\n");
    expect(others.filter(t => existsSync(t))).toEqual([]);
    expect(await hanging.recordAsync()).toBe(false);
  });

  test("reads the stacks and the system log of a hosted Mac", async ({}, testInfo) => {
    test.skip(!MachineState.isHostedMac, "Only a hosted Mac lets the fixture run these programs without a password.");
    const folder = testInfo.outputPath("hanging-start");

    expect(await new HangingStart(folder).recordAsync()).toBe(true);

    expect(readFileSync(path.join(folder, HangingStart.PROCESSES), "utf8")).toMatch(/ launchd$/mu);
    expect(readFileSync(path.join(folder, HangingStart.STACKS), "utf8")).toMatch(/^Process: +WindowServer \[\d+\]/mu);
    const [first, second] = readFileSync(path.join(folder, HangingStart.LOG), "utf8").split("\n", 2);
    if (first !== "not read: sudo was stopped at its limit." || second !== "what came before:")
      expect(first).not.toMatch(/^not read: /u);
  });
});
