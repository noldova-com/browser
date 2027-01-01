/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
    expect(run("clear", { looks: NONE, front: TERMINAL })).toEqual([[], undefined]);
    const [acts, reason] = run("clear", { looks: NONE, front: PRIVACY_PAGE });
    expect([new Set(acts), reason]).toEqual([new Set(["end 11"]), "WWAHost stays in front"]);
  });

  it("names the program that has the keyboard instead of the app", () => {
    expect(run("focus,7", { looks: APP })).toEqual([[], undefined]);
    expect(run("focus,7", { looks: APP, front: TERMINAL })).toEqual([[], "a window of Terminal has the keyboard, not the app's"]);
    expect(run("focus,7", { looks: APP, front: NONE })).toEqual([[], "no window has the keyboard"]);
  });
});
