/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPage } from "@noldova/browser.protocol";
import type { JsonObject } from "@noldova/context.json";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TabOpener } from "../../src/enums/tab-opener.ts";
import { TabGroupTooLargeException } from "../../src/exceptions/tab-group-too-large.exception.ts";
import { ClosedTab } from "../../src/models/closed-tab.ts";
import { StoredTabGroup } from "../../src/models/stored-tab-group.ts";
import { Resources } from "../../src/resources.ts";
import { HistoryDatabase } from "../../src/services/history-database.ts";
import { TabGroupMemory } from "../../src/services/tab-group-memory.ts";
import { TabGroupStore } from "../../src/services/tab-group-store.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "../fixtures/missing-part.error.ts";

describe("TabGroupStore", () => {
  let database: SqliteModuleDatabase;
  let memory: TabGroupMemory;
  let store: TabGroupStore;

  beforeEach(() => {
    database = new SqliteModuleDatabase(HistoryDatabase.migrations);
    memory = new TabGroupMemory();
    store = new TabGroupStore(database, memory);
  });

  afterEach(() => database[Symbol.dispose]());

  function tab(name: string, url: string = `https://example.com/${name}`, image: string | null = null): ClosedTab {
    return new ClosedTab(new ClosedPage(name, url, name, image), false, false, 1, null);
  }

  function keepAt(time: number, name: string, ...tabs: readonly ClosedTab[]): void {
    store.keep(new StoredTabGroup(null, name, name, "Green", tabs, time));
  }

  function groups(): readonly string[] {
    return store.list().map(t => `${t.name}: ${t.tabs.map(u => u.page.instance).join(" ")}`);
  }

  function groupOf(name: string): StoredTabGroup {
    const group: StoredTabGroup | null = store.find(name);
    if (Object.isNull(group))
      throw new MissingPartError(`group ${name}`);
    return group;
  }

  // A store that has changed nothing yet, on the same file.
  function again(isSaving: boolean = true): TabGroupStore {
    store = new TabGroupStore(database, memory, isSaving);
    return store;
  }

  // Groups 1 to 100, each closed at the time of its number.
  function fill(): void {
    for (let time: number = 1; time <= Resources.maximumTabGroups; time++)
      keepAt(time, `Group ${time}`, tab("a"));
  }

  it("keeps the one closed last first, also of one moment, and that order stays when a group changes or is deleted and comes back", () => {
    keepAt(1_000, "First", tab("a"), tab("b"));
    keepAt(2_000, "Second", tab("c"), tab("x"));
    keepAt(2_000, "Third", tab("d"));
    keepAt(2_000, "Fourth", tab("e"));
    const kept: readonly string[] = groups();
    store.removePage("https://example.com/x");
    const changed: readonly string[] = groups();
    const third: StoredTabGroup = groupOf("Third");
    store.remove("Third");
    const without: readonly string[] = groups();
    store.keep(third);

    expect(kept).toEqual(["Fourth: e", "Third: d", "Second: c x", "First: a b"]);
    expect(changed).toEqual(["Fourth: e", "Third: d", "Second: c", "First: a b"]);
    expect(without).toEqual(["Fourth: e", "Second: c", "First: a b"]);
    expect([groups(), groupOf("Third")]).toEqual([changed, third]);
    expect(groupOf("First")).toMatchObject({ color: "Green", keptAt: 1_000 });
  });

  it("replaces no other group with one that comes back into a file that started over", () => {
    keepAt(1_000, "First", tab("a"));
    const first: StoredTabGroup = groupOf("First");
    database[Symbol.dispose]();
    database = new SqliteModuleDatabase(HistoryDatabase.migrations);
    again();
    keepAt(2_000, "Second", tab("b"));
    store.keep(first);

    expect(groups()).toEqual(["Second: b", "First: a"]);
  });

  it("keeps with each tab what it was held to, who opened it and whether a page led it to its address", () => {
    const held: ClosedTab = new ClosedTab(new ClosedPage("a", "http://127.0.0.1:1/", "A", "data:image/png;base64,AA==", true), true, false, 1_000, TabOpener.Page);
    const asking: ClosedTab = new ClosedTab(new ClosedPage("b", "https://example.com/b", "B", null), false, true, 1_000, null);
    keepAt(1_000, "First", held, asking);

    expect(groupOf("First").tabs).toEqual([held, asking]);
    expect([store.findTab("a"), store.findTab("b"), store.findTab("c"), store.find("c")]).toEqual([held, asking, null, null]);
  });

  it.each([
    ["a page, also at another place in it", (t: TabGroupStore) => t.removePage("https://example.com/a"), ["Third: d", "First: b"], true],
    ["a site", (t: TabGroupStore) => t.removeSite("example.com"), ["Third: d"], true],
    ["what closed since a time", (t: TabGroupStore) => t.clear(2_000), ["First: a b"], true],
    ["what closed before a time", (t: TabGroupStore) => t.clean(2_000), ["Third: d", "Second: c"], true],
    ["everything", (t: TabGroupStore) => t.clear(null), [], true],
    ["a page no group has", (t: TabGroupStore) => t.removePage("https://example.com/other"), ["Third: d", "Second: c", "First: a b"], false]
  ] as const)("takes %s out of its groups, a group without tabs with it, and knows whether the file may still hold something", (_name, act, left, isChanged) => {
    keepAt(1_000, "First", tab("a", "https://example.com/a#part"), tab("b"));
    keepAt(2_000, "Second", tab("c", "https://example.com/a"));
    keepAt(3_000, "Third", tab("d", "https://other.example/d"));
    const before: readonly boolean[] = [store.isChanged, store.hasRemoved];
    again();

    act(store);

    expect(before).toEqual([true, false]);
    expect([groups(), store.isChanged, store.hasRemoved]).toEqual([left, isChanged, isChanged]);
  });

  it("reads a tab stored twice once, as the first of them, in the list and on its own", () => {
    keepAt(1_000, "First", tab("a"), tab("b"));
    const pages: readonly JsonObject[] = [["a", "One"], ["b", "Two"], ["a", "Three"]].map(([instance = "", title = ""]) => ({
      [Resources.pageField]: new ClosedPage(instance, `https://example.com/${title}`, title, null).toJson(), [Resources.groupHeldField]: true, [Resources.groupAskingField]: false, [Resources.openerColumn]: null
    }));
    database.run(Resources.writeTabGroupTabsStatement, JSON.stringify(pages), "First");

    expect([groupOf("First").tabs.map(t => t.page.title), store.findTab("a")?.page.title]).toEqual([["One", "Two"], "One"]);
  });

  it("keeps at most the hundred closed last", () => {
    fill();
    const hasRemoved: boolean = store.hasRemoved;
    keepAt(1_000, "Last", tab("a"));

    expect([hasRemoved, store.hasRemoved, store.list().length]).toEqual([false, true, Resources.maximumTabGroups]);
    expect([store.find("Group 1"), groups()[0], groups().at(-1)]).toEqual([null, "Last: a", "Group 2: a"]);
  });

  it("keeps the group that closes now also when the clock went back since the others closed", () => {
    fill();
    keepAt(0, "Now", tab("a"));

    expect([store.list().length, groups().at(-1), store.find("Group 1")]).toEqual([Resources.maximumTabGroups, "Now: a", null]);
  });

  it.each([["file", true, false], ["memory", false, true]] as const)("counts the groups in the %s alone, and none of them pushes out one of the others", (_name, isSaving, isOtherSaving) => {
    again(isOtherSaving);
    keepAt(0, "Other", tab("a"));
    again(isSaving);
    fill();
    keepAt(1_000, "Last", tab("a"));

    expect([store.list().length, store.find("Group 1"), groupOf("Group 2").isUnsaved, groupOf("Other").isUnsaved]).toEqual([Resources.maximumTabGroups + 1, null, !isSaving, isSaving]);
  });

  it.each([["file", true], ["memory", false]] as const)("counts a group that comes back into the full %s at its own place, so the oldest goes, also when that is the one that comes back", (_name, isSaving) => {
    again(isSaving);
    fill();
    const answers: boolean[] = [store.delete("Group 50")];
    keepAt(1_000, "Last", tab("a"));
    answers.push(store.restore("Group 50", 0));
    const middle: readonly unknown[] = [store.list().length, store.find("Group 1"), groups().at(-1), groups()[51]];
    answers.push(store.delete("Group 2"));
    keepAt(2_000, "Next", tab("a"));
    answers.push(store.restore("Group 2", 0));

    expect(answers).toEqual([true, true, true, false]);
    expect(middle).toEqual([Resources.maximumTabGroups, null, "Group 2: a", "Group 50: a"]);
    expect([store.list().length, store.find("Group 2"), groups().at(-1)]).toEqual([Resources.maximumTabGroups, null, "Group 3: a"]);
  });

  it.each([["file", true], ["memory", false]] as const)("lets the oldest go, not a newer one, when a group that comes back makes those in the %s too large", (_name, isSaving) => {
    const icon: string = `data:image/png;base64,${"A".repeat(Resources.maximumTabGroupLength - 1_000)}`;
    again(isSaving);
    keepAt(1_000, "First", tab("a", undefined, icon));
    keepAt(2_000, "Second", tab("b", undefined, icon));
    store.delete("Second");
    keepAt(3_000, "Third", tab("c", undefined, icon));
    store.restore("Second", 0);
    const second: readonly string[] = groups();
    store.delete("Second");
    keepAt(4_000, "Fourth", tab("d", undefined, icon));
    store.restore("Second", 0);

    expect([second, groups()]).toEqual([["Third: c", "Second: b"], ["Fourth: d", "Third: c"]]);
  });

  it.each([["saved", true], ["not saved", false]] as const)("gives a group that was %s back as it was, whatever the setting says by then", (_name, isSaving) => {
    again(isSaving);
    keepAt(1_000, "First", tab("a"));
    const first: StoredTabGroup = groupOf("First");
    again(!isSaving);
    store.delete("First");
    const deleted: readonly string[] = groups();
    store.restore("First", 0);

    expect([deleted, groupOf("First"), first.isUnsaved]).toEqual([[], first, !isSaving]);
  });

  it("gives no deleted group back that closed before the time, or that a cleaning reached, and says that nothing changed", () => {
    keepAt(1_000, "First", tab("a"));
    keepAt(2_000, "Second", tab("b"));
    store.delete("First");
    store.delete("Second");
    again();
    const listed: readonly (readonly string[])[] = [store.listRestorable(1_000), store.listRestorable(1_001)];
    store.restore("First", 1_001);
    const isChanged: boolean = store.isChanged;
    store.clean(2_001);
    const isCleaned: boolean = store.isChanged;
    store.restore("Second", 0);
    store.delete("Second");

    expect([listed, isChanged, groups(), memory.listDeleted()]).toEqual([[["Second", "First"], ["Second"]], false, [], []]);
    expect(isCleaned).toBe(true);
  });

  it("can give back only the hundred deleted last, and only as many as fit in what the groups may take", () => {
    fill();
    keepAt(1_000, "Last", tab("a"));
    for (const { id } of [...store.list()].reverse())
      store.delete(id);
    keepAt(0, "Group 1", tab("a"));
    store.delete("Group 1");
    const counted: readonly string[] = memory.listDeleted().map(t => t.id);
    const icon: string = `data:image/png;base64,${"A".repeat(Resources.maximumTabGroupLength - 1_000)}`;
    for (const name of ["Large", "Larger", "Largest"]) {
      keepAt(2_000, name, tab("a", undefined, icon));
      store.delete(name);
    }

    expect([counted.length, counted[0], counted[1], counted.at(-1)]).toEqual([Resources.maximumTabGroups, "Group 1", "Last", "Group 3"]);
    expect(memory.listDeleted().map(t => t.id)).toEqual(["Largest", "Larger"]);
  });

  it("lets the oldest groups go when all of them grow too large, keeps one that is too large alone without its icons, and refuses one that is still too large", () => {
    const icon: string = `data:image/png;base64,${"A".repeat(Resources.maximumTabGroupLength - 1_000)}`;
    keepAt(1_000, "First", tab("a", undefined, icon));
    keepAt(2_000, "Second", tab("b", undefined, icon));
    keepAt(3_000, "Small", tab("c"));
    const kept: readonly string[] = groups();
    keepAt(4_000, "Third", tab("d", undefined, icon));
    const left: readonly string[] = groups();
    keepAt(5_000, "Large", tab("e", undefined, icon), tab("f", undefined, icon));

    expect([kept, left]).toEqual([["Small: c", "Second: b", "First: a"], ["Third: d", "Small: c", "Second: b"]]);
    expect(groupOf("Large").tabs).toEqual([tab("e"), tab("f")].map(t => new ClosedTab(t.page, false, false, 5_000, null)));
    const before: readonly string[] = groups();
    expect(() => keepAt(6_000, "Refused", tab("g", `https://example.com/${"a".repeat(Resources.maximumTabGroupLength)}`))).toThrow(TabGroupTooLargeException);
    expect(groups()).toEqual(before);
  });
});
