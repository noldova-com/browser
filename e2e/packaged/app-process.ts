/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";

// The installed app as it runs, started with nothing attached.
export class AppProcess {
  private static readonly STOP_TIMEOUT: number = 10_000;
  private static readonly PAUSE: number = 100;
  private readonly program: string;
  private process: ChildProcess | null;

  public constructor(program: string) {
    this.program = program;
    this.process = null;
  }

  public start(): void {
    this.process = spawn(this.program, [], { stdio: "ignore" });
    this.process.on("error", t => console.error(`The app didn't start or stop: ${t.message}`));
  }

  // Why the app no longer runs, or null while it does.
  public get end(): string | null {
    if (this.process === null || this.process.pid === undefined)
      return "it never started";
    const { exitCode, signalCode } = this.process;
    return exitCode === null && signalCode === null ? null : `it ended with ${exitCode ?? signalCode}`;
  }

  // Answers once the app has ended, so its log is whole, or fails when it still runs after it was killed.
  public async stopAsync(): Promise<void> {
    for (const signal of ["SIGTERM", "SIGKILL"] as const) {
      if (this.end !== null)
        return;
      this.process?.kill(signal);
      const end = Date.now() + AppProcess.STOP_TIMEOUT;
      while (this.end === null && Date.now() < end)
        await pause(AppProcess.PAUSE);
      if (this.end === null)
        console.log(`The app still runs ${AppProcess.STOP_TIMEOUT / 1000} s after ${signal}.`);
    }
    if (this.end === null)
      throw new Error("It still runs after it was killed.");
  }
}
