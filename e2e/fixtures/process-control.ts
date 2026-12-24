/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync } from "node:fs";

export class ProcessControl {
  // Ends a program that a test started, and never, through 0 or a negative number, a process group.
  public static stop(processId: number): void {
    if (!Number.isSafeInteger(processId) || processId <= 1)
      throw new RangeError(`${processId} isn't the id of a program that a test started.`);
    process.kill(processId, "SIGKILL");
  }

  // Ends the program whose id a script wrote to the file, or none when the script ended before it wrote one.
  public static stopWritten(file: string): void {
    const text = existsSync(file) ? readFileSync(file, "utf8").trim() : "";
    if (text.length > 0)
      ProcessControl.stop(Number(text));
  }
}
