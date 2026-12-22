/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";

import { FilterLists } from "@noldova/browser.protocol";
import { WebViewResourceType } from "@noldova/desktop.protocol";
import { FakeModuleLog } from "@noldova/desktop.runtime/testing";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";

import { FilterText } from "../../src/models/filter-text.ts";
import { FilterTexts } from "../../src/models/filter-texts.ts";
import { Resources } from "../../src/resources.ts";
import { FilterCompilation } from "../../src/services/filter-compilation.ts";
import { FilterCompiler } from "../../src/services/filter-compiler.ts";
import { FilterStore } from "../../src/services/filter-store.ts";
import { FilterUpdates } from "../../src/services/filter-updates.ts";
import { writtenTo } from "../fixtures/desktop-fakes.fixture.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

class Bench implements AsyncDisposable {
  public readonly folder: TemporaryFolder;
  public readonly server: FilterServer;
  public readonly log: FakeModuleLog = new FakeModuleLog();
  public readonly states: FilterLists[] = [];
  public readonly store: FilterStore;
  public readonly updates: FilterUpdates;
  private readonly waits: Set<() => void> = new Set<() => void>();

  private constructor(folder: TemporaryFolder, server: FilterServer) {
    server.lists.set("/other.txt", "! Other\n||other.example^\n");
    this.folder = folder;
    this.server = server;
    this.store = new FilterStore(() => Promise.resolve(folder.path));
    this.updates = new FilterUpdates(server.twoDownloads(folder.path), this.store, this.log, () => {
      this.states.push(this.updates.state);
      for (const wait of this.waits)
        wait();
    });
  }

  public static async createAsync(): Promise<Bench> {
    return new Bench(await TemporaryFolder.createAsync(), await FilterServer.startAsync());
  }

  public blocks(host: string): boolean | undefined {
    return this.updates.engine?.blocks(`https://${host}/a.js`, WebViewResourceType.Script, "https://news.example/");
  }

  public async writeAsync(host: string, updatedAt: number, isWhole: boolean = true): Promise<void> {
    await this.store.writeAsync(FilterCompiler.compile(new FilterTexts([new FilterText(`||${host}^`)], FilterServer.scriptlets)), updatedAt, isWhole);
  }

  public untilAsync(isDone: () => boolean): Promise<void> {
    const { promise, resolve }: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const wait = (): void => {
      if (isDone())
        resolve();
    };
    this.waits.add(wait);
    wait();
    return promise;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.updates[Symbol.dispose]();
    await this.server[Symbol.asyncDispose]();
    await this.folder[Symbol.asyncDispose]();
  }
}

