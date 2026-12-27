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
    const areMoved: readonly boolean[] = [store.move(visit("https://example.com/a"), visit("https://example.com/b", NOON + 2)),
      store.move(visit("https://example.com/a"), visit("https://example.com/c", NOON + 3)),
      store.move(visit("https://example.com/b"), visit("https://example.com/b", NOON + 4))];
    const joined: readonly unknown[] = list().visits.map(t => [t.url, t.visitedAt]);
    const isMoved: boolean = store.move(visit("https://example.com/b"), visit("https://example.com/d", NOON + 5));

    expect([...areMoved, isMoved]).toEqual([true, false, true, true]);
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
    store.add(visit("https://example.com/a"));
    store.add(visit("https://example.com/b"), true);
    store.add(visit("https://page.example/"), true);
    const visited: readonly string[] = store.readVisitedHosts(NOON);
    store.removeSite("example.org", false);

    expect([visited, store.readVisitedHosts(NOON), store.readClearedHosts()]).toEqual([["example.com", "example.org"], ["example.com"], []]);
  });

  it("gives no site the address field can't complete, one with a port of its own or without https", () => {
    for (const url of ["https://example.com:8443/", "http://plain.example/", "http://both.example/", "https://both.example/"])
      store.add(visit(url));

    expect(store.readVisitedHosts(NOON)).toEqual(["both.example"]);
  });

  it("gives first the site the person went to most, where a visit of the last week counts more than one of the last month and that more than an older one", () => {
    const add = (host: string, days: readonly number[]): void => days.forEach(t => store.add(visit(`https://${host}/`, NOON - t * DAY)));
    add("old.example", [40, 41, 42]);
    add("month.example", [10, 11]);
    add("week.example", [1, 8]);
    add("later.example", [2]);
    add("sooner.example", [1]);

    expect(store.readVisitedHosts(NOON)).toEqual(["week.example", "sooner.example", "later.example", "month.example", "old.example"]);
  });

  it("suggests the eight best fits with their sites' icons, each address once with its latest title, and nothing for no text", () => {
    for (const [index, url] of ["https://garden.example/", "https://example.com/garden", "https://www.garden.test/a", "https://garden.test/b", "https://garden.test/c", "https://my.garden.test/"].entries())
      store.add(visit(url, NOON + index));
    store.add(visit("https://garden.example/", NOON - DAY));
    for (const path of ["d", "e", "f", "g"])
      store.add(visit(`https://garden.test/${path}`, NOON - 1));
    store.writeIcon("www.garden.test", ICON);
    store.writeIcon("my.garden.test", ICON);

    const found: HistoryListing = store.suggest(" Garden ");
    expect([urlsOf(found).slice(0, 4), found.visits.length, found.hasMore]).toEqual([["https://garden.test/c", "https://garden.test/b", "https://www.garden.test/a", "https://garden.example/"], 8, true]);
    expect(found.icons.map(t => [t.host, t.image])).toEqual([["www.garden.test", ICON]]);
    expect([urlsOf(store.suggest(" ")), store.suggest("my.").hasMore]).toEqual([[], false]);
  });

  it("suggests pages of one site with the same title once, as the latest, and keeps those of another site, with another title or without one", () => {
    const add = (url: string, title: string, time: number): void => {
      store.add(visit(url, time));
      store.name(visit(url, time), title);
    };
    add("https://search.example/?q=garden&page=1", "garden - Search", NOON);
    add("https://search.example/?q=garden&page=2", "garden - Search", NOON + 1);
    add("https://other.example/?q=garden", "garden - Search", NOON + 2);
    add("https://search.example/garden", "Garden help", NOON + 3);
    store.add(visit("https://plain.example/garden/a", NOON + 4));
    store.add(visit("https://plain.example/garden/b", NOON + 5));

    expect([...urlsOf(store.suggest("garden"))].sort()).toEqual(["https://other.example/?q=garden", "https://plain.example/garden/a", "https://plain.example/garden/b",
      "https://search.example/?q=garden&page=2", "https://search.example/garden"]);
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

  it("clears the entries since a time with the icons and zooms none needs any more, and marks a completed site only when no entry of it is left", () => {
    for (const [url, time] of [["https://both.example/old", NOON - DAY], ["https://both.example/new", NOON], ["https://new.example/", NOON], ["https://unlisted.example/", NOON + 1], ["https://old.example/", NOON - 1]] as const)
      store.add(visit(url, time));
    for (const host of ["both.example", "new.example"]) {
      store.writeIcon(host, ICON);
      store.writeZoom("links", host, 1.25, NOON);
    }
    store.clearSince(NOON, ["both.example", "new.example", "old.example", "never.example"]);

    expect([urlsOf(list()), store.readClearedHosts(), store.hasRemoval()]).toEqual([["https://old.example/", "https://both.example/old"], ["new.example"], true]);
    expect(store.readZooms("links")).toEqual(new Map([["both.example", 1.25]]));
    expect(database.readAll("SELECT host FROM visit_icons")).toEqual([{ host: "both.example" }]);
  });

  it("takes a site's zoom away with its last entry on any port, in the person's own tabs alone", () => {
    for (const url of ["https://example.com/a", "http://example.com:8080/", "https://example.org/", "https://my.example.org/"])
      store.add(visit(url));
    for (const host of ["example.com", "example.org"])
      for (const profileKey of ["links", "workspace-1"])
        store.writeZoom(profileKey, host, 1.25, NOON);
    store.removeSite("example.com", false);
    const onOtherPort: ReadonlyMap<string, number> = store.readZooms("links");
    store.removeSite("example.com:8080", false);
    const afterSite: ReadonlyMap<string, number> = store.readZooms("links");
    store.remove(list().visits.find(t => t.url === "https://example.org/")?.id ?? 0);
    const afterEntry: ReadonlyMap<string, number> = store.readZooms("links");

    expect([onOtherPort, afterSite, afterEntry]).toEqual([new Map([["example.com", 1.25], ["example.org", 1.25]]), new Map([["example.org", 1.25]]), new Map()]);
    expect(store.readZooms("workspace-1")).toEqual(new Map([["example.com", 1.25], ["example.org", 1.25]]));
  });

  it("takes the zooms away with the whole history, and those of a site whose entries got too old", () => {
    store.add(visit("https://old.example/", NOON - 91 * DAY));
    store.add(visit("https://kept.example/"));
    store.writeZoom("links", "old.example", 2, NOON);
    store.writeZoom("links", "kept.example", 2, NOON);
    store.clean(NOON);
    const cleaned: ReadonlyMap<string, number> = store.readZooms("links");
    store.clear([]);

    expect([cleaned, store.readZooms("links")]).toEqual([new Map([["kept.example", 2]]), new Map()]);
  });

  it("keeps the zoom the person gives a page that stayed open while they cleared the history, until it is 90 days old or they clear the time they gave it in", () => {
    store.add(visit("https://open.example/"));
    store.clear([]);
    store.add(visit("https://other.example/"));
    for (const host of ["open.example", "other.example"])
      store.writeZoom("links", host, 1.25, NOON);
    store.forgetRemoval();
    const isCleaned: readonly boolean[] = [store.clean(NOON + 1), store.hasRemoval()];
    store.remove(list().visits[0]?.id ?? 0);
    store.clearSince(NOON + 1, []);
    const kept: ReadonlyMap<string, number> = store.readZooms("links");
    store.clearSince(NOON, []);
    const cleared: ReadonlyMap<string, number> = store.readZooms("links");
    store.writeZoom("links", "open.example", 1.25, NOON);
    store.forgetRemoval();
    const isOld: readonly boolean[] = [store.clean(NOON + 90 * DAY), store.clean(NOON + 90 * DAY + 1), store.hasRemoval()];

    expect([isCleaned, kept, cleared]).toEqual([[false, false], new Map([["open.example", 1.25]]), new Map()]);
    expect([isOld, store.readZooms("links")]).toEqual([[false, true, true], new Map()]);
  });

  it("keeps a site's last zoom, the 2,000 sites zoomed last of a workspace, and notes a removal only when there was one", () => {
    store.writeZoom("workspace-1", "oldest.example", 2, NOON);
    database.run("WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000) "
      + "INSERT INTO site_zooms (profile_key, host, zoom, changed_at) SELECT 'links', 'site' || i || '.example', 2, i FROM n");
    const isOneTooMany: readonly boolean[] = [store.hasRemoval(), store.writeZoom("links", "new.example", 2, NOON), store.hasRemoval()];
    store.forgetRemoval();
    const isAgain: readonly boolean[] = [store.writeZoom("links", "new.example", 1.5, NOON + 1), store.hasRemoval()];
    const { size }: ReadonlyMap<string, number> = store.readZooms("links");
    const isRemoved: readonly boolean[] = [store.removeZoom("links", "site1.example"), store.clearZooms("workspace-2"), store.hasRemoval(), store.removeZoom("links", "new.example"), store.hasRemoval()];
    store.forgetRemoval();

    expect([isOneTooMany, isAgain, size, isRemoved]).toEqual([[false, true, true], [false, false], 2_000, [false, false, false, true, true]]);
    expect([store.clearZooms("workspace-1"), store.hasRemoval(), store.readZooms("workspace-1").size, store.readZooms("links").size]).toEqual([true, true, 0, 1_999]);
  });

  it("writes to the file each time it notes a removal, also when one is noted already", () => {
    const count = (): unknown => database.read("SELECT total_changes() AS count")?.["count"];
    store.noteRemoval();
    const before: unknown = count();
    store.noteRemoval();

    expect([Number(count()) - Number(before), store.hasRemoval()]).toEqual([1, true]);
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
    const readAll = database.readAll.bind(database);
    vi.spyOn(database, "readAll").mockImplementation((sql, ...values) => {
      if (sql.startsWith("DELETE FROM visits"))
        throw new Error("The disk is full.");
      return readAll(sql, ...values);
    });

    expect(() => store.remove(id)).toThrow("The disk is full.");
    vi.restoreAllMocks();
    expect([urlsOf(list()), store.readKeptRemovals()]).toEqual([["https://example.com/a"], []]);
  });
});
