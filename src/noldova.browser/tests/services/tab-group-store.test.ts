/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPage } from "@noldova/browser.protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TabOpener } from "../../src/enums/tab-opener.ts";
import { ClosedTab } from "../../src/models/closed-tab.ts";
import type { StoredTabGroup } from "../../src/models/stored-tab-group.ts";
import { TabGroupStore } from "../../src/services/tab-group-store.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "../fixtures/missing-part.error.ts";

describe("TabGroupStore", () => {
  let database: SqliteModuleDatabase;
  let told: number;
  let store: TabGroupStore;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000 });
    database = new SqliteModuleDatabase([TabGroupStore.migration]);
    told = 0;
    store = new TabGroupStore(database, false, () => told++);
  });

  afterEach(() => {
    vi.useRealTimers();
    database[Symbol.dispose]();
  });

  function tab(name: string, url: string = `https://example.com/${name}`): ClosedTab {
    return new ClosedTab(new ClosedPage(name, url, name, null), false, false, 1, null);
  }

  function keepAt(time: number, name: string, ...tabs: readonly ClosedTab[]): void {
    vi.setSystemTime(time);
    store.keep(name, "Green", tabs);
  }

  function groups(of: TabGroupStore = store): readonly string[] {
    return of.listing.groups.map(t => `${t.name}: ${t.pages.map(u => u.instance).join(" ")}`);
  }

  function groupOf(name: string): StoredTabGroup {
    const group: StoredTabGroup | null = store.find(store.listing.groups.find(t => t.name === name)?.id ?? "");
    if (Object.isNull(group))
      throw new MissingPartError(`group ${name}`);
    return group;
  }

  it("keeps the groups across a start, the one closed last first, also two of one moment, each with its color, its time and its pages in their order", () => {
    keepAt(1_000, "First", tab("a"), tab("b"));
    keepAt(2_000, "Second", tab("c"));
    keepAt(2_000, "Third", tab("d"));

    expect(groups(new TabGroupStore(database, false, () => undefined))).toEqual(["Third: d", "Second: c", "First: a b"]);
    expect(store.listing.groups.at(-1)).toMatchObject({ color: "Green", keptAt: 1_000 });
    expect(told).toBe(3);
  });

  it("keeps with each tab what it was held to, who opened it and whether a page led it to its address", () => {
    const held: ClosedTab = new ClosedTab(new ClosedPage("a", "http://127.0.0.1:1/", "A", "data:image/png;base64,AA==", true), true, false, 1_000, TabOpener.Page);
    const asking: ClosedTab = new ClosedTab(new ClosedPage("b", "https://example.com/b", "B", null), false, true, 1_000, null);
    keepAt(1_000, "First", held, asking);

    expect(groupOf("First").tabs).toEqual([held, asking]);
    expect([store.findTab("a"), store.findTab("b"), store.findTab("c"), store.find("c")]).toEqual([held, asking, null, null]);
  });

  it("holds every tab of a restored database and asks the person again there, also at the starts after", () => {
    keepAt(1_000, "First", new ClosedTab(new ClosedPage("a", "https://example.com/a", "A", null), false, false, 1_000, TabOpener.Person));
    const restored: ClosedTab = new ClosedTab(new ClosedPage("a", "https://example.com/a", "A", null), true, true, 1_000, TabOpener.Person);

    expect(new TabGroupStore(database, true, () => undefined).findTab("a")).toEqual(restored);
    expect(new TabGroupStore(database, false, () => undefined).findTab("a")).toEqual(restored);
  });

  it("deletes a group, gives it back once at its place with what its tabs were held to, and does nothing for one it doesn't know", () => {
    keepAt(1_000, "First", new ClosedTab(new ClosedPage("a", "https://example.com/a", "A", null), true, true, 1_000, null));
    keepAt(2_000, "Second", tab("b"));
    const group: StoredTabGroup = groupOf("First");
    store.delete(group.id);
    const deleted: readonly string[] = groups();
    store.restore(group.id);
    const restored: readonly string[] = groups();
    const toldBefore: number = told;
    store.restore(group.id);
    store.delete("other");

    expect([deleted, restored]).toEqual([["Second: b"], ["Second: b", "First: a"]]);
    expect(groupOf("First")).toEqual(group);
    expect([toldBefore, told]).toEqual([4, 4]);
  });

  it("gives back no group that opened again", () => {
    keepAt(1_000, "First", tab("a"));
    const group: StoredTabGroup = groupOf("First");
    store.take(group);
    store.restore(group.id);

    expect(groups()).toEqual([]);
  });

  it("keeps a group the disk can't delete, and one it can't give back can still come back", () => {
    keepAt(1_000, "First", tab("a"));
    const { id }: StoredTabGroup = groupOf("First");
    database.failNext("run", new Error("disk I/O error"));
    expect(() => store.delete(id)).toThrow("disk I/O error");
    expect(groups()).toEqual(["First: a"]);
    store.delete(id);
    database.failNext("run", new Error("disk I/O error"));
    expect(() => store.restore(id)).toThrow("disk I/O error");
    store.restore(id);

    expect(groups()).toEqual(["First: a"]);
  });

  it.each([
    ["a page, also at another place in it", (t: TabGroupStore) => t.removePage("https://example.com/a"), ["Third: d", "First: b"], 1],
    ["a site", (t: TabGroupStore) => t.removeSite("example.com"), ["Third: d"], 1],
    ["what closed since a time", (t: TabGroupStore) => t.clear(2_000), ["First: a b"], 1],
    ["everything", (t: TabGroupStore) => t.clear(null), [], 1],
    ["a page no group has", (t: TabGroupStore) => t.removePage("https://example.com/other"), ["Third: d", "Second: c", "First: a b"], 0]
  ] as const)("takes %s out of its groups, a group without tabs with it, and tells once when something changed", (_name, act, left, tells) => {
    keepAt(1_000, "First", tab("a", "https://example.com/a#part"), tab("b"));
    keepAt(2_000, "Second", tab("c", "https://example.com/a"));
    keepAt(3_000, "Third", tab("d", "https://other.example/d"));
    told = 0;

    act(store);

    expect([groups(), told]).toEqual([left, tells]);
  });

  it.each([
    ["a page", (t: TabGroupStore) => t.removePage("https://other.example/")],
    ["a site", (t: TabGroupStore) => t.removeSite("other.example")],
    ["a time", (t: TabGroupStore) => t.clear(5_000)]
  ] as const)("gives back no deleted group once the person cleared %s", (_name, act) => {
    keepAt(1_000, "First", tab("a"));
    const { id }: StoredTabGroup = groupOf("First");
    store.delete(id);

    act(store);
    store.restore(id);

    expect(groups()).toEqual([]);
  });
});
