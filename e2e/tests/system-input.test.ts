/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

import { SystemInput } from "../packaged/system-input.ts";

type Answer = (error: Error | null, output?: { readonly stdout: string; readonly stderr: string }) => void;

const { execFile } = vi.hoisted(() => ({ execFile: vi.fn() }));
vi.mock("node:child_process", () => ({ execFile }));

// The steps and the time limit of each script that ran.
const calls: (readonly [string, number])[] = [];

function answerWith(failureOf: (steps: string) => Error | null): void {
  execFile.mockImplementation((_file: string, parameters: readonly string[], { timeout }: { readonly timeout: number }, answer: Answer) => {
    const steps = parameters.at(-1) ?? "";
    calls.push([steps, timeout]);
    answer(failureOf(steps), { stdout: "", stderr: "" });
  });
}

describe("the system's input", () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it("starts its script once without any input, with more time than a press or a drag has", async () => {
    answerWith(() => null);

    await new SystemInput().prepareAsync();
    await new SystemInput().dragAsync({ x: 0, y: 0 }, { x: 100, y: 200 });

    expect(calls).toEqual([["ready", 90_000], ["move,0,0 down move,10,20 move,25,50 move,50,100 move,75,150 move,100,200 move,100,200", 30_000], ["up", 30_000]]);
  });

  it("lets the button go when a drag runs out of time, and names the limit and the step it had reached", async () => {
    answerWith(t => t.includes("down") ? Object.assign(new Error("Command failed"), { killed: true, stderr: "step compile\r\nstep move,0,0\r\nstep down\r\n" }) : null);

    await expect(new SystemInput().dragAsync({ x: 0, y: 0 }, { x: 1, y: 1 })).rejects.toThrow("The system's input didn't end within 30 seconds. Last step: down.");

    expect(calls.at(-1)).toEqual(["up", 30_000]);
  });

  it("says that the script never started when it named no step", async () => {
    answerWith(() => Object.assign(new Error("Command failed"), { killed: false, stderr: "not found" }));

    await expect(new SystemInput().enterAsync()).rejects.toThrow("The system's input failed. Last step: none, the script never started.");
  });
});
