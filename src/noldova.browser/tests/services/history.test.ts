/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { ClosedPage, HistoryRequest, type HistoryListing } from "@noldova/browser.protocol";
import { DatabaseDamagedException, EraseOutcome } from "@noldova/desktop.runtime";
import { FakeModuleLog } from "@noldova/desktop.runtime/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HistoryClosedException } from "../../src/exceptions/history-closed.exception.ts";
import { HistoryNotOpenedException } from "../../src/exceptions/history-not-opened.exception.ts";
import { ClosedTab } from "../../src/models/closed-tab.ts";
import type { KeptRemoval } from "../../src/models/kept-removal.ts";
import { StoredTabGroup } from "../../src/models/stored-tab-group.ts";
import { Visit } from "../../src/models/visit.ts";
import { Resources } from "../../src/resources.ts";
import { HistoryDatabase } from "../../src/services/history-database.ts";
import { HistoryStore } from "../../src/services/history-store.ts";
import { History } from "../../src/services/history.ts";
import { writtenTo } from "../fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "../fixtures/missing-part.error.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

function visit(url: string, visitedAt: number = Date.now()): Visit {
  const read: Visit | null = Visit.read(url, visitedAt);
  if (Object.isNull(read))
    throw new MissingPartError("visit");
  return read;
}

