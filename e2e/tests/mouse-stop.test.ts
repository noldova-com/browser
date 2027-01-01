/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { MouseStop } from "../fixtures/mouse-stop.ts";
import { InputFailure } from "../packaged/input-failure.ts";

let folder = "";

function failureWith(stderr: string): InputFailure {
  return InputFailure.of(Object.assign(new Error("Command failed"), { stderr }), 30_000);
}

describe("what stopped the system's mouse", () => {
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "mouse-stop-"));
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it("is kept for the run's next worker, also in a folder that isn't there yet, and still fails its own test", async () => {
    const results = path.join(folder, "results");
    const failure = failureWith("step on,7,0,0\nstop the mouse is over a window of Terminal, not the app's\n");

    await expect(new MouseStop(results).watchAsync(() => Promise.reject(failure))).rejects.toBe(failure);

    await expect(new MouseStop(results).readAsync()).resolves.toBe("the mouse is over a window of Terminal, not the app's");
  });

  it("is also a call that ran out of time, as the next ones would", async () => {
    const failure = InputFailure.read(["step move,0,0"], true, 15_000, null);

    await expect(new MouseStop(folder).watchAsync(() => Promise.reject(failure))).rejects.toBe(failure);

    await expect(new MouseStop(folder).readAsync()).resolves.toBe("a call of the system's mouse ran out of time");
  });

  it.each([["a failure of the app", new Error("No window opened.")], ["a script that failed without a reason", failureWith("step move,0,0\n")]])("isn't %s, which stops no other test", async (_name, failure) => {
    await expect(new MouseStop(folder).watchAsync(() => Promise.reject(failure))).rejects.toBe(failure);

    await expect(new MouseStop(folder).readAsync()).resolves.toBeNull();
  });
});
