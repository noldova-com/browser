/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { cp, mkdtemp, rm, watch } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { WindowsSession } from "../packaged/windows-session.ts";

interface IScreen {
  readonly looks: string;
  readonly front?: string;
  readonly moves?: string;
  readonly mouse?: string;
}

// The windows by the process that owns them, as the stand-in names them.
const APP = "7";
const PRIVACY_PAGE = "11";
const START_MENU = "12";
const TERMINAL = "13";
const NONE = "0";
const DRAG = "move,5,6 down,7,5,6 move,8,9";
const TIMEOUT = 60_000;

let folder = "";

// Ends once the file is in the folder. It watches from the call on.
async function untilFileAsync(name: string): Promise<void> {
  for await (const { filename } of watch(folder))
    if (filename === name)
      return;
}

// What the script did, and why it ended itself.
function run(steps: string, { looks, front = APP, moves = "9", mouse = "" }: IScreen): readonly [readonly string[], string | undefined] {
  const { stdout, stderr, status } = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(folder, "windows.ps1"), steps],
    { encoding: "utf8", env: { ...process.env, LOOKS: looks, FRONT: front, MOVES: moves, MOUSE: mouse }, timeout: TIMEOUT });
  const errors = stderr.split(/\r?\n/u).filter(t => t !== "" && !t.startsWith("step "));
  expect(errors.filter(t => !t.startsWith("stop ")), "The script failed in a way of its own.").toEqual([]);
  expect(status).toBe(errors.length === 0 ? 0 : 1);
  return [stdout.split(/\r?\n/u).filter(t => t !== ""), errors[0]?.slice("stop ".length)];
}

