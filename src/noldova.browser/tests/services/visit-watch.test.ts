/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FakeModuleLog } from "@noldova/desktop.runtime/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TabOpener } from "../../src/enums/tab-opener.ts";
import { FrameFacts } from "../../src/models/frame-facts.ts";
import { DatabaseHoldStore } from "../../src/services/database-hold-store.ts";
import { DatabaseOriginStore } from "../../src/services/database-origin-store.ts";
import { History } from "../../src/services/history.ts";
import { VisitWatch } from "../../src/services/visit-watch.ts";
import { WorkspaceOrigins } from "../../src/services/workspace-origins.ts";
import type { JsonObject } from "../../src/types/json-value.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

const ONE: string = "https://example.com/one";
const TWO: string = "https://example.com/two";

describe("VisitWatch", () => {
  let surface: ScriptedViews;
  let database: SqliteModuleDatabase;
  let origins: WorkspaceOrigins;
  let watch: VisitWatch;
  // What the history was asked to do, in order.
  let done: string[];
  // For each entry it was asked to add, whether a page did so by itself.
  let byPage: boolean[];
  // The tabs it told of a shown page.
  let shown: string[];

  beforeEach(() => {
    vi.useFakeTimers();
    surface = new ScriptedViews(["view-1", "view-2"]);
    surface.instances.set("view-1", "page-1");
    surface.instances.set("view-2", "page-2");
    surface.profileKeys.set("view-1", "links");
    surface.profileKeys.set("view-2", "links");
    database = new SqliteModuleDatabase([...DatabaseOriginStore.migrations, DatabaseHoldStore.migration]);
    origins = new WorkspaceOrigins(surface.webViews, new DatabaseOriginStore(database), new DatabaseHoldStore(database), []);
    const history: History = new History("unused", () => true, () => undefined, () => undefined, () => undefined, new FakeModuleLog());
    done = [];
    byPage = [];
    shown = [];
    vi.spyOn(history, "add").mockImplementation((t, isByPage) => {
      done.push(`add ${t.url}`);
      byPage.push(isByPage === true);
    });
    vi.spyOn(history, "move").mockImplementation((from, to) => void done.push(`move ${from.url} ${to.url}`));
    vi.spyOn(history, "name").mockImplementation((visit, title) => void done.push(`name ${visit.url} ${title}`));
    vi.spyOn(history, "writeIcon").mockImplementation(host => void done.push(`icon ${host}`));
    watch = new VisitWatch(surface.webViews, origins, history, () => "main", t => void shown.push(t));
    watch.follow("view-1", "page-1", true);
  });

  afterEach(() => {
    watch[Symbol.dispose]();
    database[Symbol.dispose]();
    vi.useRealTimers();
  });

  function begin(url: string, navigationType: string = "differentDocument", frameId: string = "main"): void {
    surface.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId, url, loaderId: "loader", navigationType });
  }

  function ask(url: string): void {
    surface.emitProtocolEvent("view-1", "Page.frameRequestedNavigation", { frameId: "main", url, reason: "scriptInitiated", disposition: "currentTab" });
  }

  function commit(url: string, change: JsonObject = {}): void {
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url, ...change }, type: "Navigation" });
  }

  function shownAt(url: string, failedUrl: string | null = null): FrameFacts {
    return new FrameFacts(url, new URL(url).origin, "loader", "main", failedUrl);
  }

  function load(url: string, navigationType?: string): void {
    begin(url, navigationType);
    commit(url);
  }

  // The person types the address, or picks its row.
  function choose(url: string): void {
    watch.expectChosen("page-1", url);
    load(url);
  }

  function moveTo(url: string): void {
    surface.emitProtocolEvent("view-1", "Page.navigatedWithinDocument", { frameId: "main", url, navigationType: "historyApi" });
  }

  it("adds each page a load of the person's shows, at the address a redirect ends at", () => {
    load(ONE);
    begin("https://example.com/go");
    commit(TWO, { urlFragment: "#top" });
    load(ONE);

    expect(done).toEqual([`add ${ONE}`, `add ${TWO}`, `add ${ONE}`]);
  });

  it.each(["reload", "reloadBypassingCache", "restore", "restoreWithPost", "historyDifferentDocument"])("adds nothing for a %s, whose later title still names the entry", type => {
    load(ONE, type);
    watch.noteTitle("view-1", ONE, "One");

    expect(done).toEqual([`name ${ONE} One`]);
  });

  it("adds nothing as a restored tab shows its page again, and the next page", () => {
    watch.expectKept("page-1", ONE);
    load(ONE);
    load(ONE);
    watch.expectKept("page-1", TWO);
    watch.forgetPage("page-1");
    load(TWO);

    expect(done).toEqual([`add ${ONE}`, `add ${TWO}`]);
  });

  it("adds nothing for a page that failed, one that isn't on the web, a load without a page, or a frame in the page", () => {
    begin("https://down.example/");
    commit("chrome-error://chromewebdata/", { unreachableUrl: "https://down.example/" });
    load("about:blank");
    begin("https://example.com/file");
    begin(ONE, "differentDocument", "inner");
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "inner", parentId: "main", url: ONE } });
    surface.emitProtocolEvent("view-1", "Page.loadEventFired", { timestamp: 1 });
    surface.emitProtocolEvent("view-1", "Page.frameStoppedLoading", { frameId: "main" });
    moveTo("about:blank");
    vi.advanceTimersByTime(5_000);

    expect(done).toEqual([]);
  });

  it("counts no load an agent started, also when the person takes the tab over before the page comes, and the next one", async () => {
    await origins.holdAsync("page-1", "view-1", "links");
    begin(ONE);
    await origins.releaseAsync("page-1");
    commit(ONE);
    watch.noteTitle("view-1", ONE, "One");
    moveTo(`${ONE}/a`);
    vi.advanceTimersByTime(5_000);
    load(TWO);
    const before: readonly string[] = [...done];
    choose(TWO);

    expect([before, done]).toEqual([[], [`add ${TWO}`]]);
  });

  it("counts no load that a page asks for which an agent opened, until the person presses a link there, whether the press or the load is known first", async () => {
    await origins.holdAsync("page-1", "view-1", "links");
    load(ONE);
    await origins.releaseAsync("page-1");
    for (const name of ["a", "b"]) {
      ask(`${ONE}/${name}`);
      load(`${ONE}/${name}`);
    }
    const before: readonly string[] = [...done];
    ask(TWO);
    begin(TWO);
    watch.notePress("view-1", TWO);
    commit(TWO);
    ask(`${TWO}/next`);
    load(`${TWO}/next`);

    expect([before, done]).toEqual([[], [`add ${TWO}`, `add ${TWO}/next`]]);
  });

  it("counts no load during which an agent began to act, whether it still does or has ended", async () => {
    begin(ONE);
    await origins.holdAsync("page-1", "view-1", "links");
    commit(ONE);
    begin(TWO);
    await origins.releaseAsync("page-1");
    begin(TWO);
    await origins.holdAsync("page-1", "view-1", "links");
    await origins.releaseAsync("page-1");
    commit(TWO);

    expect(done).toEqual([]);
  });

  it("takes no title, icon or move of the person's own page while an agent acts there, nor after, until the person goes on there", async () => {
    load(ONE);
    moveTo(`${ONE}/a`);
    await origins.holdAsync("page-1", "view-1", "links");
    vi.advanceTimersByTime(5_000);
    watch.noteTitle("view-1", `${ONE}/a`, "Agent's");
    watch.noteIcon("page-1", ONE, "icon");
    moveTo(`${ONE}/b`);
    await origins.releaseAsync("page-1");
    moveTo(`${ONE}/c`);
    vi.advanceTimersByTime(5_000);
    const before: readonly string[] = [...done];
    await origins.resumeAsync("page-1");
    moveTo(`${ONE}/d`);
    vi.advanceTimersByTime(2_000);

    expect([before, done.slice(1)]).toEqual([[`add ${ONE}`], [`add ${ONE}/d`]]);
  });

  it("counts nothing in a page that opened from a tab an agent acts in, until the person goes on there", async () => {
    await origins.holdAsync("page-2", "view-2", "links");
    origins.noteOpening("page-1", "page-2");
    commit(ONE);
    await origins.resumeAsync("page-1");
    load(TWO);

    expect(done).toEqual([`add ${TWO}`]);
  });

  it("counts a new view's first page when its load began unseen, but not a later one's, nor one in a view that was open before", () => {
    commit(ONE);
    commit(TWO);
    watch.follow("view-2", "page-2", false);
    surface.emitProtocolEvent("view-2", "Page.frameNavigated", { frame: { id: "main", url: TWO } });

    expect(done).toEqual([`add ${ONE}`]);
  });

  it("adds the page a new view shows whose load it never told of, named by its title, and goes on with the load that began since", () => {
    watch.noteTitle("view-1", ONE, "One");
    begin(TWO);
    watch.meet("view-1", shownAt(ONE));
    commit(TWO);
    load(ONE);

    expect(done).toEqual([`add ${ONE}`, `name ${ONE} One`, `add ${TWO}`, `add ${ONE}`, `name ${ONE} One`]);
  });

  it("adds no such page for a view that shows none yet, a failed one, one that told of a page, one that was open before or one it doesn't follow", () => {
    watch.meet("view-1", shownAt("about:blank"));
    commit(ONE);
    watch.meet("view-1", shownAt(TWO));
    watch.follow("view-2", "page-2", true);
    watch.meet("view-2", shownAt("chrome-error://chromewebdata/", TWO));
    watch.forget("view-2");
    watch.follow("view-2", "page-2", false);
    watch.meet("view-2", shownAt(TWO));
    watch.meet("view-3", shownAt(TWO));

    expect(done).toEqual([`add ${ONE}`]);
  });

  it("adds no such page an agent opened, nor one a restored tab shows again, and then the next page of each", async () => {
    await origins.holdAsync("page-1", "view-1", "links");
    await origins.releaseAsync("page-1");
    watch.meet("view-1", shownAt(ONE));
    watch.expectKept("page-2", `${ONE}#part`);
    watch.follow("view-2", "page-2", true);
    watch.meet("view-2", shownAt(ONE));
    const before: readonly string[] = [...done];
    choose(TWO);
    surface.emitProtocolEvent("view-2", "Page.frameStartedNavigating", { frameId: "main", url: ONE, navigationType: "differentDocument" });
    surface.emitProtocolEvent("view-2", "Page.frameNavigated", { frame: { id: "main", url: ONE } });

    expect([before, done]).toEqual([[], [`add ${TWO}`, `add ${ONE}`]]);
  });

  it("keeps a restored tab's address for the page that came unseen when another load began since, and drops it with whatever page came first but an empty one", () => {
    watch.expectKept("page-1", ONE);
    begin(TWO);
    watch.meet("view-1", shownAt(ONE));
    commit(TWO);
    const unseen: readonly string[] = [...done];
    watch.forget("view-1");
    watch.follow("view-1", "page-1", true);
    watch.expectKept("page-1", ONE);
    load("about:blank");
    load(ONE);
    const empty: readonly string[] = [...done];
    load(ONE);
    watch.expectKept("page-1", ONE);
    load(TWO);
    load(ONE);

    expect([unseen, empty, done]).toEqual([[`add ${TWO}`], [`add ${TWO}`], [`add ${TWO}`, `add ${ONE}`, `add ${TWO}`, `add ${ONE}`]]);
  });

  it("adds the first page of a tab that comes back and never showed one, as a page's own where a page opened the tab by itself", () => {
    watch.follow("view-2", "page-2", true);
    const before: readonly unknown[] = [watch.unseenFrom("page-1"), watch.unseenFrom("page-3")];
    watch.expectOpenedByPage("page-3");
    const waiting: TabOpener | null = watch.unseenFrom("page-3");
    begin(ONE);
    commit("chrome-error://chromewebdata/", { unreachableUrl: ONE });
    const failed: readonly unknown[] = [watch.unseenFrom("page-1"), [...shown]];
    load(ONE);
    const seen: readonly unknown[] = [watch.unseenFrom("page-1"), [...shown]];
    for (const [opener, instance] of [[TabOpener.Person, "page-4"], [TabOpener.Page, "page-5"], [null, "page-6"]] as const) {
      watch.forget("view-1");
      watch.expectBack(instance, TWO, opener);
      surface.instances.set("view-1", instance);
      watch.follow("view-1", instance, true);
      expect(watch.unseenFrom(instance)).toBe(opener);
      load(TWO);
    }

    expect([before, waiting, failed, seen]).toEqual([[TabOpener.Person, TabOpener.Person], TabOpener.Page, [TabOpener.Person, []], [null, ["page-1"]]]);
    expect([done, byPage]).toEqual([[`add ${ONE}`, `add ${TWO}`, `add ${TWO}`], [false, false, true]]);
  });

  it("adds the address of a restored tab's page that failed unseen, once the person opens it again", () => {
    watch.expectKept("page-1", ONE);
    watch.meet("view-1", shownAt("chrome-error://chromewebdata/", ONE));
    load(ONE);

    expect(done).toEqual([`add ${ONE}`]);
  });

  it("counts a load as a page's when nothing says that the person chose it, as when a frame of another site sends the whole tab on", () => {
    load(ONE);
    load(TWO);
    watch.expectChosen("page-1", ONE);
    load(TWO);
    load(`${ONE}#top`);
    load(ONE);
    watch.expectChosen("page-1", TWO);
    ask(TWO);
    load(TWO);
    begin(ONE);
    watch.notePress("view-1", ONE);
    commit(ONE);
    watch.expectChosen("page-1", TWO);
    watch.forgetPage("page-1");
    load(TWO);

    expect([done, byPage]).toEqual([[ONE, TWO, TWO, ONE, ONE, TWO, ONE, TWO].map(t => `add ${t}`), [false, true, true, false, true, false, false, true]]);
  });

  it("holds who opened a tab until a page shows, whatever failed there before", () => {
    const failed: JsonObject = { unreachableUrl: ONE };
    watch.expectOpenedByPage("page-2");
    watch.follow("view-2", "page-2", true);
    for (const viewId of ["view-1", "view-2"]) {
      surface.emitProtocolEvent(viewId, "Page.frameStartedNavigating", { frameId: "main", url: ONE, navigationType: "differentDocument" });
      surface.emitProtocolEvent(viewId, "Page.frameNavigated", { frame: { id: "main", url: "chrome-error://chromewebdata/", ...failed } });
      for (const url of [ONE, TWO]) {
        surface.emitProtocolEvent(viewId, "Page.frameStartedNavigating", { frameId: "main", url, navigationType: "differentDocument" });
        surface.emitProtocolEvent(viewId, "Page.frameNavigated", { frame: { id: "main", url } });
      }
    }

    expect([done, byPage]).toEqual([[ONE, TWO, ONE, TWO].map(t => `add ${t}`), [false, true, true, true]]);
  });

  it("counts what a restored tab opens after its page failed as a page's, unless the person chose it", () => {
    watch.forget("view-1");
    for (const isChosen of [false, true]) {
      watch.expectKept("page-1", ONE);
      watch.follow("view-1", "page-1", true);
      begin(ONE);
      commit("chrome-error://chromewebdata/", { unreachableUrl: ONE });
      if (isChosen)
        choose(TWO);
      else
        load(TWO);
      watch.forget("view-1");
    }

    expect([done, byPage]).toEqual([[`add ${TWO}`, `add ${TWO}`], [true, false]]);
  });

  it("counts the first page of a tab that a page opened by itself as the page's, and one the person chooses there as their own", () => {
    watch.expectOpenedByPage("page-1");
    watch.follow("view-2", "page-2", true);
    const other = (method: string, params: JsonObject): void => surface.emitProtocolEvent("view-2", method, params);
    begin(ONE);
    commit(ONE);
    watch.forget("view-1");
    watch.follow("view-1", "page-1", true);
    commit("about:blank");
    begin(ONE);
    commit(TWO);
    choose(ONE);
    other("Page.frameNavigated", { frame: { id: "main", url: TWO }, type: "Navigation" });

    expect([done, byPage]).toEqual([[`add ${ONE}`, `add ${TWO}`, `add ${ONE}`, `add ${TWO}`], [false, true, false, false]]);
  });

  it("counts such a page as the page's when its load came unseen, and forgets a tab that is gone before it opened", () => {
    watch.expectOpenedByPage("page-2");
    watch.follow("view-2", "page-2", true);
    watch.meet("view-2", shownAt(ONE));
    watch.forget("view-2");
    watch.expectOpenedByPage("page-2");
    watch.forgetPage("page-2");
    watch.follow("view-2", "page-2", true);
    watch.meet("view-2", shownAt(TWO));

    expect(byPage).toEqual([true, false]);
  });

  it("follows a view that was open before by the main frame its frame tree named", () => {
    watch.follow("view-2", "page-2", false);
    watch.expectChosen("page-2", TWO);
    for (const frameId of ["inner", "main"])
      surface.emitProtocolEvent("view-2", "Page.frameStartedNavigating", { frameId, url: frameId === "main" ? TWO : ONE, navigationType: "differentDocument" });
    surface.emitProtocolEvent("view-2", "Page.frameNavigated", { frame: { id: "main", url: TWO } });

    expect(done).toEqual([`add ${TWO}`]);
  });

  it("adds a move within the page once its address stood for two seconds, and none for the part after # or a step back", () => {
    load(ONE);
    moveTo(`${ONE}#top`);
    moveTo(`${ONE}?v=1`);
    vi.advanceTimersByTime(1_999);
    moveTo(`${ONE}?v=2`);
    vi.advanceTimersByTime(2_000);
    begin(`${ONE}?v=1`, "historySameDocument");
    moveTo(`${ONE}?v=1`);
    watch.noteTitle("view-1", `${ONE}?v=1`, "First");
    vi.advanceTimersByTime(2_000);

    expect(done).toEqual([`add ${ONE}`, `add ${ONE}?v=2`, `name ${ONE}?v=1 First`]);
  });

  it("drops a move that waits when another page comes, the person removes entries or the view closes", () => {
    load(ONE);
    moveTo(`${ONE}?v=1`);
    load(TWO);
    moveTo(`${TWO}?v=1`);
    watch.dropMoves();
    moveTo(`${TWO}?v=2`);
    watch.forget("view-1");
    watch.forget("view-1");
    vi.advanceTimersByTime(5_000);

    expect([done, surface.protocolListenerCount]).toEqual([[`add ${ONE}`, `add ${TWO}`], 0]);
  });

  it("lets a page add twenty entries by itself, then moves the tab's last one on, while the person's own always count", () => {
    load(ONE);
    for (let index: number = 0; index < 22; index++) {
      ask(`${TWO}/${index}`);
      load(`${TWO}/${index}`);
    }
    const first: readonly string[] = done.splice(0);
    ask(`${TWO}/x`);
    begin(`${TWO}/x`);
    watch.notePress("view-1", `${TWO}/x`);
    commit(`${TWO}/x`);
    ask(`${TWO}/y`);
    watch.notePress("view-1", `${TWO}/y`);
    load(`${TWO}/y`);
    choose(`${TWO}/z`);

    expect([first.filter(t => t.startsWith("add")).length, first.slice(-2)]).toEqual([21, [`move ${TWO}/19 ${TWO}/20`, `move ${TWO}/20 ${TWO}/21`]]);
    expect(done).toEqual([`add ${TWO}/x`, `add ${TWO}/y`, `add ${TWO}/z`]);
    expect(byPage).toEqual([false, ...Array.from({ length: 20 }, () => true), false, false, false]);
  });

  it("adds nothing beyond the twenty when the tab has no entry to move on", () => {
    for (let index: number = 0; index < 20; index++) {
      ask(`${TWO}/${index}`);
      load(`${TWO}/${index}`);
    }
    load("about:blank");
    ask(ONE);
    load(ONE);

    expect(done).toHaveLength(20);
  });

  it("names an entry by its page's title, whether that comes before or after the page, and never by its address", () => {
    begin(ONE);
    watch.noteTitle("view-1", ONE, "example.com/one");
    watch.noteTitle("view-1", ONE, "One");
    commit(ONE);
    watch.noteTitle("view-1", ONE, "One, later");
    watch.noteTitle("view-1", TWO, "Two");
    watch.noteTitle("view-1", "https://example.com/", "example.com");
    watch.noteTitle("view-1", "about:blank", "Blank");
    watch.noteTitle("view-9", ONE, "Other");

    expect(done).toEqual([`add ${ONE}`, `name ${ONE} One`, `name ${ONE} One, later`]);
  });

  it("gives a site its icon", () => {
    watch.noteIcon("page-1", ONE, "icon");
    watch.noteIcon("page-1", "about:blank", "icon");
    watch.noteIcon("page-9", ONE, "icon");
    watch.notePress("view-9", ONE);
    watch.follow("view-1", "page-1", true);

    expect([done, surface.protocolListenerCount]).toEqual([["icon example.com"], 1]);
  });
});
