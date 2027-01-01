/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { InputFailure } from "../packaged/input-failure.ts";

// What stopped the system's mouse in this run, such as another program's window that stays in the way or a machine too slow for its calls, so that the drags after it don't each wait
// for the same. Playwright starts a new worker after a failed test, so a file keeps it, in the folder Playwright empties as a run starts.
export class MouseStop {
  private static readonly FILE: string = "mouse-stop.txt";
  private readonly folder: string;

  public constructor(folder: string) {
    this.folder = folder;
  }

  // The reason, or null while nothing stopped it.
  public async readAsync(): Promise<string | null> {
    return await readFile(path.join(this.folder, MouseStop.FILE), "utf8").catch((error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === "ENOENT")
        return null;
      throw error;
    });
  }

  // Keeps why the mouse stopped itself during the call, or that it ran out of time. Any other failure is the test's own and stops no other test.
  public async watchAsync(callAsync: () => Promise<void>): Promise<void> {
    try {
      await callAsync();
    }
    catch (error: unknown) {
      const reason = error instanceof InputFailure ? error.stop ?? (error.isLate ? "a call of the system's mouse ran out of time" : null) : null;
      if (reason !== null) {
        await mkdir(this.folder, { recursive: true });
        await writeFile(path.join(this.folder, MouseStop.FILE), reason);
      }
      throw error;
    }
  }
}
