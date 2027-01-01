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

  public static of(error: unknown, timeout: number): Error {
    const isLate = error instanceof Error && "killed" in error && error.killed === true;
    const output = error instanceof Error && "stderr" in error ? String(error.stderr) : "";
    const step = output.split(/\r?\n/u).findLast(t => t.startsWith(InputFailure.STEP))?.slice(InputFailure.STEP.length) ?? "none, the script never started";
    return new Error(`The system's input ${isLate ? `didn't end within ${timeout / 1000} seconds` : "failed"}. Last step: ${step}.`, { cause: error });
  }
}
