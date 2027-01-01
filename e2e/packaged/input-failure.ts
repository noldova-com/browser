/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Why a script of the system's input failed. Each script names a step on its error output before it takes it.
export class InputFailure extends Error {
  private static readonly STEP: string = "step ";
  // Before the reason why a script ended itself.
  private static readonly STOP: string = "stop ";
  private static readonly PRESS: string = "down";
  // Why the script ended itself, or null when it failed in another way.
  public readonly stop: string | null;
  // Whether the button may be down: the script came to the press, and didn't refuse it.
  public readonly mayHavePressed: boolean;

  private constructor(message: string, stop: string | null, mayHavePressed: boolean, cause: unknown) {
    super(message, { cause });
    this.stop = stop;
    this.mayHavePressed = mayHavePressed;
  }

  public static of(error: unknown, timeout: number): InputFailure {
    const isLate = error instanceof Error && "killed" in error && error.killed === true;
    const output = error instanceof Error && "stderr" in error ? String(error.stderr) : "";
    const read = (start: string): readonly string[] => output.split(/\r?\n/u).filter(t => t.startsWith(start)).map(t => t.slice(start.length));
    const steps = read(InputFailure.STEP);
    const stop = read(InputFailure.STOP).at(-1) ?? null;
    const press = steps.findIndex(t => t.split(",")[0] === InputFailure.PRESS);
    return new InputFailure(stop === null
      ? `The system's input ${isLate ? `didn't end within ${timeout / 1000} seconds` : "failed"}. Last step: ${steps.at(-1) ?? "none, the script never started"}.`
      : `The system's input stopped: ${stop}.`, stop, press >= 0 && (stop === null || press < steps.length - 1), error);
  }
}
