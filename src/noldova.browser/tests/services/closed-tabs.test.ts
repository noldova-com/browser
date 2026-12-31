/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPage, ClosedPageListing } from "@noldova/browser.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { ClosedTab } from "../../src/models/closed-tab.ts";
import { ClosedTabs } from "../../src/services/closed-tabs.ts";

describe("ClosedTabs", () => {
  let told: number;
  let failure: Error | null;
  let tabs: ClosedTabs;

  beforeEach(() => {
    told = 0;
    failure = null;
    tabs = new ClosedTabs(() => {
      if (!Object.isNull(failure))
        throw failure;
    }, () => told++);
  });

  function tabOf(instance: string, url: string = "https://example.com/", closedAt: number = 0): ClosedTab {
    return new ClosedTab(new ClosedPage(instance, url, instance, null), false, false, closedAt, null);
  }

  function instances(): string {
    return tabs.listing.pages.map(t => t.instance).join(" ");
  }

  it("keeps the 25 closed last, the last one first, and each tab once", () => {
    for (let index: number = 1; index <= 27; index++)
      tabs.add(tabOf(String(index)));
    const many: string = instances();
    tabs.add(tabOf("20"));

    expect(many).toBe(Array.from({ length: 25 }, (_, index) => String(27 - index)).join(" "));
    expect([tabs.listing.pages.length, instances().slice(0, 8), instances().split(" ").filter(t => t === "20").length]).toEqual([25, "20 27 26", 1]);
  });

  it("puts the tabs from last time on top in their order, all of them, and keeps them as more are closed", () => {
    tabs.add(tabOf("before"));
    const last: readonly string[] = Array.from({ length: 30 }, (_, index) => `last-${String(index)}`);
    tabs.putAway(last.map(t => tabOf(t)));
    const put: string = instances();
    tabs.add(tabOf("after"));
    tabs.putAway([]);

    expect([put, instances(), told]).toEqual([[...last, "before"].join(" "), ["after", ...last, "before"].join(" "), 3]);
  });

  it("finds a tab by its instance and the one closed last without one, and none that is gone", () => {
    const first: ClosedTab = tabOf("first");
    const last: ClosedTab = tabOf("last");
    tabs.add(first);
    tabs.add(last);
    const found: readonly (ClosedTab | null)[] = [tabs.find("first"), tabs.find(null), tabs.find("other")];
    tabs.remove(last);

    expect(found).toEqual([first, last, null]);
    expect([tabs.find(null), tabs.find("last"), tabs.listing]).toEqual([first, null, new ClosedPageListing([first.page])]);
  });

  it("clears only the tabs closed since a time, also when an older one has the same address", () => {
    for (const closedAt of [1, 2, 3])
      tabs.add(tabOf(String(closedAt), "https://example.com/", closedAt));
    tabs.clear(4);
    const all: string = instances();
    tabs.clear(2);

    expect([all, instances(), told]).toEqual(["3 2 1", "1", 4]);
  });

  it("removes a page's tabs, a site's or all of them, and tells only of a change", () => {
    tabs.add(tabOf("a", "https://one.example/a"));
    tabs.add(tabOf("b", "https://two.example/"));
    tabs.add(tabOf("c", "https://one.example/c"));
    tabs.removeSite("one.example");
    const left: string = instances();
    tabs.removeSite("one.example");
    const toldOfSite: number = told;
    tabs.add(tabOf("d", "https://two.example/d"));
    tabs.add(tabOf("e", "https://two.example/#part"));
    tabs.add(tabOf("f", "https://two.example/#part"));
    tabs.removePage("https://two.example/");
    const other: string = instances();
    tabs.clear(null);
    tabs.clear(null);

    expect([left, toldOfSite, other, instances(), told]).toEqual(["b", 4, "d", "", 9]);
  });

  it.each([["fails", "later two one before"], ["succeeds", "later before"]])("keeps the tabs in the order they closed in when another closes while a group is saved, which %s, also in the same millisecond", (outcome, expected) => {
    tabs.add(tabOf("before"));
    tabs.setAside(tabOf("one"));
    tabs.setAside(tabOf("two"));
    tabs.add(tabOf("later"));
    const group: ReadonlySet<string> = new Set(["one", "two"]);
    if (outcome === "fails")
      tabs.addAside(group);
    else
      tabs.dropAside(group);

    expect([instances(), tabs.find(null)?.page.instance]).toEqual([expected, "later"]);
  });

  it("lets the oldest fall off when the tabs of a group that wasn't saved come among newer ones", () => {
    for (let index: number = 1; index <= 24; index++)
      tabs.add(tabOf(`old-${String(index)}`));
    tabs.setAside(tabOf("aside"));
    for (let index: number = 1; index <= 24; index++)
      tabs.add(tabOf(`new-${String(index)}`));
    tabs.addAside(new Set(["aside"]));

    expect(instances()).toBe([...Array.from({ length: 24 }, (_, index) => `new-${String(24 - index)}`), "aside"].join(" "));
  });

  it("shows a tab set aside only once it is added, and drops one whose group is saved, and any the person clears meanwhile", () => {
    tabs.add(tabOf("closed"));
    for (const [instance, url] of [["saved", undefined], ["first", undefined], ["last", undefined], ["page", "https://page.example/"], ["site", "https://site.example/"]] as const)
      tabs.setAside(tabOf(instance, url));
    tabs.dropAside(new Set(["saved"]));
    tabs.removePage("https://page.example/");
    tabs.removeSite("site.example");
    const whileAside: readonly unknown[] = [instances(), told];
    tabs.addAside(new Set(["saved", "first", "last", "page", "site"]));
    const added: readonly unknown[] = [instances(), told];
    tabs.setAside(tabOf("cleared"));
    tabs.clear(null);
    tabs.addAside(new Set(["cleared"]));

    expect([whileAside, added, instances()]).toEqual([["closed", 1], ["last first closed", 2], ""]);
  });

  it("stays as it was, without a word, when what leaves it can't be settled, and removes it the next time", () => {
    tabs.add(tabOf("a"));
    failure = new Error("disk I/O error");
    expect(() => tabs.clear(null)).toThrow(failure);
    const kept: readonly (number | string)[] = [instances(), told];
    failure = null;
    tabs.clear(null);

    expect([kept, instances(), told]).toEqual([["a", 1], "", 2]);
  });
});