describe.runIf(process.platform === "win32")("the script of Windows' input", { timeout: TIMEOUT }, () => {
  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "windows-input-"));
    await cp(path.join(import.meta.dirname, "../packaged/input/windows.ps1"), path.join(folder, "windows.ps1"));
    await cp(path.join(import.meta.dirname, "windows-stand-in.ps1"), path.join(folder, "windows-system.ps1"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it("presses over the app's window", () => {
    expect(run(DRAG, { looks: APP })).toEqual([["press"], undefined]);
  });

  it.each<readonly [string, IScreen, string]>([
    ["another program's window", { looks: TERMINAL }, "the mouse is over a window of Terminal, not the app's"],
    ["no window that Windows names", { looks: NONE }, "Windows names no window where the mouse presses"],
    ["a program without a name", { looks: "99" }, "the mouse is over a window of an unknown program, not the app's"],
    ["a place the mouse isn't at", { looks: APP, mouse: "lost" }, "the mouse isn't where it should press"],
    ["a place the mouse never came to", { looks: APP, moves: "0" }, "the mouse didn't move"]
  ])("doesn't press over %s", (_name, screen, reason) => {
    expect(run(DRAG, screen)).toEqual([[], reason]);
  });

  it("doesn't press over a window that came after the way was clear", () => {
    expect(run(`on,7,5,6 ${DRAG}`, { looks: `${APP} ${TERMINAL}` })).toEqual([[], "the mouse is over a window of Terminal, not the app's"]);
  });

  it("says so when the mouse stops after the press", () => {
    expect(run(DRAG, { looks: APP, moves: "1" })).toEqual([["press"], "the mouse didn't move"]);
  });

  it("waits for the app's window and touches no other one, unless it is told to clear them", () => {
    expect(run("on,7,5,6", { looks: `${TERMINAL} ${APP}` })).toEqual([[], undefined]);
    expect(run("on,7,5,6", { looks: TERMINAL })).toEqual([[], "the mouse is over a window of Terminal, not the app's"]);
  });

  it("clears each window in its own way, and only that one", () => {
    expect(run("on,7,5,6,clear", { looks: `${PRIVACY_PAGE} ${NONE} ${TERMINAL} ${APP}` })).toEqual([["end 11", "minimize 13"], undefined]);
    expect(run("on,7,5,6,clear", { looks: `${START_MENU} ${APP}`, front: START_MENU })).toEqual([["key 27"], undefined]);
  });

  it("sends Escape to no other program than the Start menu", () => {
    expect(run("on,7,5,6,clear", { looks: START_MENU, front: TERMINAL })).toEqual([[], "the mouse is over a window of SearchHost, not the app's"]);
  });

  it("clears the first start's page before any window of the app is there, and leaves other programs", () => {
    expect(run("clear", { looks: NONE, front: TERMINAL })).toEqual([["no Linux offers"], undefined]);
    const [acts, reason] = run("clear", { looks: NONE, front: PRIVACY_PAGE });
    expect([new Set(acts), reason]).toEqual([new Set(["no Linux offers", "end 11"]), "WWAHost stays in front"]);
  });

  it.each([
    ["GitHub's own machine", "github-hosted", ["new wsl.exe", "set wsl.exe Debugger", "end wsl"]],
    ["a self-hosted runner", "self-hosted", []],
    ["a person's computer", "", []]
  ])("keeps Windows from offering its Linux on GitHub's own machines alone: %s", (_name, environment, acts) => {
    // The acts stand in for Windows' own before the real function can run, so it changes nothing here either.
    const standIn = "function New-Item { [Console]::WriteLine('new ' + (Split-Path $args[0] -Leaf)) }; function Set-ItemProperty { [Console]::WriteLine('set ' + (Split-Path $args[0] -Leaf) + ' ' + $args[1]) }; "
      + "function Get-Process { $args[0] }; function Stop-Process { [Console]::WriteLine('end ' + $input) }";
    const script = path.join(import.meta.dirname, "../packaged/input/windows-system.ps1").replaceAll("'", "''");
    const { stdout, stderr } = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", `${standIn}; . '${script}'; Stop-LinuxOffers`],
      { encoding: "utf8", env: { ...process.env, RUNNER_ENVIRONMENT: environment }, timeout: TIMEOUT });
    expect([stdout.split(/\r?\n/u).filter(t => t !== ""), stderr]).toEqual([acts, ""]);
  });

  it("takes call after call in one PowerShell, and starts another after a call that ends it", async () => {
    vi.stubEnv("LOOKS", `${APP} ${TERMINAL} ${APP}`);
    vi.stubEnv("FRONT", APP);
    vi.stubEnv("MOVES", "4");
    const session = new WindowsSession(path.join(folder, "windows.ps1"), TIMEOUT);
    try {
      expect(await session.runAsync("front", 1)).toBe("App");
      // The stand-in's second look is the one that refuses, and only a PowerShell that had the first look comes to it.
      await session.runAsync(DRAG, TIMEOUT);
      expect(await session.runAsync("front", TIMEOUT)).toBe("App");
      await expect(session.runAsync(DRAG, TIMEOUT)).rejects.toMatchObject({ message: "The system's input stopped: the mouse is over a window of Terminal, not the app's.", mayHavePressed: false });
      expect(await session.runAsync("front", TIMEOUT)).toBe("App");
      await session.runAsync(DRAG, TIMEOUT);
    }
    finally {
      session.close();
    }
  });

  it("ends a PowerShell whose call runs out of time, and names the step", async () => {
    vi.stubEnv("LOOKS", NONE);
    vi.stubEnv("MOUSE", "stuck");
    vi.stubEnv("STUCK", path.join(folder, "stuck"));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const session = new WindowsSession(path.join(folder, "windows.ps1"), TIMEOUT);
    try {
      await session.runAsync("ready", TIMEOUT);
      const stuck = untilFileAsync("stuck");
      const failure = expect(session.runAsync("move,1,1", 1000)).rejects.toThrow("The system's input didn't end within 1 seconds. Last step: move,1,1.");
      await stuck;
      vi.advanceTimersByTime(1000);
      await failure;
      expect(await session.runAsync("ready", TIMEOUT)).toBe("");
    }
    finally {
      session.close();
    }
  });

  it("gives each of two calls at once its own answer", async () => {
    vi.stubEnv("LOOKS", APP);
    vi.stubEnv("FRONT", APP);
    vi.stubEnv("MOVES", "9");
    const session = new WindowsSession(path.join(folder, "windows.ps1"), TIMEOUT);
    try {
      await session.runAsync("ready", TIMEOUT);
      expect(await Promise.all([session.runAsync("front", TIMEOUT), session.runAsync("ready", TIMEOUT)])).toEqual(["App", ""]);
    }
    finally {
      session.close();
    }
  });

  it("gives a call the time to start another PowerShell when the call before it, still running, ends the first", async () => {
    vi.stubEnv("LOOKS", TERMINAL);
    vi.stubEnv("FRONT", APP);
    vi.stubEnv("MOVES", "9");
    const session = new WindowsSession(path.join(folder, "windows.ps1"), TIMEOUT);
    try {
      await session.runAsync("ready", TIMEOUT);
      const [drag, front] = await Promise.allSettled([session.runAsync(DRAG, TIMEOUT), session.runAsync("front", 1)]);

      expect(drag).toMatchObject({ status: "rejected", reason: { stop: "the mouse is over a window of Terminal, not the app's", mayHavePressed: false } });
      expect(front).toEqual({ status: "fulfilled", value: "App" });
    }
    finally {
      session.close();
    }
  });

  it.each([
    ["a move", "move,1,1", "Windows refuses the mouse"],
    ["a picture", "shot", "GDI+"]
  ])("fails with what Windows says when it refuses %s", async (_name, step, reason) => {
    vi.stubEnv("LOOKS", APP);
    vi.stubEnv("MOUSE", "refused");
    const session = new WindowsSession(path.join(folder, "windows.ps1"), TIMEOUT);
    try {
      // A picture can't go to a folder that isn't there.
      await expect(session.runAsync(step, TIMEOUT, path.join(folder, "missing", "picture"))).rejects.toMatchObject({
        message: `The system's input failed. Last step: ${step}.`, cause: { message: expect.stringContaining(reason) }
      });
    }
    finally {
      session.close();
    }
  });

  it("names the program that has the keyboard instead of the app", () => {
    expect(run("focus,7", { looks: APP })).toEqual([[], undefined]);
    expect(run("focus,7", { looks: APP, front: TERMINAL })).toEqual([[], "a window of Terminal has the keyboard, not the app's"]);
    expect(run("focus,7", { looks: APP, front: NONE })).toEqual([[], "no window has the keyboard"]);
  });
});
