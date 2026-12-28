/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, execFile } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { type AppFault, PretendApp } from "../fixtures/pretend-app.ts";
import { AppProcess } from "../packaged/app-process.ts";
import { CheckSite } from "../packaged/check-site.ts";
import { PackageCheck } from "../packaged/package-check.ts";

// The check's pauses pass at once on a clock of their own, since the pretend app has told everything by the time an input returns.
const clock = vi.hoisted(() => ({ now: 0 }));
vi.mock("node:timers/promises", () => ({
  setTimeout: (time: number): Promise<void> => {
    clock.now += time;
    return new Promise(resolve => setImmediate(resolve));
  }
}));

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", async load => ({ ...await load<typeof import("node:child_process")>(), spawn }));

describe("the package check", () => {
  let site: CheckSite;

  beforeAll(async () => {
    site = await CheckSite.startAsync("rose.txt");
  });

  afterAll(async () => {
    await site.closeAsync();
  });

  it("serves its pages and its file, and nothing else", async () => {
    const page = await fetch(site.address("signin"));
    const file = await fetch(site.address("file"));
    const other = await fetch(site.address("toString"));

    expect([page.status, (await page.text()).includes("open('/account'")]).toEqual([200, true]);
    expect([await file.text(), file.headers.get("content-disposition")]).toEqual([CheckSite.FILE_TEXT, "attachment; filename=\"rose.txt\""]);
    expect(other.status).toBe(404);
  });

  it("hears what a page tells, also the second time a page shows", async () => {
    const told = site.told;
    for (const x of [1, 2])
      await fetch(site.address("tell"), { method: "POST", body: JSON.stringify({ page: "first", kind: "shown", x, y: 3 }) });

    expect([(await site.waitAsync("first", "shown", told)).x, (await site.waitAsync("first", "shown", told + 1)).x]).toEqual([1, 2]);
  });

  it("stops waiting for a page after the given time, with what the server was asked for", async () => {
    await expect(site.waitAsync("started", "shown", 0, 1)).rejects.toThrow("/started didn't tell \"shown\" within 0.001 s.");
  });

  it("refuses to install the app and to take the mouse on a person's machine", async () => {
    const { CI: _, ...environment } = process.env;
    const run = promisify(execFile)(process.execPath, [path.join(import.meta.dirname, "..", "packaged", "check-package.ts")], { env: environment });

    await expect(run).rejects.toThrow("only on a CI machine that is thrown away");
  });
});

describe("the steps of the package check", () => {
  const FILE: string = "rose.txt";
  let site: CheckSite;
  let home: string;

  beforeEach(async () => {
    clock.now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => clock.now);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    home = await mkdtemp(path.join(tmpdir(), "package-check-"));
    await mkdir(path.join(home, "Downloads"));
    vi.stubEnv("HOME", home);
    vi.stubEnv("USERPROFILE", home);
    site = await CheckSite.startAsync(FILE);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    await site.closeAsync();
    await rm(home, { recursive: true });
  });

  async function checkAsync(fault: AppFault | null): Promise<readonly [readonly string[], number]> {
    const app = new PretendApp(site, path.join(home, "Downloads"), FILE, fault);
    return [await new PackageCheck(app, site, app, FILE, home).runAsync(), app.addresses];
  }

  it("pass in an app that works, which gets each address once", async () => {
    expect(await checkAsync(null)).toEqual([[], 6]);
  });

  it("type the first address again only while the app hasn't asked for it", async () => {
    expect(await checkAsync("first keys are lost")).toEqual([[], 7]);
  });

  it("wait for the first load the app asks for, though its address was typed again meanwhile", async () => {
    expect(await checkAsync("first load is late")).toEqual([[], 7]);
  });

  it.each<[AppFault, readonly string[], number]>([
    ["first load never shows", ["the app starts"], 1],
    ["first load is late and never shows", ["the app starts"], 2],
    ["no keys arrive", ["the app starts"], 12],
    ["link replaces its tab", ["a link opens a new tab"], 6],
    ["pop-up stays in front", ["a sign-in in a pop-up reaches its page"], 6],
    ["ends with the last picture", ["a sign-in in a pop-up reaches its page"], 6]
  ])("fail when the %s", async (fault, failed, addresses) => {
    expect(await checkAsync(fault)).toEqual([failed, addresses]);
  });
});

describe("the end of the installed app", () => {
  beforeEach(() => {
    clock.now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => clock.now);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // An app that ends the given time after a signal, or never.
  function start(times: Partial<Record<NodeJS.Signals, number>>): { readonly app: AppProcess; readonly signals: string[] } {
    const signals: string[] = [];
    let ends = Infinity;
    const child = {
      on: vi.fn(),
      pid: 1,
      signalCode: null,
      get exitCode(): number | null {
        return clock.now >= ends ? 0 : null;
      },
      kill: (signal: NodeJS.Signals): boolean => {
        signals.push(signal);
        ends = Math.min(ends, clock.now + (times[signal] ?? Infinity));
        return true;
      }
    } satisfies Partial<ChildProcess>;
    spawn.mockReturnValue(child);
    const app = new AppProcess("app");
    app.start();
    return { app, signals };
  }

  it.each<[string, Partial<Record<NodeJS.Signals, number>>, readonly string[], number]>([
    ["at the first signal", { SIGTERM: 300 }, ["SIGTERM"], 300],
    ["only a while after it is killed", { SIGKILL: 9_000 }, ["SIGTERM", "SIGKILL"], 19_000]
  ])("is waited for when it comes %s", async (_name, times, signals, ended) => {
    const running = start(times);

    await running.app.stopAsync();

    expect([running.app.end, running.signals, clock.now]).toEqual(["it ended with 0", signals, ended]);
  });

  it("fails the check when it never comes", async () => {
    const running = start({});

    await expect(running.app.stopAsync()).rejects.toThrow("It still runs after it was killed.");
    expect([running.signals, clock.now]).toEqual([["SIGTERM", "SIGKILL"], 20_000]);
  });
});
