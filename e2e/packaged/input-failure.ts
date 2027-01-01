/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Why a script of the system's input failed. Each script names a step on its error output before it takes it.
export class InputFailure {
  private static readonly STEP: string = "step ";
  // Before the reason why a script ended itself.
  private static readonly STOP: string = "stop ";

  public static of(error: unknown, timeout: number): Error {
    const isLate = error instanceof Error && "killed" in error && error.killed === true;
    const output = error instanceof Error && "stderr" in error ? String(error.stderr) : "";
    const read = (start: string): string | undefined => output.split(/\r?\n/u).findLast(t => t.startsWith(start))?.slice(start.length);
    const reason = read(InputFailure.STOP);
    if (reason !== undefined)
      return new Error(`The system's input stopped: ${reason}.`, { cause: error });
    const step = read(InputFailure.STEP) ?? "none, the script never started";
    return new Error(`The system's input ${isLate ? `didn't end within ${timeout / 1000} seconds` : "failed"}. Last step: ${step}.`, { cause: error });
  }
}
