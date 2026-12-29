/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FakeModuleLog } from "@noldova/desktop.runtime/testing";
import { ModuleDeactivatedException } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { History } from "../../src/services/history.ts";
import { HistoryDatabase } from "../../src/services/history-database.ts";
import { KeptTabs } from "../../src/services/kept-tabs.ts";
import { writtenTo } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

describe("KeptTabs", () => {
  let folder: TemporaryFolder;
  let log: FakeModuleLog;
  let history: History;
  let surface: ScriptedViews;
  let keptTabs: KeptTabs;

  beforeEach(async () => {
    folder = await TemporaryFolder.createAsync();
    log = new FakeModuleLog();
    log.answer("write", () => undefined);
    history = new History(folder.path, () => true, () => undefined, () => undefined, () => undefined, log);
    surface = new ScriptedViews([]);
    keptTabs = new KeptTabs(surface.webViews, history, log);
  });

  afterEach(async () => {
    history[Symbol.dispose]();
    await folder[Symbol.asyncDispose]();
  });

  it("asks Noldova Desktop for nothing while nothing was removed", async () => {
    expect([await keptTabs.settleAsync(), surface.keptRemovals, writtenTo(log)]).toEqual([true, [], []]);
  });

  it("takes the removed sites out of the person's own tabs, each once and at most 100 in a call, and forgets them", async () => {
    for (let index: number = 0; index < 101; index++)
      await history.removeSiteAsync(`site-${index}.example`, false);
    await history.removeSiteAsync("site-100.example", false);

    expect([await keptTabs.settleAsync(), await keptTabs.settleAsync()]).toEqual([true, true]);

    expect(surface.keptRemovals.map(t => [t.profileKey, t.entries?.hosts?.length, t.entries?.addresses])).toEqual([["links", 100, []], ["links", 1, []]]);
    expect(await history.keptRemovalsAsync()).toEqual([]);
  });

  it("takes everything with one call when any removal was of everything", async () => {
    await history.removeSiteAsync("example.com", false);
    await history.clearAsync([]);

    expect([await keptTabs.settleAsync(), surface.keptRemovals]).toEqual([true, [{ profileKey: "links", entries: null }]]);
  });

  it("keeps the notes and says no when a call fails, also a later one, and repeats them all the next time", async () => {
    for (let index: number = 0; index < 101; index++)
      await history.removeSiteAsync(`site-${index}.example`, false);
    surface.removingKept = () => surface.keptRemovals.length === 2 ? Promise.reject(new Error("The disk is full.")) : Promise.resolve();
    const first: boolean = await keptTabs.settleAsync();
    const left: number = (await history.keptRemovalsAsync()).length;

    expect([first, left, await keptTabs.settleAsync(), surface.keptRemovals.length, await history.keptRemovalsAsync()]).toEqual([false, 101, true, 4, []]);
    expect(writtenTo(log)).toEqual([expect.stringContaining("The disk is full.")]);
  });

  it("keeps a removal made while Noldova Desktop answers for the next time, which waits for its turn", async () => {
    await history.removeSiteAsync("one.example", false);
    const { promise, resolve }: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const { promise: asked, resolve: ask }: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    surface.removingKept = () => {
      ask();
      return promise;
    };
    const first: Promise<boolean> = keptTabs.settleAsync();
    await asked;
    await history.removeSiteAsync("two.example", false);
    const second: Promise<boolean> = keptTabs.settleAsync();
    const before: number = surface.keptRemovals.length;
    resolve();

    expect([before, await first, await second, surface.keptRemovals.map(t => t.entries?.hosts)]).toEqual([1, true, true, [["one.example"], ["two.example"]]]);
  });

  it("says no without a line of its own when the history can't be opened or closed, or the app stops the module", async () => {
    const newer: HistoryDatabase = await HistoryDatabase.openAsync(folder.path, [...HistoryDatabase.migrations, { id: "newer", statements: ["CREATE TABLE newer (id INTEGER)"] }]);
    newer.close();
    const unopened: boolean = await keptTabs.settleAsync();
    const linesOfHistory: number = writtenTo(log).length;
    await history.clearAsync([]);
    surface.removingKept = () => Promise.reject(new ModuleDeactivatedException("browser"));
    const stopped: boolean = await keptTabs.settleAsync();
    history[Symbol.dispose]();

    expect([unopened, stopped, await keptTabs.settleAsync(), linesOfHistory, writtenTo(log).length]).toEqual([false, false, false, 1, 1]);
  });
});
