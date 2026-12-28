/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import type { PageReport } from "./page-report.ts";

// The mouse and the keyboard of the system, and pictures of its screen. The app sees no difference to a person's own.
export class SystemInput {
  private static readonly TIMEOUT: number = 30_000;
  private static readonly FOLDER: string = path.join(import.meta.dirname, "input");
  // Cmd on a Mac and Ctrl elsewhere, as each system's script reads it.
  private static readonly MAIN: string = "m";

  public async pressAsync({ x, y }: PageReport): Promise<void> {
    await this.sendAsync(`move,${x - 3},${y}`, `move,${x},${y}`, "down", "up");
  }

  public async newTabAsync(): Promise<void> {
    await this.sendAsync(`key,t,${SystemInput.MAIN}`);
  }

  public async closeTabAsync(): Promise<void> {
    await this.sendAsync(`key,w,${SystemInput.MAIN}`);
  }

  public async addressFieldAsync(): Promise<void> {
    await this.sendAsync(`key,l,${SystemInput.MAIN}`);
  }

  public async typeAsync(text: string): Promise<void> {
    await this.sendAsync(`text,${text}`);
  }

  public async enterAsync(): Promise<void> {
    await this.sendAsync("key,enter,");
  }

  public async backAsync(): Promise<void> {
    await this.sendAsync(process.platform === "darwin" ? `key,bracket,${SystemInput.MAIN}` : "key,left,a");
  }

  // The program or window in front, as the system names it.
  public readFrontAsync(): Promise<string> {
    return this.sendAsync("front");
  }

  public async takePictureAsync(file: string): Promise<void> {
    if (process.platform === "darwin")
      await promisify(execFile)("/usr/sbin/screencapture", ["-x", `${file}.png`], { timeout: SystemInput.TIMEOUT });
    else
      await this.sendAsync(`shot,${file}`);
  }

  private async sendAsync(...steps: readonly string[]): Promise<string> {
    const list = steps.join(" ");
    const run = promisify(execFile);
    const options = { timeout: SystemInput.TIMEOUT };
    const { stdout } = process.platform === "win32"
      ? await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(SystemInput.FOLDER, "windows.ps1"), list], options)
      : process.platform === "darwin"
        ? await run("/usr/bin/osascript", ["-l", "JavaScript", path.join(SystemInput.FOLDER, "mac.js"), list], options)
        : await run("python3", [path.join(SystemInput.FOLDER, "linux.py"), list], options);
    return stdout.trim();
  }
}