describe("History", () => {
  let folder: TemporaryFolder;
  let log: FakeModuleLog;
  let isSaving: boolean;
  let changes: number;
  let removals: number;
  let zoomChanges: number;
  let groupChanges: number;
  let history: History;

  function create(): History {
    return new History(folder.path, () => isSaving, isRemoval => {
      changes++;
      removals += isRemoval ? 1 : 0;
    }, () => {
      zoomChanges++;
    }, () => {
      groupChanges++;
    }, log);
  }

  async function urlsAsync(): Promise<readonly string[]> {
    const listing: HistoryListing = await history.listAsync(new HistoryRequest("", null));
    return listing.visits.map(t => t.url);
  }

  // Lets the time pass after which the file is written anew. The timers must be fake.
  async function passAsync(milliseconds: number = 1_000): Promise<void> {
    vi.advanceTimersByTime(milliseconds);
    await urlsAsync();
  }

  // Desktop's runtime writes to a new file in the background for a moment, so the file is opened again, as in an app that ran before.
  async function openAgainAsync(): Promise<void> {
    await urlsAsync();
    history[Symbol.dispose]();
    history = create();
  }

  async function openedAsync(): Promise<HistoryDatabase> {
    const opened = vi.spyOn(HistoryDatabase, "openAsync");
    await urlsAsync();
    const database: HistoryDatabase | undefined = await opened.mock.results[0]?.value;
    if (Object.isUndefined(database))
      throw new MissingPartError("database");
    return database;
  }

  function fakeTimers(): void {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  }

  async function holdsAsync(text: string): Promise<boolean> {
    const names: readonly string[] = (await readdir(folder.path)).filter(t => t !== "history.sqlite-shm");
    const files: readonly Buffer[] = await Promise.all(names.map(t => readFile(path.join(folder.path, t))));
    return files.some(t => t.includes(text));
  }

  // The history closes while a file that opened gets ready to save in the background.
  function closeWhileItSaves(): void {
    const openAsync = HistoryDatabase.openAsync.bind(HistoryDatabase);
    vi.spyOn(HistoryDatabase, "openAsync").mockImplementation(async (...args) => {
      const database: HistoryDatabase = await openAsync(...args);
      vi.spyOn(database.backgroundSaves, "readyAsync").mockImplementation(() => {
        history[Symbol.dispose]();
        return Promise.resolve();
      });
      return database;
    });
  }

  // As once Noldova Desktop has taken what was removed out of what it keeps of the open tabs, which the notes of it are for.
  async function settleAsync(): Promise<void> {
    await history.forgetKeptRemovalsAsync((await history.keptRemovalsAsync()).at(-1)?.id ?? 0);
  }

  beforeEach(async () => {
    folder = await TemporaryFolder.createAsync();
    log = new FakeModuleLog();
    log.answer("write", () => undefined);
    isSaving = true;
    changes = 0;
    removals = 0;
    zoomChanges = 0;
    groupChanges = 0;
    history = create();
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    history[Symbol.dispose]();
    await folder[Symbol.asyncDispose]();
  });

  function keepGroupAsync(name: string, keptAt: number, ...urls: readonly string[]): Promise<void> {
    const tabs: readonly ClosedTab[] = urls.map(t => new ClosedTab(new ClosedPage(t, t, "Tab", null), false, false, keptAt, null));
    return history.changeGroupsAsync(t => t.keep(new StoredTabGroup(null, name, name, "Green", tabs, keptAt)));
  }

  async function groupsAsync(): Promise<readonly string[]> {
    return (await history.changeGroupsAsync(t => t.list())).map(t => [t.name, ...t.tabs.map(u => u.page.url)].join(" "));
  }

  it("keeps a group that closes while nothing is saved in memory alone, beside those on the disk, until the history ends", async () => {
    await openAgainAsync();
    await keepGroupAsync("Saved", 1_000, "https://example.com/saved-one");
    isSaving = false;
    await keepGroupAsync("Quiet", 2_000, "https://example.com/quiet-one", "https://example.com/other");
    await keepGroupAsync("Brief", 2_000, "https://example.com/brief-one");
    const quiet: StoredTabGroup | null = await history.changeGroupsAsync(t => t.find("Quiet"));
    await history.changeGroupsAsync(t => t.remove("Quiet"));
    isSaving = true;
    await history.changeGroupsAsync(t => Object.isNull(quiet) ? undefined : t.keep(quiet));
    await history.changeGroupsAsync(t => t.removePage("https://example.com/other"));
    const listed: readonly string[] = await groupsAsync();
    const isOnDisk: readonly boolean[] = [await holdsAsync("saved-one"), await holdsAsync("quiet-one"), await holdsAsync("brief-one")];
    await history.clearSinceAsync(2_000, []);
    const cleared: readonly string[] = await groupsAsync();
    isSaving = false;
    await keepGroupAsync("Late", 3_000, "https://example.com/late-one");
    await openAgainAsync();

    expect(listed).toEqual(["Brief https://example.com/brief-one", "Quiet https://example.com/quiet-one", "Saved https://example.com/saved-one"]);
    expect(isOnDisk).toEqual([true, false, false]);
    expect([cleared, await groupsAsync()]).toEqual([["Saved https://example.com/saved-one"], ["Saved https://example.com/saved-one"]]);
  });

  it("tells once of a change to several groups of tabs, and changes none when the second write fails, until it is tried again", async () => {
    await keepGroupAsync("Garden", 1_000, "https://example.com/a", "https://example.com/b");
    await keepGroupAsync("Trip", 2_000, "https://example.com/b");
    const kept: number = groupChanges;
    const run = HistoryDatabase.prototype.run;
    const running = vi.spyOn(HistoryDatabase.prototype, "run").mockImplementation(function(this: HistoryDatabase, statement, ...values) {
      if (statement === Resources.writeTabGroupTabsStatement)
        throw new Error("disk I/O error");
      return run.call(this, statement, ...values);
    });
    await expect(history.changeGroupsAsync(t => t.removePage("https://example.com/b"))).rejects.toThrow("disk I/O error");
    const deletions: number = running.mock.calls.filter(([t]) => t === Resources.deleteTabGroupStatement).length;
    running.mockRestore();
    const refused: readonly unknown[] = [groupChanges, await groupsAsync()];
    await history.changeGroupsAsync(t => t.removePage("https://example.com/b"));

    expect([kept, deletions, refused]).toEqual([2, 1, [2, ["Trip https://example.com/b", "Garden https://example.com/a https://example.com/b"]]]);
    expect([groupChanges, await groupsAsync()]).toEqual([3, ["Garden https://example.com/a"]]);
  });

  it.each([["off", false], ["on", true]] as const)("writes no group that closes with saving %s when that changes before its turn", async (_name, isSavingFirst) => {
    await openAgainAsync();
    const database: HistoryDatabase = await openedAsync();
    const release = Promise.withResolvers<void>();
    vi.spyOn(database.backgroundSaves, "readyAsync").mockReturnValueOnce(release.promise);
    const listing: Promise<readonly string[]> = urlsAsync();
    isSaving = isSavingFirst;
    const keeping: Promise<void> = keepGroupAsync("Quiet", 1_000, "https://example.com/quiet-one");
    isSaving = !isSavingFirst;
    release.resolve();
    await Promise.all([listing, keeping]);

    expect([await groupsAsync(), await holdsAsync("quiet-one")]).toEqual([["Quiet https://example.com/quiet-one"], false]);
  });

  it("changes neither the groups in the file nor those in memory, nor the deleted ones, when a write fails, until it is tried again", async () => {
    const addTo = async (isSavingThen: boolean, name: string, keptAt: number, ...urls: readonly string[]): Promise<void> => {
      isSaving = isSavingThen;
      await keepGroupAsync(name, keptAt, ...urls);
    };
    const removeAsync = (): Promise<void> => history.changeGroupsAsync(t => t.removePage("https://example.com/b"));
    await addTo(true, "Saved", 1_000, "https://example.com/a", "https://example.com/b");
    await addTo(true, "Deleted", 1_500, "https://example.com/d");
    await addTo(false, "Quiet", 2_000, "https://example.com/b", "https://example.com/c");
    await addTo(false, "Brief", 3_000, "https://example.com/b");
    const before: readonly string[] = await groupsAsync();
    const run = HistoryDatabase.prototype.run;
    let failing: string = Resources.writeTabGroupTabsStatement;
    const running = vi.spyOn(HistoryDatabase.prototype, "run").mockImplementation(function(this: HistoryDatabase, statement, ...values) {
      const changed = run.call(this, statement, ...values);
      if (statement === failing)
        throw new Error("disk I/O error");
      return changed;
    });
    await expect(removeAsync()).rejects.toThrow("disk I/O error");
    const refused: (readonly string[])[] = [await groupsAsync()];
    failing = Resources.noteRemovalStatement;
    await expect(history.changeGroupsAsync(t => t.delete("Deleted"))).rejects.toThrow("disk I/O error");
    await history.changeGroupsAsync(t => t.restore("Deleted", 0));
    refused.push(await groupsAsync());
    await expect(history.changeGroupsAsync(t => {
      t.delete("Quiet");
      t.delete("Deleted");
    })).rejects.toThrow("disk I/O error");
    refused.push(await groupsAsync());
    await expect(history.changeGroupsAsync(t => {
      t.keep(new StoredTabGroup(null, "New", "New", "Green", [], 4_000));
      t.remove("Saved");
    })).rejects.toThrow("disk I/O error");
    refused.push(await groupsAsync());
    running.mockRestore();
    await removeAsync();
    const changed: readonly string[] = await groupsAsync();
    await history.changeGroupsAsync(t => t.delete("Deleted"));
    await history.changeGroupsAsync(t => t.restore("Deleted", 0));

    expect(refused).toEqual([before, before, before, before]);
    expect(changed).toEqual(["Quiet https://example.com/c", "Deleted https://example.com/d", "Saved https://example.com/a"]);
    expect(await groupsAsync()).toEqual(changed);
  });

  it("gives a deleted group back once the write that failed can be done", async () => {
    await keepGroupAsync("Garden", 1_000, "https://example.com/a");
    await history.changeGroupsAsync(t => t.delete("Garden"));
    const run = HistoryDatabase.prototype.run;
    const running = vi.spyOn(HistoryDatabase.prototype, "run").mockImplementation(function(this: HistoryDatabase, statement, ...values) {
      if (statement === Resources.addTabGroupStatement)
        throw new Error("disk I/O error");
      return run.call(this, statement, ...values);
    });
    await expect(history.changeGroupsAsync(t => t.restore("Garden", 0))).rejects.toThrow("disk I/O error");
    running.mockRestore();
    const refused: readonly string[] = await groupsAsync();
    await history.changeGroupsAsync(t => t.restore("Garden", 0));

    expect([refused, await groupsAsync()]).toEqual([[], ["Garden https://example.com/a"]]);
  });

  it("takes the page or site the person removes out of the groups, and what they clear", async () => {
    history.add(visit("https://example.com/a"), true);
    const [entry] = (await history.listAsync(new HistoryRequest("", null))).visits;
    await keepGroupAsync("Garden", 1_000, "https://example.com/a", "https://example.com/b", "https://other.example/");
    await history.removeAsync(entry?.id ?? 0);
    const left: (readonly string[])[] = [await groupsAsync()];
    await history.removeSiteAsync("other.example", false);
    left.push(await groupsAsync());
    await keepGroupAsync("Trip", 2_000, "https://example.com/c");
    await history.clearSinceAsync(2_000, []);
    left.push(await groupsAsync());
    await history.clearAsync([]);
    left.push(await groupsAsync());

    expect(left).toEqual([["Garden https://example.com/b https://other.example/"], ["Garden https://example.com/b"], ["Garden https://example.com/b"], []]);
  });

  it("deletes a group once it is as old as the entries it deletes", async () => {
    await openAgainAsync();
    fakeTimers();
    const now: number = Date.now();
    await keepGroupAsync("Old", now - Resources.keptHistoryMilliseconds - 60_000, "https://example.com/a");
    await keepGroupAsync("New", now - Resources.keptHistoryMilliseconds + 60_000, "https://example.com/b");
    await keepGroupAsync("Deleted", now - Resources.keptHistoryMilliseconds - 60_000, "https://example.com/c");
    await history.changeGroupsAsync(t => t.delete("Deleted"));

    history.start();
    await passAsync(10_000);
    await history.changeGroupsAsync(t => t.restore("Deleted", 0));

    expect(await groupsAsync()).toEqual(["New https://example.com/b"]);
  });

  it("holds no trace of a group that was cleared or opened, in the file or its log, a second later", async () => {
    await openAgainAsync();
    fakeTimers();
    await keepGroupAsync("Garden", 1_000, "https://example.com/secret-garden");
    await keepGroupAsync("Trip", 2_000, "https://example.com/secret-trip");
    const before: readonly boolean[] = [await holdsAsync("secret-garden"), await holdsAsync("secret-trip")];
    await history.changeGroupsAsync(t => t.remove("Trip"));
    await passAsync();
    const opened: readonly boolean[] = [await holdsAsync("secret-garden"), await holdsAsync("secret-trip")];
    await history.clearAsync([]);
    await passAsync();

    expect([before, opened]).toEqual([[true, true], [true, false]]);
    expect([await holdsAsync("secret-garden"), await holdsAsync("Garden")]).toEqual([false, false]);
  });

  it("saves visits in their turn, tells of each change without what it is, and has them after a restart", async () => {
    history.add(visit("https://example.com/a"), true);
    history.name(visit("https://example.com/a"), "Garden");
    history.name(visit("https://example.com/a"), "Garden");
    history.writeIcon("example.com", "data:image/png;base64,iVBORw0KGgo=");
    history.move(visit("https://example.com/a"), visit("https://example.com/b"));
    const urls: readonly string[] = await urlsAsync();
    history[Symbol.dispose]();
    history = create();

    expect([urls, await urlsAsync(), changes, writtenTo(log)]).toEqual([["https://example.com/b"], ["https://example.com/b"], 4, []]);
    expect((await history.suggestAsync("exam")).visits).toHaveLength(1);
  });

  it("saves nothing while the person has it off, also what waited for its turn as they turned it off", async () => {
    history.add(visit("https://example.com/a"));
    isSaving = false;
    history.add(visit("https://example.com/b"));

    expect([await urlsAsync(), changes]).toEqual([[], 0]);
  });

  it("leaves nothing of a removed entry, site or history in the file or its log", async () => {
    await openAgainAsync();
    for (let index: number = 0; index < 60; index++) {
      history.add(visit(`https://one.example/${index}`));
      history.add(visit(`https://two.example/${index}`));
      history.add(visit(`https://three.example/${index}`));
    }
    const listing: HistoryListing = await history.listAsync(new HistoryRequest("https://one.example/17", null));
    const wasThere: boolean = await holdsAsync("one.example/17");
    fakeTimers();
    await history.removeAsync(listing.visits[0]?.id ?? 0);
    await settleAsync();
    await passAsync();
    const afterEntry: boolean = await holdsAsync("one.example/17");
    await history.removeSiteAsync("two.example", false);
    await settleAsync();
    await passAsync();
    const afterSite: boolean = await holdsAsync("two.example");
    await history.clearAsync(["three.example"]);
    await settleAsync();
    await passAsync();

    expect([wasThere, afterEntry, afterSite, await holdsAsync("three.example/"), await holdsAsync("one.example")]).toEqual([true, false, false, false, false]);
    expect([await urlsAsync(), changes, removals, writtenTo(log)]).toEqual([[], 183, 3, []]);
  });

  it("lets the address field complete no site the person cleared, until they go there again", async () => {
    await history.removeSiteAsync("example.com", true);
    await history.clearAsync(["example.org"]);
    await history.removeSiteAsync("example.com", true);
    const cleared: readonly string[] = await history.completableAsync(["example.com", "example.org", "example.net"]);
    history.completeAgain("example.org");

    expect([cleared, await history.completableAsync(["example.com", "example.org"])]).toEqual([["example.net"], ["example.org"]]);
  });

  it("completes first the site the person went to most and lately, and last one the history doesn't hold", async () => {
    const now: number = Date.now();
    for (const [url, days] of [["https://seldom.example/", 0], ["https://often.example/", 0], ["https://often.example/", 1]] as const)
      history.add(visit(url, now - days * 86_400_000));

    expect([await history.completableAsync(["unknown.example", "seldom.example", "often.example"]), await history.visitedHostsAsync()])
      .toEqual([["often.example", "seldom.example", "unknown.example"], ["often.example", "seldom.example"]]);
  });

  it("starts over with a damaged file, as it opens and later, and keeps nothing of it", async () => {
    await writeFile(path.join(folder.path, "history.sqlite"), "no database ".repeat(1_000));
    history.add(visit("https://example.com/a"));
    const opened: readonly string[] = await urlsAsync();
    vi.spyOn(HistoryStore.prototype, "list").mockImplementationOnce(() => {
      throw Object.assign(new Error("database disk image is malformed"), { errcode: 11 });
    });

    expect([opened, await urlsAsync(), await holdsAsync("no database")]).toEqual([["https://example.com/a"], [], false]);
    expect(writtenTo(log)).toEqual([expect.stringMatching(/^The browsing history's file was damaged, so it was deleted/u), expect.stringContaining("malformed")]);
  });

  it("leaves a newer version's file alone and is off, completes nothing, and says so once, until the person clears it", async () => {
    const newer: HistoryDatabase = await HistoryDatabase.openAsync(folder.path, [...HistoryDatabase.migrations, { id: "newer", statements: ["CREATE TABLE newer (id INTEGER)"] }]);
    new HistoryStore(newer).add(visit("https://example.com/a"));
    newer.close();
    history.add(visit("https://example.com/b"));

    await expect(urlsAsync()).rejects.toThrow(HistoryNotOpenedException);
    expect([await history.completableAsync(["example.com"]), await history.visitedHostsAsync(), await holdsAsync("example.com/a"), writtenTo(log).length]).toEqual([[], [], true, 1]);
    await history.clearAsync([]);
    history.add(visit("https://example.com/c"));
    expect([await urlsAsync(), await holdsAsync("example.com/a")]).toEqual([["https://example.com/c"], false]);
  });

  it("clears since a time and publishes it, and fails without touching a file it can't open", async () => {
    const now: number = Date.now();
    history.add(visit("https://example.com/new", now));
    history.add(visit("https://example.com/old", now - 172_800_000));
    await urlsAsync();
    const before: number = changes;
    await history.clearSinceAsync(now - 3_600_000, []);
    const left: readonly unknown[] = [await urlsAsync(), changes - before];
    history[Symbol.dispose]();
    const newer: HistoryDatabase = await HistoryDatabase.openAsync(folder.path, [...HistoryDatabase.migrations, { id: "newer", statements: ["CREATE TABLE newer (id INTEGER)"] }]);
    newer.close();
    history = create();

    expect(left).toEqual([["https://example.com/old"], 1]);
    await expect(history.clearSinceAsync(0, [])).rejects.toThrow(HistoryNotOpenedException);
    expect(await holdsAsync("example.com/old")).toBe(true);
  });

  it("remembers a site's zoom in its workspace after a restart, tells of each change, and leaves nothing of a forgotten one in the file", async () => {
    history.rememberZoom("links", "forgotten.example", 1.25);
    history.rememberZoom("links", "example.com", 0.5);
    history.rememberZoom("workspace-1", "example.com", 2);
    await openAgainAsync();
    const kept: readonly unknown[] = [await history.readZoomsAsync("links"), await history.readZoomsAsync("workspace-1"), zoomChanges, changes, await holdsAsync("forgotten.example")];
    fakeTimers();
    history.forgetZoom("links", "forgotten.example");
    history.forgetZoom("links", "never.example");
    await passAsync();
    await passAsync();

    expect(kept).toEqual([new Map([["forgotten.example", 1.25], ["example.com", 0.5]]), new Map([["example.com", 2]]), 3, 0, true]);
    expect([await history.readZoomsAsync("links"), zoomChanges, await holdsAsync("forgotten.example")]).toEqual([new Map([["example.com", 0.5]]), 4, false]);
  });

  it("remembers and gives no zoom while the person has saving off, and forgets one all the same", async () => {
    history.rememberZoom("links", "example.com", 1.25);
    history.rememberZoom("links", "example.org", 1.5);
    await urlsAsync();
    history.rememberZoom("links", "late.example", 2);
    isSaving = false;
    history.rememberZoom("links", "off.example", 2);
    history.forgetZoom("links", "example.com");
    const off: ReadonlyMap<string, number> | null = await history.readZoomsAsync("links");
    await urlsAsync();
    isSaving = true;

    expect([off, await history.readZoomsAsync("links")]).toEqual([null, new Map([["example.org", 1.5]])]);
  });

  it("clears one workspace's zooms, and tells of it only when there were any", async () => {
    history.rememberZoom("links", "example.com", 1.25);
    history.rememberZoom("workspace-1", "removed.example", 2);
    await openAgainAsync();
    await urlsAsync();
    fakeTimers();
    const told: number = zoomChanges;
    for (const profileKey of ["workspace-1", "workspace-1", "workspace-2"])
      await history.clearZoomsAsync(profileKey);
    await passAsync();

    expect([await history.readZoomsAsync("links"), await history.readZoomsAsync("workspace-1"), zoomChanges - told, await holdsAsync("removed.example")])
      .toEqual([new Map([["example.com", 1.25]]), new Map(), 1, false]);
  });

  it("says that no zoom can be kept while the file can't be opened, until the person clears the history", async () => {
    vi.spyOn(HistoryDatabase, "openAsync").mockRejectedValueOnce(new Error("The file is newer."));
    history.rememberZoom("links", "example.com", 1.25);
    const none: unknown[] = [await history.readZoomsAsync("links"), await history.readZoomsAsync("links"), zoomChanges];

    await history.clearAsync([]);

    expect([none, await history.readZoomsAsync("links"), zoomChanges]).toEqual([[null, null, 1], new Map(), 2]);
  });

  it("says that no zoom can be kept once one wasn't saved, and tells the windows to read them again after the next change that is", async () => {
    history.rememberZoom("links", "example.com", 1.25);
    await urlsAsync();
    const write = vi.spyOn(HistoryStore.prototype, "writeZoom").mockImplementation(() => {
      throw Object.assign(new Error("database or disk is full"), { errcode: 13 });
    });
    history.rememberZoom("links", "example.com", 2);
    const lost: unknown[] = [await history.readZoomsAsync("links"), zoomChanges];
    write.mockRestore();
    history.add(visit("https://example.com/a"));
    history.add(visit("https://example.com/b"));
    await urlsAsync();

    expect([lost, await history.readZoomsAsync("links"), zoomChanges]).toEqual([[null, 2], new Map([["example.com", 1.25]]), 3]);
    expect(writtenTo(log)).toEqual(["A change of the browsing history wasn't saved: Error: database or disk is full"]);
  });

  it("has the zooms again once the person clears a workspace's, or by itself within a minute, and tells the windows", async () => {
    history.rememberZoom("links", "example.com", 1.25);
    history.rememberZoom("workspace-1", "example.com", 2);
    await openAgainAsync();
    await urlsAsync();
    fakeTimers();
    vi.spyOn(HistoryStore.prototype, "writeZoom").mockImplementation(() => {
      throw Object.assign(new Error("database or disk is full"), { errcode: 13 });
    });
    history.rememberZoom("workspace-1", "example.com", 3);
    history.forgetZoom("links", "never.example");
    await history.clearZoomsAsync("workspace-2");
    const first: unknown[] = [await history.readZoomsAsync("links"), zoomChanges];
    await history.clearZoomsAsync("workspace-1");
    const cleared: unknown[] = [await history.readZoomsAsync("links"), await history.readZoomsAsync("workspace-1"), zoomChanges];
    history.rememberZoom("workspace-1", "example.com", 3);
    const second: unknown[] = [await history.readZoomsAsync("links"), zoomChanges];
    await passAsync(60_000);

    expect([first, cleared, second]).toEqual([[null, 3], [new Map([["example.com", 1.25]]), new Map(), 4], [null, 5]]);
    expect([await history.readZoomsAsync("links"), zoomChanges]).toEqual([new Map([["example.com", 1.25]]), 6]);
  });

  it("tells the windows once of a zoom, a reset or a clean-up that is saved right after a zoom wasn't", async () => {
    history.rememberZoom("links", "example.com", 1.25);
    history.add(visit("https://old.example/", Date.now() - Resources.keptHistoryMilliseconds - 1_000));
    await openAgainAsync();
    fakeTimers();
    history.start();
    await urlsAsync();
    const write = vi.spyOn(HistoryStore.prototype, "writeZoom");
    const full = (): never => {
      throw Object.assign(new Error("database or disk is full"), { errcode: 13 });
    };
    const told: number[] = [zoomChanges];
    write.mockImplementationOnce(full);
    history.rememberZoom("links", "example.com", 2);
    history.rememberZoom("links", "example.com", 3);
    await urlsAsync();
    told.push(zoomChanges);
    write.mockImplementationOnce(full);
    history.rememberZoom("links", "example.com", 2);
    history.forgetZoom("links", "example.com");
    await urlsAsync();
    told.push(zoomChanges);
    await passAsync();
    write.mockImplementationOnce(full);
    history.rememberZoom("links", "example.com", 2);
    await passAsync(Resources.firstCleanMilliseconds - 1_000);
    told.push(zoomChanges);

    expect([told, await urlsAsync(), await history.readZoomsAsync("links")]).toEqual([[1, 3, 5, 7], [], new Map()]);
  });

  it("saves no visit whose page the person removed while it waited for its turn, and tells of no change", async () => {
    let isDropped: boolean = false;
    history.add(visit("https://example.com/a"), true);
    await urlsAsync();
    const before: number = changes;
    history.add(visit("https://example.com/b"), true, () => isDropped);
    history.move(visit("https://example.com/a"), visit("https://example.com/c"), () => isDropped);
    isDropped = true;

    expect([await urlsAsync(), changes - before]).toEqual([["https://example.com/a"], 0]);
  });

  it("has no zooms again from a page that went on without changing an entry", async () => {
    history.rememberZoom("links", "example.com", 1.25);
    history.add(visit("https://example.com/own"));
    await openAgainAsync();
    vi.spyOn(HistoryStore.prototype, "writeZoom").mockImplementationOnce(() => {
      throw Object.assign(new Error("database or disk is full"), { errcode: 13 });
    });
    history.rememberZoom("links", "example.com", 2);
    await urlsAsync();
    const before: readonly number[] = [changes, zoomChanges];
    history.move(visit("https://example.com/own"), visit("https://example.com/next"));
    history.move(visit("https://example.com/removed"), visit("https://example.com/next"));
    const unmoved: unknown[] = [await urlsAsync(), await history.readZoomsAsync("links"), [changes, zoomChanges]];
    history.add(visit("https://example.com/page"), true);
    await urlsAsync();

    expect(unmoved).toEqual([["https://example.com/own"], null, before]);
    expect(await history.readZoomsAsync("links")).toEqual(new Map([["example.com", 1.25]]));
  });

  it("tries each minute whether the file takes a change again, and while it doesn't, says so once and leaves the zooms as they are", async () => {
    history.rememberZoom("links", "example.com", 1.25);
    await openAgainAsync();
    await urlsAsync();
    fakeTimers();
    const fail = (): never => {
      throw Object.assign(new Error("database or disk is full"), { errcode: 13 });
    };
    vi.spyOn(HistoryStore.prototype, "writeZoom").mockImplementation(fail);
    const note = vi.spyOn(HistoryStore.prototype, "noteRemoval").mockImplementation(fail);
    history.rememberZoom("links", "example.com", 2);
    await urlsAsync();
    await passAsync(60_000);
    await passAsync(60_000);
    const full: unknown[] = [await history.readZoomsAsync("links"), zoomChanges, note.mock.calls.length, writtenTo(log).length];
    note.mockRestore();
    await passAsync(60_000);

    expect([full, await history.readZoomsAsync("links"), zoomChanges]).toEqual([[null, 2, 2, 1], new Map([["example.com", 1.25]]), 3]);
  });

  it("starts over with a file that proves damaged as it tries whether it takes a change", async () => {
    history.rememberZoom("links", "example.com", 1.25);
    await openAgainAsync();
    await urlsAsync();
    fakeTimers();
    vi.spyOn(HistoryStore.prototype, "writeZoom").mockImplementationOnce(() => {
      throw Object.assign(new Error("database or disk is full"), { errcode: 13 });
    });
    vi.spyOn(HistoryStore.prototype, "noteRemoval").mockImplementationOnce(() => {
      throw new DatabaseDamagedException("Browsing history", "history.sqlite", 11, "damaged");
    });
    history.rememberZoom("links", "example.com", 2);
    await urlsAsync();
    await passAsync(60_000);

    expect(await history.readZoomsAsync("links")).toEqual(new Map());
  });

  it("tries nothing by itself with a file that never opened, and leaves it alone", async () => {
    fakeTimers();
    const open = vi.spyOn(HistoryDatabase, "openAsync").mockRejectedValue(new Error("The file is newer."));
    const remove = vi.spyOn(HistoryDatabase, "deleteAsync");
    const zooms: ReadonlyMap<string, number> | null = await history.readZoomsAsync("links");

    expect([zooms, vi.getTimerCount(), open.mock.calls.length, remove.mock.calls.length]).toEqual([null, 0, 1, 0]);
  });

  it("writes the file anew without a zoom that was one too many, and without one of no entry that got too old, which it tells of", async () => {
    history.rememberZoom("links", "removed.example", 1.25);
    await openAgainAsync();
    await urlsAsync();
    fakeTimers();
    vi.spyOn(Resources, "maximumSiteZooms", "get").mockReturnValue(1);
    history.rememberZoom("links", "example.com", 2);
    await passAsync();
    await passAsync();
    const isLeft: boolean = await holdsAsync("removed.example");
    const told: number = zoomChanges;
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 91 * 24 * 60 * 60 * 1_000);
    history.start();
    await passAsync(10_000);

    expect([isLeft, await holdsAsync("example.com"), await history.readZoomsAsync("links"), zoomChanges - told]).toEqual([false, false, new Map(), 1]);
  });

  it("reads no zoom once it closed", async () => {
    history[Symbol.dispose]();

    await expect(history.readZoomsAsync("links")).rejects.toThrow(HistoryClosedException);
  });

  it("cleans soon after the start and once a day", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const clean = vi.spyOn(HistoryStore.prototype, "clean").mockReturnValueOnce(true).mockReturnValue(false);
    history.start();
    vi.advanceTimersByTime(9_999);
    const early: number = clean.mock.calls.length;
    vi.advanceTimersByTime(1);
    await urlsAsync();
    const first: number = clean.mock.calls.length;
    vi.advanceTimersByTime(24 * 60 * 60 * 1_000);
    await urlsAsync();

    expect([early, first, clean.mock.calls.length, changes, removals]).toEqual([0, 1, 2, 1, 1]);
  });

  // SQLite overwrites the row it deletes, but not what it left behind as it moved rows between pages, which takes many rows of mixed length, as these are.
  it("leaves nothing of a removed site among thousands of entries of mixed length", async () => {
    const filled: HistoryDatabase = await HistoryDatabase.openAsync(folder.path);
    const store: HistoryStore = new HistoryStore(filled);
    let seed: number = 4;
    const next = (limit: number): number => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % limit;
    };
    filled.transaction(() => {
      for (let index: number = 0; index < 3_000; index++) {
        const length: number = next(10) === 0 ? next(1_500) : next(60);
        const page: Visit = visit(`https://${next(10) === 0 ? "removed" : `kept${next(40)}`}.example/${next(100_000)}/${"p".repeat(length)}`);
        store.add(page);
        store.name(page, "t".repeat(next(80)));
      }
    });
    filled.close();
    await urlsAsync();
    fakeTimers();

    await history.removeSiteAsync("removed.example", false);
    await settleAsync();
    await passAsync();

    expect([await holdsAsync("removed.example"), await holdsAsync("kept1.example")]).toEqual([false, true]);
  });

  it("writes the file anew once for removals close together, and not after a clean-up that removed nothing", async () => {
    await openAgainAsync();
    for (const name of ["a", "b", "c"])
      history.add(visit(`https://example.com/${name}`));
    await urlsAsync();
    fakeTimers();
    const erase = vi.spyOn(HistoryDatabase.prototype, "eraseAsync").mockResolvedValue(EraseOutcome.Erased);
    for (const id of [1, 2]) {
      await history.removeAsync(id);
      await passAsync(999);
    }
    const early: number = erase.mock.calls.length;
    await passAsync(1);
    const once: number = erase.mock.calls.length;
    history.start();
    await passAsync(10_000);

    expect([early, once, erase.mock.calls.length]).toEqual([0, 1, 1]);
  });

  it("leaves nothing of an entry that got too old in the file or its log once it is cleaned away", async () => {
    const filled: HistoryDatabase = await HistoryDatabase.openAsync(folder.path);
    const store: HistoryStore = new HistoryStore(filled);
    store.add(visit("https://expired.example/", Date.now() - 91 * 24 * 60 * 60 * 1_000));
    store.add(visit("https://kept.example/"));
    filled.close();
    const isHeld: boolean = await holdsAsync("expired.example");
    fakeTimers();
    history.start();
    await passAsync(10_000);

    expect([isHeld, await holdsAsync("expired.example"), await urlsAsync(), writtenTo(log)]).toEqual([true, false, ["https://kept.example/"], []]);
  });

  it("says so when another reader keeps the file busy, and what was removed is gone after the next try", async () => {
    history.add(visit("https://removed.example/"));
    await openAgainAsync();
    await urlsAsync();
    using reader: DatabaseSync = new DatabaseSync(path.join(folder.path, "history.sqlite"));
    reader.exec("BEGIN");
    reader.prepare("SELECT count(*) FROM visits").get();
    fakeTimers();
    await history.removeSiteAsync("removed.example", false);
    await settleAsync();
    await passAsync();
    const early: readonly unknown[] = [await urlsAsync(), writtenTo(log).length, await holdsAsync("removed.example")];
    reader.exec("COMMIT");
    await passAsync(60_000);

    expect([early, writtenTo(log), await holdsAsync("removed.example")]).toEqual([[[], 1, true], [expect.stringContaining(EraseOutcome.LogKept)], false]);
  });

  it("overwrites a removal soon after the next start when the app quit before it could", async () => {
    history.add(visit("https://removed.example/"));
    await openAgainAsync();
    fakeTimers();
    const erase = vi.spyOn(HistoryDatabase.prototype, "eraseAsync").mockResolvedValueOnce(EraseOutcome.TooLittleSpace);
    const told: number = changes;
    await history.removeSiteAsync("removed.example", false);
    await settleAsync();
    await passAsync();
    const failed: readonly unknown[] = [await urlsAsync(), changes - told, writtenTo(log)];
    for (const quit of [1, 2]) {
      history[Symbol.dispose]();
      history = create();
      history.start();
      await passAsync(quit === 1 ? 9_999 : 10_000);
    }
    const next: number = erase.mock.calls.length;
    await passAsync(24 * 60 * 60 * 1_000);

    expect(failed).toEqual([[], 1, [expect.stringContaining(EraseOutcome.TooLittleSpace)]]);
    expect([next, erase.mock.calls.length, await holdsAsync("removed.example")]).toEqual([2, 2, false]);
  });

  it("takes away soon after the start what a crash left of a file written anew, also while the person has saving off", async () => {
    await openAgainAsync();
    const left: string = path.join(folder.path, "history.sqlite-rewrite");
    await mkdir(left);
    await writeFile(path.join(left, "etilqs_1"), "https://kept.example/");
    isSaving = false;
    fakeTimers();
    const clean = vi.spyOn(HistoryStore.prototype, "clean");
    history.start();
    await passAsync(10_000);

    expect([clean.mock.calls.length, (await readdir(folder.path)).includes("history.sqlite-rewrite")]).toEqual([1, false]);
  });

  it("opens the file anew after a failure its background saves can't recover from, and what was removed is gone after the next try", async () => {
    history.add(visit("https://removed.example/"));
    history.add(visit("https://example.com/b"));
    const database: HistoryDatabase = await openedAsync();
    fakeTimers();
    vi.spyOn(database.backgroundSaves, "eraseDeletedAsync").mockResolvedValue(EraseOutcome.Failed);
    await history.removeSiteAsync("removed.example", false);
    await settleAsync();
    const erase = vi.spyOn(HistoryDatabase.prototype, "eraseAsync");
    for (const milliseconds of [1_000, 60_000, 60_000])
      await passAsync(milliseconds);

    expect([erase.mock.calls.length, await holdsAsync("removed.example"), await urlsAsync()]).toEqual([2, false, ["https://example.com/b"]]);
    expect(writtenTo(log)).toEqual([expect.stringContaining(EraseOutcome.Failed)]);
  });

  it("tries again each minute when the file can't be opened anew either, says so once, and has the history again once it opens", async () => {
    history.add(visit("https://removed.example/"));
    history.add(visit("https://example.com/b"));
    const database: HistoryDatabase = await openedAsync();
    fakeTimers();
    vi.spyOn(database.backgroundSaves, "eraseDeletedAsync").mockResolvedValue(EraseOutcome.Failed);
    const erase = vi.spyOn(HistoryDatabase.prototype, "eraseAsync");
    const open = vi.spyOn(HistoryDatabase, "openAsync").mockRejectedValue(new Error("database or disk is full"));
    await history.removeSiteAsync("removed.example", false);
    await settleAsync();
    for (const milliseconds of [1_000, 60_000])
      await expect(passAsync(milliseconds)).rejects.toThrow(HistoryNotOpenedException);
    open.mockRestore();
    await passAsync(60_000);

    expect([erase.mock.calls.length, await holdsAsync("removed.example"), await urlsAsync()]).toEqual([2, false, ["https://example.com/b"]]);
    expect(writtenTo(log)).toEqual([expect.stringContaining(EraseOutcome.Failed), expect.stringMatching(/^The browsing history can't be opened/u)]);
  });

  it("starts over when a file that couldn't be written anew proves damaged", async () => {
    history.add(visit("https://example.com/a"));
    history.add(visit("https://example.com/b"));
    const database: HistoryDatabase = await openedAsync();
    fakeTimers();
    vi.spyOn(database, "eraseAsync").mockResolvedValue(EraseOutcome.Failed);
    vi.spyOn(database, "check").mockImplementation(() => {
      throw new DatabaseDamagedException("Browsing history", "history.sqlite", 11, "damaged");
    });
    await history.removeAsync(1);
    await passAsync();

    expect([await urlsAsync(), writtenTo(log)]).toEqual([[], [expect.stringMatching(/^The browsing history's file was damaged/u)]]);
  });

  it("notes that a removal is done only once the background saves are ready again, and not once it closed meanwhile", async () => {
    history.add(visit("https://example.com/a"));
    const database: HistoryDatabase = await openedAsync();
    fakeTimers();
    const forget = vi.spyOn(HistoryStore.prototype, "forgetRemoval");
    vi.spyOn(database, "eraseAsync").mockImplementation(() => {
      vi.spyOn(database.backgroundSaves, "readyAsync").mockImplementation(() => {
        history[Symbol.dispose]();
        return Promise.resolve();
      });
      return Promise.resolve(EraseOutcome.Erased);
    });
    await history.removeAsync(1);
    vi.advanceTimersByTime(1_000);
    await expect(urlsAsync()).rejects.toThrow(HistoryClosedException);

    expect([forget.mock.calls.length, writtenTo(log)]).toEqual([0, []]);
  });

  it("tries nothing more once it closes while the file is written anew", async () => {
    history.add(visit("https://example.com/a"));
    await urlsAsync();
    fakeTimers();
    const erase = vi.spyOn(HistoryDatabase.prototype, "eraseAsync").mockImplementationOnce(() => {
      history[Symbol.dispose]();
      return Promise.resolve(EraseOutcome.Stopped);
    });
    await history.removeAsync(1);
    vi.advanceTimersByTime(1_000);
    await expect(urlsAsync()).rejects.toThrow(HistoryClosedException);
    vi.advanceTimersByTime(100_000);

    expect([erase.mock.calls.length, writtenTo(log)]).toEqual([1, []]);
  });

  it("says that a change wasn't saved, without what it was", async () => {
    vi.spyOn(HistoryStore.prototype, "add").mockImplementation(() => {
      throw Object.assign(new Error("database or disk is full"), { errcode: 13 });
    });
    history.add(visit("https://example.com/a"));
    await urlsAsync();

    expect(writtenTo(log)).toEqual(["A change of the browsing history wasn't saved: Error: database or disk is full"]);
  });

  it("answers nothing once it is closed, whether the file was open, opening or never opened", async () => {
    await urlsAsync();
    history[Symbol.dispose]();
    history.add(visit("https://example.com/a"));
    await expect(history.completableAsync([])).rejects.toThrow(HistoryClosedException);
    await expect(history.visitedHostsAsync()).rejects.toThrow(HistoryClosedException);
    await expect(history.clearAsync([])).rejects.toThrow(HistoryClosedException);

    const { promise, resolve }: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const openAsync = HistoryDatabase.openAsync.bind(HistoryDatabase);
    vi.spyOn(HistoryDatabase, "openAsync").mockImplementation(async (...args) => {
      const database: HistoryDatabase = await openAsync(...args);
      await promise;
      return database;
    });
    history = create();
    const opening: Promise<readonly string[]> = urlsAsync();
    await Promise.resolve();
    history[Symbol.dispose]();
    resolve();
    await expect(opening).rejects.toThrow(HistoryClosedException);
  });

  it("goes on when a save to the disk fails, which the next change tries again", async () => {
    const openAsync = HistoryDatabase.openAsync.bind(HistoryDatabase);
    vi.spyOn(HistoryDatabase, "openAsync").mockImplementation(async (...args) => {
      const database: HistoryDatabase = await openAsync(...args);
      vi.spyOn(database.backgroundSaves, "savedAsync").mockRejectedValueOnce(new Error("disk"));
      return database;
    });
    history.add(visit("https://example.com/a"));

    expect([await urlsAsync(), writtenTo(log)]).toEqual([["https://example.com/a"], []]);
  });

  it("answers nothing when it closes while an earlier change is still being saved", async () => {
    closeWhileItSaves();

    await expect(urlsAsync()).rejects.toThrow(HistoryClosedException);
  });

  it("has the notes of what to take out of what is kept of the open tabs after a restart, and leaves none in the file or its log once they are forgotten", async () => {
    await openAgainAsync();
    await history.removeSiteAsync("garden.example", false);
    history[Symbol.dispose]();
    history = create();
    const notes: readonly KeptRemoval[] = await history.keptRemovalsAsync();
    const wasThere: boolean = await holdsAsync("garden.example");
    fakeTimers();
    await history.forgetKeptRemovalsAsync(notes[0]?.id ?? 0);
    await passAsync();

    expect([notes.map(t => t.host), wasThere, await history.keptRemovalsAsync(), await holdsAsync("garden.example")]).toEqual([["garden.example"], true, [], false]);
  });

  it("notes that everything kept of the open tabs goes when it starts over, since the damaged file may have held notes, and nothing for a new file", async () => {
    const atFirst: readonly KeptRemoval[] = await history.keptRemovalsAsync();
    history[Symbol.dispose]();
    await writeFile(path.join(folder.path, "history.sqlite"), "no database ".repeat(1_000));
    history = create();

    expect([atFirst, (await history.keptRemovalsAsync()).map(t => t.isOfAll)]).toEqual([[], [true]]);
  });

  it("opens no file anew once it closed while it starts over", async () => {
    await writeFile(path.join(folder.path, "history.sqlite"), "no database ".repeat(1_000));
    const deleteFile = HistoryDatabase.deleteAsync.bind(HistoryDatabase);
    vi.spyOn(HistoryDatabase, "deleteAsync").mockImplementation(async name => {
      await deleteFile(name);
      history[Symbol.dispose]();
    });

    await expect(history.keptRemovalsAsync()).rejects.toThrow(HistoryClosedException);
  });

  it("answers nothing when it closes while the file it started over with gets ready", async () => {
    await writeFile(path.join(folder.path, "history.sqlite"), "no database ".repeat(1_000));
    closeWhileItSaves();

    await expect(history.keptRemovalsAsync()).rejects.toThrow(HistoryClosedException);
    expect(writtenTo(log)).toEqual([expect.stringMatching(/^The browsing history's file was damaged/u)]);
  });
});
