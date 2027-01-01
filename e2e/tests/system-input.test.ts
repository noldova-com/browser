/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InputFailure } from "../packaged/input-failure.ts";
import { SystemInput } from "../packaged/system-input.ts";

type Answer = (error: Error | null, output?: { readonly stdout: string; readonly stderr: string }) => void;

const { execFile } = vi.hoisted(() => ({ execFile: vi.fn() }));
vi.mock("node:child_process", () => ({ execFile }));
// On Windows one PowerShell takes every call; windows-input.test.ts runs the real one.
vi.mock("../packaged/windows-session.ts", () => ({
  WindowsSession: class {
    public runAsync(steps: string, timeout: number, file: string = ""): Promise<string> {
      return new Promise((resolve, reject) => {
        execFile("powershell.exe", ["windows.ps1", steps, file], { timeout }, (error: Error | null, output?: { readonly stdout: string }) => error === null ? resolve(output?.stdout ?? "") : reject(InputFailure.of(error, timeout)));
      });
    }
  }
}));

class ScriptCall {
  public readonly steps: string;
  public readonly timeout: number;

  public constructor(steps: string, timeout: number) {
    this.steps = steps;
    this.timeout = timeout;
  }
}

const calls: ScriptCall[] = [];

function answerWith(failureOf: (steps: string) => Error | null): void {
  execFile.mockImplementation((_file: string, parameters: readonly string[], { timeout }: { readonly timeout: number }, answer: Answer) => {
    const steps = parameters[parameters.findIndex(t => /\.(?:ps1|js|py)$/u.test(t)) + 1] ?? "";
    calls.push(new ScriptCall(steps, timeout));
    answer(failureOf(steps), { stdout: "", stderr: "" });
  });
}

describe("the system's input", () => {
  beforeEach(() => {
    calls.length = 0;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([["github-hosted", "clear", "on,7,0,0,clear"], ["self-hosted", "ready", "on,7,0,0"], ["another", "ready", "on,7,0,0"], [undefined, "ready", "on,7,0,0"]])(
    "clears other windows only on a hosted machine, whatever else the runner says: %s",
    async (environment, first, way) => {
      vi.stubEnv("GITHUB_ACTIONS", "true");
      vi.stubEnv("RUNNER_ENVIRONMENT", environment);
      answerWith(() => null);

      await new SystemInput().prepareAsync();
      await new SystemInput().clearWayAsync({ x: 0, y: 0 }, 7);

      expect(calls).toEqual([new ScriptCall(first, 90_000), new ScriptCall(way, 30_000)]);
    });

  it("presses only over a window of the process, and lets the button go in a call of its own", async () => {
    answerWith(() => null);

    await new SystemInput().expectFocusAsync(7);
    await new SystemInput().dragAsync({ x: 0, y: 0 }, { x: 100, y: 200 }, 7);

    expect(calls.map(t => t.steps)).toEqual(["focus,7", "move,0,0 down,7,0,0 move,10,20 move,25,50 move,50,100 move,75,150 move,100,200 move,100,200", "up"]);
  });

  it("lets the button go when a drag runs out of time, and names the limit and the step it had reached", async () => {
    answerWith(t => t.includes("down") ? Object.assign(new Error("Command failed"), { killed: true, stderr: "step compile\r\nstep move,0,0\r\nstep down,7,0,0\r\n" }) : null);

    await expect(new SystemInput().dragAsync({ x: 0, y: 0 }, { x: 1, y: 1 }, 7)).rejects.toThrow("The system's input didn't end within 15 seconds. Last step: down,7,0,0.");

    expect(calls.at(-1)).toEqual(new ScriptCall("up", 15_000));
  });

  it("keeps the drag's own error in front when the button can't go up either", async () => {
    answerWith(t => Object.assign(new Error("Command failed"), { killed: true, stderr: t === "up" ? "step compile\n" : "step compile\nstep down,7,0,0\n" }));

    const dragging = new SystemInput().dragAsync({ x: 0, y: 0 }, { x: 1, y: 1 }, 7);

    await expect(dragging).rejects.toThrow("The system's input didn't end within 15 seconds. Last step: down,7,0,0. The button didn't go up either.");
    await expect(dragging).rejects.toMatchObject({ errors: [{ message: "The system's input didn't end within 15 seconds. Last step: down,7,0,0." }, { message: "The system's input didn't end within 15 seconds. Last step: compile." }] });
  });

  it("says why its script refused the press, and lets no button go", async () => {
    answerWith(() => Object.assign(new Error("Command failed"), { killed: false, stderr: "step move,0,0\r\nstep down,7,0,0\r\nstop the mouse is over a window of Terminal, not the app's\r\n" }));

    await expect(new SystemInput().dragAsync({ x: 0, y: 0 }, { x: 1, y: 1 }, 7)).rejects.toThrow("The system's input stopped: the mouse is over a window of Terminal, not the app's.");

    expect(calls).toHaveLength(1);
  });

  it("lets the button go when its script ends itself after the press", async () => {
    answerWith(t => t.includes("down") ? Object.assign(new Error("Command failed"), { killed: false, stderr: "step down,7,0,0\r\nstep move,1,1\r\nstop the mouse didn't move\r\n" }) : null);

    await expect(new SystemInput().dragAsync({ x: 0, y: 0 }, { x: 1, y: 1 }, 7)).rejects.toThrow("The system's input stopped: the mouse didn't move.");

    expect(calls.at(-1)).toEqual(new ScriptCall("up", 15_000));
  });

  it.skipIf(process.platform === "darwin")("gives its script a picture's path whole, beside the steps", async () => {
    answerWith(() => null);

    await new SystemInput().takePictureAsync("/a folder, with both/seen");

    expect(execFile.mock.lastCall?.[1]).toEqual(expect.arrayContaining(["shot", "/a folder, with both/seen"]));
  });

  it("says that the script never started when it named no step", async () => {
    answerWith(() => Object.assign(new Error("Command failed"), { killed: false, stderr: "not found" }));

    await expect(new SystemInput().enterAsync()).rejects.toThrow("The system's input failed. Last step: none, the script never started.");
  });
});
