/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HistoryRequest, type HistoryListing } from "@noldova/browser.protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Visit } from "../../src/models/visit.ts";
import { HistoryDatabase } from "../../src/services/history-database.ts";
import { HistoryStore } from "../../src/services/history-store.ts";
import { MissingPartError } from "../fixtures/missing-part.error.ts";
import { TemporaryFolder } from "../fixtures/temporary-folder.fixture.ts";

const NOON: number = new Date(2026, 11, 24, 12).getTime();
const DAY: number = 24 * 60 * 60 * 1_000;
const ICON: string = "data:image/png;base64,iVBORw0KGgo=";

function visit(url: string, visitedAt: number = NOON): Visit {
  const read: Visit | null = Visit.read(url, visitedAt);
  if (Object.isNull(read))
    throw new MissingPartError("visit");
  return read;
}

function urlsOf(listing: HistoryListing): readonly string[] {
  return listing.visits.map(t => t.url);
}

describe("HistoryStore", () => {
  let folder: TemporaryFolder;
  let database: HistoryDatabase;
  let store: HistoryStore;

  beforeEach(async () => {
    folder = await TemporaryFolder.createAsync();
    database = await HistoryDatabase.openAsync(folder.path);
    store = new HistoryStore(database);
  });

  afterEach(async () => {
    database.close();
    await folder[Symbol.asyncDispose]();
  });

  function list(text: string = ""): HistoryListing {
    return store.list(new HistoryRequest(text, null));
  }

  it("keeps one entry for an address and day, with the last time and its title, and one more for another day", () => {
    store.add(visit("https://example.com/a", NOON - DAY));
    store.add(visit("https://example.com/a"));
    const isNamed: boolean = store.name(visit("https://example.com/a"), "Garden");
    store.add(visit("https://example.com/b", NOON + 1));
    store.add(visit("https://example.com/a", NOON + 2));

    expect([isNamed, store.name(visit("https://example.com/a"), "Garden"), store.name(visit("https://example.com/c"), "None")]).toEqual([true, false, false]);
    expect(list().visits.map(t => [t.url, t.title, t.visitedAt])).toEqual([
      ["https://example.com/a", "Garden", NOON + 2], ["https://example.com/b", "", NOON + 1], ["https://example.com/a", "", NOON - DAY]
    ]);
  });

  it("moves an entry on to another address, in the place of one that is there, and none that was removed", () => {
    store.add(visit("https://example.com/a"), true);
    store.add(visit("https://example.com/b", NOON + 1), true);
    store.move(visit("https://example.com/a"), visit("https://example.com/b", NOON + 2));
    store.move(visit("https://example.com/a"), visit("https://example.com/c", NOON + 3));
    store.move(visit("https://example.com/b"), visit("https://example.com/b", NOON + 4));
    const joined: readonly unknown[] = list().visits.map(t => [t.url, t.visitedAt]);
    store.move(visit("https://example.com/b"), visit("https://example.com/d", NOON + 5));

    expect([joined, list().visits.map(t => [t.url, t.visitedAt])]).toEqual([[["https://example.com/b", NOON + 4]], [["https://example.com/d", NOON + 5]]]);
  });

  it("never moves an entry the person added, also when a page added it before or after, or moved another one onto it", () => {
    store.add(visit("https://example.com/a"));
    store.add(visit("https://example.com/a", NOON + 1), true);
    store.add(visit("https://example.com/b", NOON + 2), true);
    store.add(visit("https://example.com/b", NOON + 3));
    store.add(visit("https://example.com/c", NOON + 4), true);
    store.move(visit("https://example.com/c"), visit("https://example.com/b", NOON + 5));
    for (const name of ["a", "b"])
      store.move(visit(`https://example.com/${name}`), visit("https://example.com/d", NOON + 6));

    expect(urlsOf(list())).toEqual(["https://example.com/b", "https://example.com/a"]);
  });

  it("finds the entries with every word in the title or address, whatever the case, in any script", () => {
    store.add(visit("https://example.com/Trails"));
    store.name(visit("https://example.com/Trails"), "\u0421\u0430\u0434 100%");
    store.add(visit("https://example.org/trails", NOON - 1));

    expect(["trails", " \u0441\u0430\u0434  EXAMPLE ", "100%", "_", "trails zebra"].map(t => urlsOf(list(t)))).toEqual([
      ["https://example.com/Trails", "https://example.org/trails"], ["https://example.com/Trails"], ["https://example.com/Trails"], [], []
    ]);
  });

  it("shows 200 at a time, goes on after the last, and gives each shown site's icon once", () => {
    database.transaction(() => {
      for (let index: number = 0; index < 201; index++)
        store.add(visit(`https://example.com/${index}`, NOON));
    });
    const isWritten: readonly boolean[] = [store.writeIcon("example.com", ICON), store.writeIcon("example.com", ICON), store.writeIcon("example.org", ICON)];
    const first: HistoryListing = list();
    const second: HistoryListing = store.list(new HistoryRequest("", first.visits.at(-1) ?? null));

    expect([isWritten, first.visits.length, first.hasMore, first.icons]).toEqual([[true, false, false], 200, true, [{ host: "example.com", image: ICON }]]);
    expect([urlsOf(second), second.hasMore]).toEqual([["https://example.com/0"], false]);
  });

  it("gives each site the person went to once, and none that only a page went on to", () => {
    store.add(visit("https://example.org/"));
    store.add(visit("https://example.com:8443/a"));
    store.add(visit("https://example.com:8443/b"), true);
    store.add(visit("https://page.example/"), true);
    const visited: readonly string[] = store.readVisitedHosts();
    store.removeSite("example.org", false);

    expect([visited, store.readVisitedHosts(), store.readClearedHosts()]).toEqual([["example.com:8443", "example.org"], ["example.com:8443"], []]);
  });

  it("suggests the four best fits, each address once with its latest title, and nothing for no text", () => {
    for (const [index, url] of ["https://garden.example/", "https://example.com/garden", "https://www.garden.test/a", "https://garden.test/b", "https://garden.test/c", "https://my.garden.test/"].entries())
      store.add(visit(url, NOON + index));
    store.add(visit("https://garden.example/", NOON - DAY));
    store.add(visit("https://example.com/?q=garden", NOON + 9));

    const found: HistoryListing = store.suggest(" Garden ");
    expect([urlsOf(found), found.hasMore, found.icons]).toEqual([["https://garden.test/c", "https://garden.test/b", "https://www.garden.test/a", "https://garden.example/"], true, []]);
    expect([urlsOf(store.suggest(" ")), store.suggest("my.").hasMore]).toEqual([[], false]);
  });

  it("removes an entry, a site or everything, with the icons no entry needs, and marks the sites the person cleared until one is completed again", () => {
    for (const url of ["https://example.com/a", "https://example.com/b", "https://example.org/", "https://example.net/"])
      store.add(visit(url));
    for (const host of ["example.com", "example.org", "example.net"])
      store.writeIcon(host, ICON);
    const id: number = list().visits.find(t => t.url === "https://example.org/")?.id ?? 0;
    const url: string | null = store.readUrl(id);
    store.remove(id);
    expect([url, store.readUrl(id)]).toEqual(["https://example.org/", null]);
    const afterEntry: readonly unknown[] = [[...urlsOf(list())].sort(), database.readAll("SELECT host FROM visit_icons ORDER BY host"), store.readClearedHosts()];
    store.removeSite("example.com", true);
    store.removeSite("example.org", false);
    const afterSite: readonly unknown[] = [urlsOf(list()), store.readClearedHosts()];
    store.clear(["example.com", "example.net"]);
    store.completeAgain("example.com");

    expect(afterEntry).toEqual([["https://example.com/a", "https://example.com/b", "https://example.net/"], [{ host: "example.com" }, { host: "example.net" }], []]);
    expect(afterSite).toEqual([["https://example.net/"], ["example.com"]]);
    expect([urlsOf(list()), store.readClearedHosts(), database.readAll("SELECT host FROM visit_icons")]).toEqual([[], ["example.net"], []]);
  });

  it("clears the entries since a time with the icons none needs any more, and marks a completed site only when no entry of it is left", () => {
    for (const [url, time] of [["https://both.example/old", NOON - DAY], ["https://both.example/new", NOON], ["https://new.example/", NOON], ["https://unlisted.example/", NOON + 1], ["https://old.example/", NOON - 1]] as const)
      store.add(visit(url, time));
    for (const host of ["both.example", "new.example"])
      store.writeIcon(host, ICON);
    store.clearSince(NOON, ["both.example", "new.example", "old.example", "never.example"]);

    expect([urlsOf(list()), store.readClearedHosts(), store.hasRemoval()]).toEqual([["https://old.example/", "https://both.example/old"], ["new.example"], true]);
    expect(database.readAll("SELECT host FROM visit_icons")).toEqual([{ host: "both.example" }]);
  });

  it("cleans away entries over 90 days old, and the oldest above 50,000, and notes a removal only when there were any", () => {
    store.add(visit("https://old.example/", NOON - 90 * DAY - 1));
    store.add(visit("https://kept.example/", NOON - 90 * DAY));
    const isOldRemoved: boolean = store.clean(NOON);
    const isOldNoted: boolean = store.hasRemoval();
    store.forgetRemoval();
    const left: readonly string[] = urlsOf(list());
    database.run("WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 50000) "
      + "INSERT INTO visits (day, host, url, title, words, visited_at, by_page) SELECT 'x', 'many.example', 'https://many.example/' || i, '', '', ?, 0 FROM n", NOON);
    const isExcessRemoved: boolean = store.clean(NOON);
    const isExcessNoted: boolean = store.hasRemoval();
    store.forgetRemoval();

    expect([isOldRemoved, left, isExcessRemoved, store.clean(NOON)]).toEqual([true, ["https://kept.example/"], true, false]);
    expect([isOldNoted, isExcessNoted, store.hasRemoval()]).toEqual([true, true, false]);
    expect(database.read("SELECT count(*) AS count, count(DISTINCT host) AS hosts FROM visits")).toEqual({ count: 50_000, hosts: 1 });
  });

  it("notes each removal by the person for what is kept of the open tabs, none for an entry that isn't there or for the cleaning, until it is forgotten", () => {
    store.add(visit("https://example.com/a"));
    store.add(visit("https://old.example/", NOON - 91 * DAY));
    const id: number = list().visits[0]?.id ?? 0;
    store.clean(NOON);
    store.remove(id);
    store.remove(id);
    store.removeSite("example.org", false);
    store.clearSince(NOON, []);
    store.clear([]);
    store.noteAllKept();
    const noted: readonly unknown[] = store.readKeptRemovals().map(t => [t.id, t.host, t.url]);
    store.forgetRemoval();
    store.forgetKeptRemovals(4);

    expect(noted).toEqual([[1, null, "https://example.com/a"], [2, "example.org", null], [3, null, null], [4, null, null], [5, null, null]]);
    expect([store.readKeptRemovals().map(t => t.id), store.hasRemoval()]).toEqual([[5], true]);
    store.forgetKeptRemovals(5);
    store.removeSite("example.net", false);
    expect(store.readKeptRemovals().map(t => t.id)).toEqual([6]);
  });

  it("keeps the entry and notes nothing when a removal fails halfway", () => {
    store.add(visit("https://example.com/a"));
    const id: number = list().visits[0]?.id ?? 0;
    const run = database.run.bind(database);
    vi.spyOn(database, "run").mockImplementation((sql, ...values) => {
      if (sql.startsWith("DELETE FROM visits"))
        throw new Error("The disk is full.");
      return run(sql, ...values);
    });

    expect(() => store.remove(id)).toThrow("The disk is full.");
    vi.restoreAllMocks();
    expect([urlsOf(list()), store.readKeptRemovals()]).toEqual([["https://example.com/a"], []]);
  });
});
