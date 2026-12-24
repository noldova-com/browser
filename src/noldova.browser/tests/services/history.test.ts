/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { HistoryRequest, type HistoryListing } from "@noldova/browser.protocol";
import { DatabaseBusyException } from "@noldova/desktop.runtime";
import { FakeModuleLog } from "@noldova/desktop.runtime/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HistoryClosedException } from "../../src/exceptions/history-closed.exception.ts";
import { HistoryNotOpenedException } from "../../src/exceptions/history-not-opened.exception.ts";
import { Visit } from "../../src/models/visit.ts";
import { HistoryDatabase } from "../../src/services/history-database.ts";
import { HistoryStore } from "../../src/services/history-store.ts";
import { History } from "../../src/services/history.ts";
import { writtenTo } from "../fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "../fixtures/missing-part.error.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

function visit(url: string): Visit {
  const read: Visit | null = Visit.read(url, Date.now());
  if (Object.isNull(read))
    throw new MissingPartError("visit");
  return read;
}

describe("History", () => {
  let folder: TemporaryFolder;
  let log: FakeModuleLog;
  let isSaving: boolean;
  let changes: number;
  let history: History;

  function create(): History {
    return new History(folder.path, () => isSaving, () => {
      changes++;
    }, log);
  }

  async function urlsAsync(): Promise<readonly string[]> {
    const listing: HistoryListing = await history.listAsync(new HistoryRequest("", null));
    return listing.visits.map(t => t.url);
  }

  async function holdsAsync(text: string): Promise<boolean> {
    const names: readonly string[] = (await readdir(folder.path)).filter(t => t !== "history.sqlite-shm");
    const files: readonly Buffer[] = await Promise.all(names.map(t => readFile(path.join(folder.path, t))));
    return files.some(t => t.includes(text));
  }

  beforeEach(async () => {
    folder = await TemporaryFolder.createAsync();
    log = new FakeModuleLog();
    log.answer("write", () => undefined);
    isSaving = true;
    changes = 0;
    history = create();
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    history[Symbol.dispose]();
    await folder[Symbol.asyncDispose]();
  });

  it("saves visits in their turn, tells of each change without what it is, and has them after a restart", async () => {
    history.add(visit("https://example.com/a"));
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
    for (let index: number = 0; index < 60; index++) {
      history.add(visit(`https://one.example/${index}`));
      history.add(visit(`https://two.example/${index}`));
      history.add(visit(`https://three.example/${index}`));
    }
    const listing: HistoryListing = await history.listAsync(new HistoryRequest("https://one.example/17", null));
    const wasThere: boolean = await holdsAsync("one.example/17");
    await history.removeAsync(listing.visits[0]?.id ?? 0);
    const afterEntry: boolean = await holdsAsync("one.example/17");
    await history.removeSiteAsync("two.example", false);
    const afterSite: boolean = await holdsAsync("two.example");
    await history.clearAsync(["three.example"]);

    expect([wasThere, afterEntry, afterSite, await holdsAsync("three.example/"), await holdsAsync("one.example")]).toEqual([true, false, false, false, false]);
    expect([await urlsAsync(), changes]).toEqual([[], 183]);
  });

  it("lets the address field complete no site the person cleared, until they go there again", async () => {
    await history.removeSiteAsync("example.com", true);
    await history.clearAsync(["example.org"]);
    await history.removeSiteAsync("example.com", true);
    const cleared: readonly string[] = await history.completableAsync(["example.com", "example.org", "example.net"]);
    history.completeAgain("example.org");

    expect([cleared, await history.completableAsync(["example.com", "example.org"])]).toEqual([["example.net"], ["example.org"]]);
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
    expect([await history.completableAsync(["example.com"]), await holdsAsync("example.com/a"), writtenTo(log).length]).toEqual([[], true, 1]);
    await history.clearAsync([]);
    history.add(visit("https://example.com/c"));
    expect([await urlsAsync(), await holdsAsync("example.com/a")]).toEqual([["https://example.com/c"], false]);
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

    expect([early, first, clean.mock.calls.length, changes]).toEqual([0, 1, 2, 1]);
  });

  it("overwrites what was removed again soon when another reader holds the file, and settles before that", async () => {
    await urlsAsync();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const reclaim = vi.spyOn(HistoryDatabase.prototype, "reclaimSpaceAsync").mockRejectedValue(new DatabaseBusyException("history.sqlite"));
    const removing: Promise<void> = history.removeAsync(1);
    await vi.advanceTimersByTimeAsync(1_750);
    await removing;
    const tries: number = reclaim.mock.calls.length;
    reclaim.mockResolvedValue();
    await vi.advanceTimersByTimeAsync(60_000);
    await urlsAsync();

    expect([tries, reclaim.mock.calls.length, writtenTo(log).length]).toEqual([5, 6, 1]);
  });

  it("tries no more once it closed during the last try, and fails with any other failure of the file", async () => {
    await urlsAsync();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const reclaim = vi.spyOn(HistoryDatabase.prototype, "reclaimSpaceAsync").mockRejectedValueOnce(new Error("disk")).mockRejectedValue(new DatabaseBusyException("history.sqlite"));

    await expect(history.removeAsync(1)).rejects.toThrow("disk");
    const removing: Promise<void> = history.removeAsync(1);
    await vi.advanceTimersByTimeAsync(1_000);
    reclaim.mockImplementation(() => {
      history[Symbol.dispose]();
      return Promise.reject(new DatabaseBusyException("history.sqlite"));
    });
    await vi.advanceTimersByTimeAsync(100_000);
    await removing;
    expect(reclaim).toHaveBeenCalledTimes(6);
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
    const openAsync = HistoryDatabase.openAsync.bind(HistoryDatabase);
    vi.spyOn(HistoryDatabase, "openAsync").mockImplementation(async (...args) => {
      const database: HistoryDatabase = await openAsync(...args);
      vi.spyOn(database.backgroundSaves, "readyAsync").mockImplementation(() => {
        history[Symbol.dispose]();
        return Promise.resolve();
      });
      return database;
    });

    await expect(urlsAsync()).rejects.toThrow(HistoryClosedException);
  });
});
