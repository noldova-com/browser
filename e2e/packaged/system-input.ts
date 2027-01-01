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
import { WindowsSession } from "./windows-session.ts";

interface ISystemPoint {
  readonly x: number;
  readonly y: number;
}

// The mouse and the keyboard of the system, and pictures of its screen. The app sees no difference to a person's own.
export class SystemInput {
  // A call takes far less than a second. One that takes this long would use up a test's time in a few calls.
  private static readonly TIMEOUT: number = 15_000;
  // A call that waits for another program's window to go, or takes a picture.
  private static readonly LONG_TIMEOUT: number = 30_000;
  // The first call on a fresh Windows machine also waits while PowerShell starts and compiles the script's system calls.
  private static readonly FIRST_TIMEOUT: number = 90_000;
  private static readonly FOLDER: string = path.join(import.meta.dirname, "input");
  // Cmd on a Mac and Ctrl elsewhere, as each system's script reads it.
  private static readonly MAIN: string = "m";
  private static readonly CLEAR: string = "clear";
  // Shared, since each test makes its own SystemInput.
  private static readonly WINDOWS: WindowsSession = new WindowsSession(path.join(SystemInput.FOLDER, "windows.ps1"), SystemInput.FIRST_TIMEOUT);

  // Whether a test may end or minimize what other programs show, or keep a picture of the whole screen: only on a machine of GitHub's, which nobody
  // else uses. A self-hosted runner can be a person's computer.
  public static get isHosted(): boolean {
    return process.env["RUNNER_ENVIRONMENT"] === "github-hosted";
  }

  // Runs the system's script once without a press or a drag, so that none waits for its first start, and on a hosted Windows machine clears what its
  // first sign-in leaves over every window.
  public async prepareAsync(): Promise<void> {
    await this.runAsync([SystemInput.isHosted ? SystemInput.CLEAR : "ready"], SystemInput.FIRST_TIMEOUT);
  }

  public async pressAsync({ x, y }: ISystemPoint): Promise<void> {
    await this.sendAsync(`move,${x - 3},${y}`, `move,${x},${y}`, "down", "up");
  }

  // Waits on Windows until the point is over a window of the process, for a few seconds, and ends with the reason when it never is. A hosted machine
  // also clears what covers it there. It sends nothing to the app.
  public async clearWayAsync({ x, y }: ISystemPoint, processId: number): Promise<void> {
    await this.runAsync([`on,${processId},${x},${y}${SystemInput.isHosted ? `,${SystemInput.CLEAR}` : ""}`], SystemInput.LONG_TIMEOUT);
  }

  // Ends with the reason when, on Windows, a window of another process has the keyboard.
  public async expectFocusAsync(processId: number): Promise<void> {
    await this.sendAsync(`focus,${processId}`);
  }

  // Holds the button down from the one point to the other, on the way there too, as the system's own drags need. On Windows it presses only when the
  // mouse is at the point and over a window of the process. A call of its own lets the button go, so it never stays down when the way there fails; a
  // drag that didn't press sends none, since that would reach another program's window.
  public async dragAsync(from: ISystemPoint, to: ISystemPoint, processId: number): Promise<void> {
    const way = [0.1, 0.25, 0.5, 0.75, 1, 1].map(t => `move,${Math.round(from.x + (to.x - from.x) * t)},${Math.round(from.y + (to.y - from.y) * t)}`);
    try {
      await this.sendAsync(`move,${from.x},${from.y}`, `down,${processId},${from.x},${from.y}`, ...way);
    }
    catch (error: unknown) {
      if (!(error instanceof InputFailure) || error.mayHavePressed)
        await this.sendAsync("up").catch((later: unknown) => {
          throw new AggregateError([error, later], `${String(error)} The button didn't go up either.`);
        });
      throw error;
    }
    await this.sendAsync("up");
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

  // The name of the program or window in front, without the folder it is in.
  public readFrontAsync(): Promise<string> {
    return this.sendAsync("front");
  }

  public async takePictureAsync(file: string): Promise<void> {
    if (process.platform === "darwin")
      await promisify(execFile)("/usr/sbin/screencapture", ["-x", `${file}.png`], { timeout: SystemInput.LONG_TIMEOUT });
    else
      await this.runAsync(["shot"], SystemInput.LONG_TIMEOUT, file);
  }

  private sendAsync(...steps: readonly string[]): Promise<string> {
    return this.runAsync(steps, SystemInput.TIMEOUT);
  }

  private async runAsync(steps: readonly string[], timeout: number, ...files: readonly string[]): Promise<string> {
    const list = steps.join(" ");
    if (process.platform === "win32")
      return SystemInput.WINDOWS.runAsync(list, timeout, ...files);
    const run = promisify(execFile);
    const options = { timeout };
    const running = process.platform === "darwin"
      ? run("/usr/bin/osascript", ["-l", "JavaScript", path.join(SystemInput.FOLDER, "mac.js"), list], options)
      : run("python3", [path.join(SystemInput.FOLDER, "linux.py"), list, ...files], options);
    const { stdout } = await running.catch((error: unknown) => {
      throw InputFailure.of(error, timeout);
    });
    return stdout.trim();
  }
}
