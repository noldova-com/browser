/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { createInterface } from "node:readline";

import { InputFailure } from "./input-failure.ts";

// One PowerShell that takes call after call of the Windows input script, since each start of it, and each time it compiles the script's system calls,
// can take half a minute on a slow machine. It ends with a call that fails, as the script does, and the next call starts another.
export class WindowsSession {
  private static readonly OPTIONS: readonly string[] = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"];
  // What the script takes instead of steps to read them from its input.
  private static readonly SERVE: string = "serve";
  // Before a call's answer, which is its last line.
  private static readonly DONE: string = "done ";
  private readonly script: string;
  private readonly startTimeout: number;
  private running: ChildProcessWithoutNullStreams | null = null;
  private lines: AsyncIterator<string> | null = null;
  private errors: string = "";
  private ended: Promise<void> = Promise.resolve();
  // The end of the call before, failed or not.
  private last: Promise<unknown> = Promise.resolve();

  // The time limit of a call that also starts PowerShell.
  public constructor(script: string, startTimeout: number) {
    this.script = script;
    this.startTimeout = startTimeout;
  }

  // A call waits for the one before it, since an answer doesn't say whose it is. Its time starts only then.
  public runAsync(steps: string, timeout: number, file: string = ""): Promise<string> {
    const call = this.last.then(() => this.callAsync(steps, timeout, file));
    this.last = call.catch(() => null);
    return call;
  }

  public close(): void {
    this.running?.stdin.end();
    this.running = null;
    this.lines = null;
  }

  private async callAsync(steps: string, timeout: number, file: string): Promise<string> {
    const limit = this.running === null ? Math.max(timeout, this.startTimeout) : timeout;
    const running = this.running ??= this.start();
    const lines = this.lines ??= createInterface({ input: running.stdout })[Symbol.asyncIterator]();
    const output: string[] = [];
    let isLate = false;
    const timer = setTimeout(() => {
      isLate = true;
      running.kill();
    }, limit);
    running.stdin.write(`${steps}\t${file}\n`);
    try {
      for (let line = await lines.next(); line.done !== true; line = await lines.next()) {
        if (line.value.startsWith(WindowsSession.DONE))
          return line.value.slice(WindowsSession.DONE.length).trim();
        output.push(line.value);
      }
    }
    finally {
      clearTimeout(timer);
    }
    // PowerShell's own words can come after the script's last line.
    await this.ended;
    this.close();
    throw InputFailure.read(output, isLate, limit, new Error([...output, this.errors].join("\n").trim()));
  }

  private start(): ChildProcessWithoutNullStreams {
    const running = spawn("powershell.exe", [...WindowsSession.OPTIONS, this.script, WindowsSession.SERVE], { windowsHide: true });
    this.errors = "";
    this.ended = new Promise(resolve => {
      running.once("close", () => resolve());
    });
    const note = (error: unknown): void => {
      this.errors += String(error);
    };
    running.on("error", note);
    running.stderr.on("data", note);
    // A call to a PowerShell that just ended fails by the end of its output.
    running.stdin.on("error", note);
    return running;
  }
}
