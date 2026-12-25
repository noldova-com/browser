/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import type { Reporter } from "playwright/types/testReporter";

import { MachineState } from "./machine-state.ts";
import { TestAppLayout } from "./test-app-layout.ts";

// Writes the state of a GitHub-hosted Mac every 30 seconds, so a run's report shows what took the machine before its first failure.
export default class MachineReporter implements Reporter {
  private static readonly FILE: string = path.join(TestAppLayout.REPORT_FOLDER, "machine-over-time.txt");
  private static readonly INTERVAL: number = 30_000;

  private timer: NodeJS.Timeout | null = null;

  public static async writeAsync(file: string = MachineReporter.FILE): Promise<void> {
    try {
      const state = await MachineState.readAsync();
      mkdirSync(path.dirname(file), { recursive: true });
      appendFileSync(file, `${new Date().toISOString()}\n${state}\n\n`);
    }
    catch (error: unknown) {
      process.stdout.write(`The machine's state wasn't written: ${MachineState.unreadOf(error)}\n`);
    }
  }

  public onBegin(): void {
    if (MachineState.isHostedMac)
      this.timer = setInterval(() => void MachineReporter.writeAsync(), MachineReporter.INTERVAL).unref();
  }

  public onEnd(): void {
    if (!Object.isNull(this.timer))
      clearInterval(this.timer);
  }

  public printsToStdio(): boolean {
    return false;
  }
}