describe("FilterUpdates", () => {
  // Starting the thread that compiles takes half a second on a slow machine, most of it to load the engine's library, and a test may compile four times.
  // So the lists are compiled here instead, and FilterCompilation's own tests and the first one below start the real thread.
  beforeEach(() => void vi.spyOn(FilterCompilation, "runAsync").mockImplementation((texts, signal) => {
    signal.throwIfAborted();
    return Promise.resolve(FilterCompiler.compile(texts));
  }));

  afterEach(() => void vi.restoreAllMocks());

  it("downloads the lists when it is turned on with none stored, and tells each change", async () => {
    vi.mocked(FilterCompilation.runAsync).mockRestore();
    await using bench: Bench = await Bench.createAsync();

    await bench.updates.turnAsync(true, true);
    await bench.untilAsync(() => !Object.isNull(bench.updates.engine));

    expect([bench.blocks("ads.example"), bench.states.map(t => [t.isUpdating, Object.isNull(t.updatedAt), t.hasFailed]), bench.updates.state.titles])
      .toEqual([true, [[false, true, false], [true, true, false], [false, false, false]], ["Test", "Other"]]);
  });

  it("makes no request while it is off", async () => {
    await using bench: Bench = await Bench.createAsync();

    await bench.updates.turnAsync(false, true);

    expect([bench.updates.engine, bench.server.requests, bench.states]).toEqual([null, [], []]);
  });

  it("uses the stored lists at once, and downloads new ones only when a day has passed", async () => {
    await using bench: Bench = await Bench.createAsync();
    await bench.writeAsync("stored.example", Date.now());

    await bench.updates.turnAsync(true, true);

    expect([bench.blocks("stored.example"), bench.server.requests]).toEqual([true, []]);
  });

  it("replaces lists older than a day without a restart", async () => {
    await using bench: Bench = await Bench.createAsync();
    await bench.writeAsync("stored.example", Date.now() - Resources.filterUpdateMilliseconds - 1);

    await bench.updates.turnAsync(true, true);
    const before: boolean | undefined = bench.blocks("stored.example");
    await bench.untilAsync(() => bench.blocks("ads.example") === true);

    expect([before, bench.blocks("stored.example")]).toEqual([true, false]);
  });

  it("keeps the last good lists when an update fails, says so, and tries again", async () => {
    await using bench: Bench = await Bench.createAsync();
    await bench.writeAsync("stored.example", 1000);
    vi.spyOn(Resources, "filterRetryMilliseconds", "get").mockReturnValue(1);
    bench.server.list = "<!doctype html>";
    bench.server.lists.clear();

    await bench.updates.turnAsync(true, true);
    await bench.untilAsync(() => bench.updates.state.hasFailed);
    const failed: readonly unknown[] = [bench.blocks("stored.example"), bench.updates.state.updatedAt];
    bench.server.list = "! Title: Test\n||ads.example^\n";
    await bench.untilAsync(() => bench.blocks("ads.example") === true);

    expect([failed, bench.updates.state.hasFailed, writtenTo(bench.log).at(0)]).toEqual([
      [true, 1000], false, expect.stringContaining("The ad blocker's filter lists weren't updated, so the ones before stay: ")
    ]);
  });

  it("runs one update at a time, also while it is off", async () => {
    await using bench: Bench = await Bench.createAsync();

    const first: Promise<void> = bench.updates.updateAsync();
    const second: Promise<void> = bench.updates.updateAsync();
    await bench.updates.turnAsync(false, true);
    await first;

    expect([second === first, bench.server.requests.length, bench.blocks("ads.example")]).toEqual([true, 3, true]);
  });

  it("keeps what an update brought while the stored lists were being read, and leaves the next to the update that runs", async () => {
    await using bench: Bench = await Bench.createAsync();
    const { promise, resolve }: PromiseWithResolvers<null> = Promise.withResolvers<null>();
    vi.spyOn(bench.store, "readAsync").mockReturnValue(promise);

    const turning: Promise<void> = bench.updates.turnAsync(true, true);
    await bench.updates.updateAsync();
    const running: Promise<void> = bench.updates.updateAsync();
    resolve(null);
    await turning;
    const kept: boolean | undefined = bench.blocks("ads.example");
    await running;

    expect([kept, bench.server.requests.length]).toEqual([true, 5]);
  });

  it("logs a folder it can't read, and the update that can't store there fails and brings no lists", async () => {
    await using bench: Bench = await Bench.createAsync();
    await writeFile(path.join(bench.folder.path, "filters"), "");

    await bench.updates.turnAsync(true, true);
    await bench.untilAsync(() => bench.updates.state.hasFailed);

    expect([bench.updates.engine, writtenTo(bench.log)]).toEqual([null, [
      expect.stringContaining("The ad blocker's stored filter lists weren't read: "), expect.stringContaining("The ad blocker's filter lists weren't updated, so the ones before stay: ")
    ]]);
  });

  it("stops an update that runs when it is disposed, quietly", async () => {
    await using bench: Bench = await Bench.createAsync();

    const running: Promise<void> = bench.updates.updateAsync();
    bench.updates[Symbol.dispose]();
    await running;

    expect([bench.updates.engine, writtenTo(bench.log), bench.states.length]).toEqual([null, [], 1]);
  });

  it("keeps the engine in use and the good texts when no engine can be built from what was downloaded", async () => {
    await using bench: Bench = await Bench.createAsync();
    await bench.updates.updateAsync();
    bench.server.list = "! Title: Test\n||broken.example^\n";
    const building: MockInstance = vi.spyOn(FilterCompilation, "runAsync").mockRejectedValueOnce(new RangeError("no engine"));

    await bench.updates.updateAsync();
    const failed: readonly unknown[] = [bench.blocks("ads.example"), bench.updates.state.hasFailed];
    building.mockRestore();
    bench.server.status = 503;
    await bench.updates.updateAsync();

    expect([failed, bench.blocks("ads.example"), bench.blocks("broken.example")]).toEqual([[true, true], true, false]);
  });

  it("updates the other lists when one can't be reached, says so, and tries again within the hour, also after a restart", async () => {
    await using bench: Bench = await Bench.createAsync();
    bench.server.status = 503;

    await bench.updates.updateAsync();
    const missed: readonly unknown[] = [bench.blocks("other.example"), bench.blocks("ads.example"), bench.updates.state.hasFailed, Object.isNull(bench.updates.state.updatedAt)];
    bench.server.status = 200;
    await bench.writeAsync("stored.example", Date.now() - Resources.filterRetryMilliseconds - 1, false);
    const restarted: FilterUpdates = new FilterUpdates(bench.server.twoDownloads(bench.folder.path), bench.store, bench.log, () => undefined);
    await restarted.turnAsync(true, true);
    const before: boolean = restarted.state.hasFailed;
    await vi.waitFor(() => expect(restarted.state.hasFailed).toBe(false), { timeout: 10_000 });
    restarted[Symbol.dispose]();

    expect([missed, before, restarted.engine?.blocks("https://ads.example/a.js", WebViewResourceType.Script, "https://news.example/")]).toEqual([[true, false, true, false], true, true]);
    expect(writtenTo(bench.log)).toEqual([expect.stringMatching(/^Some of the ad blocker's filter lists weren't updated, .*list\.txt wasn't downloaded: the server answered 503/u)]);
  });

  it("blocks with the lists alone when the scriptlets can't be downloaded, says so, and gets them with an update within the hour, also after a restart", async () => {
    await using bench: Bench = await Bench.createAsync();
    bench.server.archiveStatus = 503;

    await bench.updates.updateAsync();
    const { hasFailed, lacksScriptlets }: FilterLists = bench.updates.state;
    const missing: readonly unknown[] = [bench.blocks("ads.example"), hasFailed, lacksScriptlets, bench.updates.engine?.hasScriptlets];
    vi.spyOn(Resources, "filterRetryMilliseconds", "get").mockReturnValue(1);
    bench.server.archiveStatus = 200;
    const got: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const states: boolean[] = [];
    const restarted: FilterUpdates = new FilterUpdates(bench.server.twoDownloads(bench.folder.path), bench.store, bench.log, () => {
      states.push(restarted.state.lacksScriptlets);
      if (restarted.engine?.hasScriptlets === true)
        got.resolve();
    });
    await restarted.turnAsync(true, true);
    await got.promise;
    restarted[Symbol.dispose]();

    expect([missing, states.at(0), states.at(-1)]).toEqual([[true, false, true, false], true, false]);
    expect(writtenTo(bench.log).at(0)).toMatch(/^The ad blocker's scriptlets weren't downloaded, so pages go without them until they are: .*scriptlets\.zip wasn't downloaded/u);
  });

  it("downloads no scriptlets while the person has them off, says nothing is missing, and gets them at once when they are turned on", async () => {
    await using bench: Bench = await Bench.createAsync();

    await bench.updates.turnAsync(true, false);
    await bench.untilAsync(() => !Object.isNull(bench.updates.engine));
    const off: readonly unknown[] = [bench.server.requests.toSorted(), bench.updates.engine?.hasScriptlets, bench.updates.state.lacksScriptlets];
    await bench.updates.turnAsync(true, true);
    const turned: boolean = bench.updates.state.lacksScriptlets;
    await bench.untilAsync(() => bench.updates.engine?.hasScriptlets === true);

    expect([off, turned, bench.server.requests.includes("/scriptlets.zip")]).toEqual([[["/list.txt", "/other.txt"], false, false], false, true]);
  });

  it("stops the scriptlets' download when the person turns them off, blocks with the lists at once, and gets them at once when they are turned on again", async () => {
    for (const isTurnedOnMeanwhile of [false, true]) {
      await using bench: Bench = await Bench.createAsync();
      bench.server.holdsArchive = true;
      await bench.updates.turnAsync(true, true);
      await bench.server.held;

      await bench.updates.turnAsync(true, false);
      bench.server.holdsArchive = false;
      if (!isTurnedOnMeanwhile) {
        await bench.untilAsync(() => !Object.isNull(bench.updates.engine) && !bench.updates.state.isUpdating);
        expect([bench.blocks("ads.example"), bench.updates.engine?.hasScriptlets, bench.updates.state.hasFailed, bench.updates.state.lacksScriptlets]).toEqual([true, false, false, false]);
      }
      await bench.updates.turnAsync(true, true);
      await bench.untilAsync(() => bench.updates.engine?.hasScriptlets === true);

      expect([bench.server.requests.filter(t => t === "/scriptlets.zip").length, writtenTo(bench.log)]).toEqual([2, []]);
    }
  });

  it("tries again at once, and then only after the wait, when the person turns the scriptlets off and on during a first update that brings no list", async () => {
    await using bench: Bench = await Bench.createAsync();
    const wait: number = 7_654_321;
    vi.spyOn(Resources, "filterRetryMilliseconds", "get").mockReturnValue(wait);
    const timers: MockInstance<typeof setTimeout> = vi.spyOn(globalThis, "setTimeout");
    const waits = (): number => timers.mock.calls.filter(t => t[1] === wait).length;
    bench.server.lists.clear();
    bench.server.status = 503;
    bench.server.holdsArchive = true;
    await bench.updates.turnAsync(true, true);
    await bench.server.held;

    bench.server.holdsArchive = false;
    await bench.updates.turnAsync(true, false);
    await bench.updates.turnAsync(true, true);
    await bench.untilAsync(() => writtenTo(bench.log).length === 1);
    const afterFirst: number = waits();
    await bench.untilAsync(() => writtenTo(bench.log).length === 2);

    expect([afterFirst, waits(), bench.updates.engine, bench.updates.state.hasFailed]).toEqual([0, 1, null, true]);
    expect(bench.server.requests.filter(t => t === "/scriptlets.zip").length).toBe(2);
  });

  it("still says that the scriptlets are missing when their archive arrives but no list does, and then needs no second download", async () => {
    await using bench: Bench = await Bench.createAsync();
    bench.server.archiveStatus = 503;
    await bench.updates.updateAsync();
    bench.server.archiveStatus = 200;
    const lists: ReadonlyMap<string, string> = new Map<string, string>(bench.server.lists);
    bench.server.lists.clear();
    bench.server.status = 503;

    await bench.updates.updateAsync();
    const { hasFailed, lacksScriptlets }: FilterLists = bench.updates.state;
    bench.server.status = 200;
    for (const [url, text] of lists)
      bench.server.lists.set(url, text);
    await bench.updates.updateAsync();

    expect([hasFailed, lacksScriptlets, bench.updates.state.hasFailed, bench.updates.state.lacksScriptlets]).toEqual([true, true, false, false]);
    expect(bench.server.requests.filter(t => t === "/scriptlets.zip").length).toBe(2);
  });

  it("no longer says that the scriptlets are missing once the person turns them off", async () => {
    await using bench: Bench = await Bench.createAsync();
    bench.server.archiveStatus = 503;
    await bench.updates.updateAsync();
    const told: number = bench.states.length;

    await bench.updates.turnAsync(false, false);

    expect(bench.states.slice(told - 1).map(t => t.lacksScriptlets)).toEqual([true, false]);
  });
});
