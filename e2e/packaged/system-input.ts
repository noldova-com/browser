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

import { InputFailure } from "./input-failure.ts";

interface ISystemPoint {
  readonly x: number;
  readonly y: number;
}

// The mouse and the keyboard of the system, and pictures of its screen. The app sees no difference to a person's own.
export class SystemInput {
  private static readonly TIMEOUT: number = 30_000;
  // The first call on a fresh Windows machine also waits while PowerShell starts and compiles the script's system calls.
  private static readonly FIRST_TIMEOUT: number = 90_000;
  private static readonly FOLDER: string = path.join(import.meta.dirname, "input");
  // Cmd on a Mac and Ctrl elsewhere, as each system's script reads it.
  private static readonly MAIN: string = "m";

  // Runs the system's script once without a press or a drag, so that none waits for its first start, and on a hosted Windows machine clears what its
  // first sign-in leaves over every window.
  public async prepareAsync(): Promise<void> {
    await this.runAsync(["clear"], SystemInput.FIRST_TIMEOUT);
  }

  public async pressAsync({ x, y }: ISystemPoint): Promise<void> {
    await this.sendAsync(`move,${x - 3},${y}`, `move,${x},${y}`, "down", "up");
  }

  // Holds the button down from the one point to the other, on the way there too, as the system's own drags need. A call of its own lets the button
  // go, so it never stays down when the way there fails. On Windows it presses only over a window of the process it is given.
  public async dragAsync(from: ISystemPoint, to: ISystemPoint, processId: number): Promise<void> {
    const way = [0.1, 0.25, 0.5, 0.75, 1, 1].map(t => `move,${Math.round(from.x + (to.x - from.x) * t)},${Math.round(from.y + (to.y - from.y) * t)}`);
    try {
      await this.sendAsync(`move,${from.x},${from.y}`, `on,${processId}`, "down", ...way);
    }
    finally {
      await this.sendAsync("up");
    }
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

  private sendAsync(...steps: readonly string[]): Promise<string> {
    return this.runAsync(steps, SystemInput.TIMEOUT);
  }

  private async runAsync(steps: readonly string[], timeout: number): Promise<string> {
    const list = steps.join(" ");
    const run = promisify(execFile);
    const options = { timeout };
    const running = process.platform === "win32"
      ? run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(SystemInput.FOLDER, "windows.ps1"), list], options)
      : process.platform === "darwin"
        ? run("/usr/bin/osascript", ["-l", "JavaScript", path.join(SystemInput.FOLDER, "mac.js"), list], options)
        : run("python3", [path.join(SystemInput.FOLDER, "linux.py"), list], options);
    const { stdout } = await running.catch((error: unknown) => {
      throw InputFailure.of(error, timeout);
    });
    return stdout.trim();
  }
}
