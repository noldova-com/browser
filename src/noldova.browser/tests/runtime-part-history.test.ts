/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, ClosedPage, HistoryListing, PageRecord, SiteIcon, SiteZooms } from "@noldova/browser.protocol";
import { ShellClients, WebViewEventKind } from "@noldova/desktop.protocol";
import { type IMethodHandler, NotificationHandle, RequestContext } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { KeptTabsNotClearedException } from "../src/exceptions/kept-tabs-not-cleared.exception.ts";
import { WindowRequestUnreadException } from "../src/exceptions/window-request-unread.exception.ts";
import { RuntimePart } from "../src/runtime-part.ts";
import { DatabaseAskingStore } from "../src/services/database-asking-store.ts";
import { DatabaseHoldStore } from "../src/services/database-hold-store.ts";
import { DatabasePageStore } from "../src/services/database-page-store.ts";
import { HistoryDatabase } from "../src/services/history-database.ts";
import { History } from "../src/services/history.ts";
import type { JsonValue } from "../src/types/json-value.ts";
import { CodedError } from "./fixtures/coded-error.fixture.ts";
import { BrowserContext, writtenTo } from "./fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const CHAT: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const OWN: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const UNSEEN: string = "5a1d7e90-2b3c-4d5e-8f60-718293a4b5c6";
const CLOSED: string = "9c8b7a65-4d3e-4f21-a0b9-c8d7e6f5a4b3";
const ICON: string = "data:image/png;base64,iVBORw0KGgo=";

describe("RuntimePart's history", () => {
  let surface: ScriptedViews;
  let context: BrowserContext;
  let part: RuntimePart;

  // A chat's page in view-1 and the person's own tab in view-2, which opens under the part.
  beforeEach(async () => {
    surface = new ScriptedViews(["view-1"]);
    surface.instances.set("view-1", CHAT);
    surface.instances.set("view-2", OWN);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    surface.serveWorlds();
    surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "about:blank", securityOrigin: "null" } } });
    context = new BrowserContext(surface);
    part = new RuntimePart();
    await part.activateAsync(context);
    surface.open("view-2", "links");
  });

  afterEach(() => part.deactivateAsync());

  function requestAsync(method: string, payload: JsonValue): Promise<JsonValue> {
    const handler: IMethodHandler | undefined = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new MissingPartError(`method ${method} the part registered`);
    return handler.handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 1, 1));
  }

  async function listAsync(method: string = BrowserMethods.readHistory, text: string = ""): Promise<HistoryListing> {
    return HistoryListing.fromJson(await requestAsync(method, { text, before: null }));
  }

  async function urlsAsync(): Promise<readonly string[]> {
    return (await listAsync()).visits.map(t => t.url);
  }

  function load(url: string, viewId: string = "view-2"): void {
    surface.emitProtocolEvent(viewId, "Page.frameStartedNavigating", { frameId: "main", url, loaderId: "loader", navigationType: "differentDocument" });
    surface.emitProtocolEvent(viewId, "Page.frameNavigated", { frame: { id: "main", url }, type: "Navigation" });
  }

  it("keeps the pages of the person's own tab with their titles and icons, none of a chat's page, and tells every window without an address", async () => {
    load("https://example.com/a");
    load("https://chat.example/", "view-1");
    surface.emitViewEvent("view-2", WebViewEventKind.State, { address: "https://example.com/a", title: "Garden", isLoading: false, canGoBack: false, canGoForward: false });
    await requestAsync(BrowserMethods.rememberPage, { instance: OWN, profileKey: "links", url: "https://example.com/a", image: ICON });
    await requestAsync(BrowserMethods.rememberPage, { instance: OWN, profileKey: "links", url: "https://example.com/a" });

    expect(await listAsync()).toEqual(new HistoryListing([expect.objectContaining({ url: "https://example.com/a", title: "Garden" })], [new SiteIcon("example.com", ICON)], false));
    expect((await listAsync(BrowserMethods.suggestVisits, "gar")).visits).toHaveLength(1);
    expect([context.events.get(BrowserEvents.historyChanged), context.events.get(BrowserEvents.historyRemoved)]).toEqual([[null, null, null], []]);
  });

  it("keeps the first page of a new tab whose load came before its view told of loads", async () => {
    surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "https://example.com/first", securityOrigin: "https://example.com" } } });
    surface.instances.set("view-3", "late");
    surface.open("view-3", "links");

    await vi.waitFor(async () => expect(await urlsAsync()).toEqual(["https://example.com/first"]));
  });

  it("keeps the next page the person goes to in a tab that was open before the part started", async () => {
    await part.deactivateAsync();
    surface.profileKeys.set("view-1", "links");
    context = new BrowserContext(surface);
    part = new RuntimePart();
    await part.activateAsync(context);
    load("https://example.com/unexplained", "view-1");
    const before: readonly string[] = await urlsAsync();
    surface.emitViewEvent("view-1", WebViewEventKind.LinkPressed, { address: "https://example.com/next" });
    load("https://example.com/next", "view-1");

    expect([before, await urlsAsync()]).toEqual([[], ["https://example.com/next"]]);
  });

  it("adds nothing for a tab that is shown again, one the app closed and forgot, or while the person has it off", async () => {
    new DatabasePageStore(context.database).write(new PageRecord(OWN, "links", "https://example.com/kept"));
    await requestAsync(BrowserMethods.claimPage, { instance: OWN });
    load("https://example.com/kept");
    context.changeSetting("browser.saveHistory", false);
    load("https://example.com/off");
    context.changeSetting("browser.saveHistory", true);
    await requestAsync(BrowserMethods.claimPage, { instance: OWN });
    await requestAsync(BrowserMethods.forgetPage, { instance: OWN });
    load("https://example.com/kept?again");
    surface.close("view-2");
    load("https://example.com/closed");

    expect(await urlsAsync()).toEqual(["https://example.com/kept?again"]);
  });

  it.each([false, true])("adds the first page of a tab that never showed one, once, after a restart and once it closed, as a page's own only when a page opened the tab by itself, %j", async isByPage => {
    const add = vi.spyOn(History.prototype, "add");
    const restartAsync = async (): Promise<void> => {
      await part.deactivateAsync();
      surface = new ScriptedViews([]);
      surface.acknowledge(...ScriptedViews.emptyReplies);
      surface.serveWorlds();
      surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "about:blank", securityOrigin: "null" } } });
      context = new BrowserContext(surface, context.database);
      part = new RuntimePart();
      await part.activateAsync(context);
    };
    const show = (instance: string, url: string, viewId: string): void => {
      surface.instances.set(viewId, instance);
      surface.open(viewId, "links");
      load(url, viewId);
    };
    const [kept, closed]: readonly [string, string] = ["https://kept.example/roses", "https://closed.example/tulips"];
    for (const [instance, url] of [[UNSEEN, kept], [CLOSED, closed]] as const) {
      await requestAsync(BrowserMethods.openFromPage, { instance, opener: OWN, isByPage });
      await requestAsync(BrowserMethods.rememberPage, { instance, profileKey: "links", url });
    }
    await requestAsync(BrowserMethods.forgetPage, { instance: CLOSED, title: "" });
    const reopened: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.reopenClosedPage, { instance: CLOSED }));
    show(reopened.instance, closed, "view-3");
    const first: readonly string[] = await urlsAsync();
    await restartAsync();
    await requestAsync(BrowserMethods.claimPage, { instance: UNSEEN });
    show(UNSEEN, kept, "view-4");
    const second: readonly string[] = await urlsAsync();
    await restartAsync();
    await requestAsync(BrowserMethods.claimPage, { instance: UNSEEN });
    show(UNSEEN, kept, "view-5");

    const last: readonly string[] = await urlsAsync();
    const added: readonly (readonly unknown[])[] = add.mock.calls.map(([visit, byPage]) => [visit.url, byPage === true]);
    add.mockRestore();

    expect([first, second, last, added]).toEqual([[closed], [kept], [], [[closed, isByPage], [kept, isByPage]]]);
  });

  it.each([true, false])("knows who opened a tab nobody has looked at when only this part starts again and the window names its tabs, by a page itself: %s", async isByPage => {
    const url: string = "https://kept.example/roses";
    await requestAsync(BrowserMethods.openFromPage, { instance: UNSEEN, opener: OWN, isByPage });
    await requestAsync(BrowserMethods.rememberPage, { instance: UNSEEN, profileKey: "links", url });
    await part.deactivateAsync();
    surface = new ScriptedViews([]);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    surface.serveWorlds();
    surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "about:blank", securityOrigin: "null" } } });
    context = new BrowserContext(surface, context.database);
    part = new RuntimePart();
    await part.activateAsync(context);
    const add = vi.spyOn(History.prototype, "add");
    await requestAsync(BrowserMethods.holdPages, { instances: [UNSEEN] });
    surface.instances.set("view-3", UNSEEN);
    surface.open("view-3", "links");
    load(url, "view-3");
    const added: readonly (readonly unknown[])[] = add.mock.calls.map(([visit, byPage]) => [visit.url, byPage === true]);
    add.mockRestore();

    expect(added).toEqual([[url, isByPage]]);
  });

  it("logs that it couldn't note a tab's first page, which the history still gets", async () => {
    await requestAsync(BrowserMethods.rememberPage, { instance: OWN, profileKey: "links", url: "https://example.com/a" });
    context.database.failNext("run", new CodedError("The disk is full.", "ERR_SQLITE_ERROR"));
    load("https://example.com/a");

    expect([await urlsAsync(), writtenTo(context.log)])
      .toEqual([["https://example.com/a"], ["A tab's first page wasn't noted, so the history may get it again after a restart: Error: The disk is full."]]);
  });

  it("removes an entry, a site or everything, and completes a cleared site again once the person types or presses its address", async () => {
    for (const path of ["one.example/a", "one.example/b", "two.example/"]) {
      await requestAsync(BrowserMethods.allowTypedAddress, { profileKey: "links", url: `https://${path}` });
      load(`https://${path}`);
    }
    const { visits }: HistoryListing = await listAsync();
    expect(await requestAsync(BrowserMethods.removeVisit, { id: visits.find(t => t.url === "https://one.example/b")?.id ?? 0 })).toBeNull();
    const afterEntry: readonly string[] = await urlsAsync();
    expect(await requestAsync(BrowserMethods.removeSiteVisits, { host: "one.example" })).toBeNull();
    const afterSite: JsonValue = await requestAsync(BrowserMethods.readTypedSites, null);
    expect(await requestAsync(BrowserMethods.clearHistory, null)).toBeNull();
    const afterAll: JsonValue = await requestAsync(BrowserMethods.readTypedSites, null);
    await requestAsync(BrowserMethods.allowTypedAddress, { profileKey: "links", url: "https://one.example/c" });
    surface.emitViewEvent("view-1", WebViewEventKind.LinkPressed, { address: "https://two.example/" });
    const again: JsonValue = await requestAsync(BrowserMethods.readTypedSites, null);
    surface.emitViewEvent("view-2", WebViewEventKind.LinkPressed, { address: "https://two.example/" });
    surface.emitViewEvent("view-2", WebViewEventKind.LinkPressed, { address: "no address" });

    expect([[...afterEntry].sort(), afterSite, afterAll, again]).toEqual([["https://one.example/a", "https://two.example/"], { hosts: ["two.example"] }, { hosts: [] }, { hosts: ["one.example"] }]);
    expect(await requestAsync(BrowserMethods.readTypedSites, null)).toEqual({ hosts: ["one.example", "two.example"] });
    expect(context.events.get(BrowserEvents.historyRemoved)).toEqual([null, null, null]);
  });

  it.each([
    ["another page", BrowserMethods.removeVisit, "https://one.example/", ["https://two.example/step", "https://two.example/"]],
    ["another site", BrowserMethods.removeSiteVisits, "one.example", ["https://two.example/step", "https://two.example/"]],
    ["another page of its site", BrowserMethods.removeVisit, "https://two.example/", ["https://two.example/step", "https://one.example/"]],
    ["the same page", BrowserMethods.removeVisit, "https://two.example/step", ["https://two.example/", "https://one.example/"]],
    ["its site", BrowserMethods.removeSiteVisits, "two.example", ["https://one.example/"]]
  ] as const)("adds the page a tab just went to within itself unless the person removes it meanwhile, when they remove %s", async (_, method, removed, left) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      for (const url of ["https://one.example/", "https://two.example/step", "https://two.example/"])
        load(url);
      const { visits }: HistoryListing = await listAsync();
      if (removed !== "https://two.example/step")
        await requestAsync(BrowserMethods.removeVisit, { id: visits.find(t => t.url === "https://two.example/step")?.id ?? 0 });
      surface.emitProtocolEvent("view-2", "Page.navigatedWithinDocument", { frameId: "main", url: "https://two.example/step", navigationType: "historyApi" });
      await requestAsync(method, method === BrowserMethods.removeVisit ? { id: visits.find(t => t.url === removed)?.id ?? 0 } : { host: removed });
      vi.advanceTimersByTime(2_000);

      expect([...await urlsAsync()].sort()).toEqual([...left].sort());
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["no visit that waited as they removed the page's entry of an earlier day", 3, false, false, ["https://two.example/"]],
    ["a later visit to that page", 3, true, false, ["https://two.example/", "https://two.example/step"]],
    ["a later visit to that page on the entry's own day, whose time is over too", 2, true, true, ["https://two.example/", "https://two.example/step"]]
  ] as const)("keeps %s, when the history is busy until the visit's time is over", async (_, day, isAgain, isOver, left) => {
    const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const openAsync = HistoryDatabase.openAsync.bind(HistoryDatabase);
    const databases: HistoryDatabase[] = [];
    const open = vi.spyOn(HistoryDatabase, "openAsync").mockImplementation(async (...args) => {
      const database: HistoryDatabase = await openAsync(...args);
      databases.push(database);
      return database;
    });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: new Date(2026, 0, 2, 12) });
    try {
      for (const url of ["https://two.example/step", "https://two.example/"])
        load(url);
      const { visits }: HistoryListing = await listAsync();
      vi.setSystemTime(new Date(2026, 0, day, 13));
      const moveTo = (url: string): void => surface.emitProtocolEvent("view-2", "Page.navigatedWithinDocument", { frameId: "main", url, navigationType: "historyApi" });
      moveTo("https://two.example/step");
      for (const database of databases)
        vi.spyOn(database.backgroundSaves, "readyAsync").mockImplementationOnce(() => held.promise);
      const removing: Promise<JsonValue> = requestAsync(BrowserMethods.removeVisit, { id: visits.find(t => t.url === "https://two.example/step")?.id ?? 0 });
      vi.advanceTimersByTime(2_000);
      if (isAgain) {
        moveTo("https://two.example/other");
        moveTo("https://two.example/step");
      }
      if (isOver)
        vi.advanceTimersByTime(2_000);
      held.resolve();
      await removing;
      vi.advanceTimersByTime(2_000);

      expect([databases.length, [...await urlsAsync()].sort()]).toEqual([1, left]);
    } finally {
      vi.useRealTimers();
      open.mockRestore();
    }
  });

  it("clears the person's own history, all of it with the icons or only since a time without them, and what the sites saved stays", async () => {
    await requestAsync(BrowserMethods.rememberPage, { instance: OWN, profileKey: "links", url: "https://example.com/a", image: ICON });
    load("https://example.com/a");
    const clearAsync = (since: number | null): Promise<JsonValue> => requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since });
    await clearAsync(Date.now() + 3_600_000);
    const afterLater: readonly string[] = await urlsAsync();
    await clearAsync(Date.now() - 3_600_000);
    const afterHour: readonly unknown[] = [await urlsAsync(), await requestAsync(BrowserMethods.readPage, { instance: OWN }), [...(context.events.get(BrowserEvents.iconsCleared) ?? [])]];
    load("https://example.com/b");
    await clearAsync(null);

    expect([afterLater, afterHour]).toEqual([["https://example.com/a"], [[], expect.objectContaining({ image: ICON }), []]]);
    expect([await urlsAsync(), context.events.get(BrowserEvents.iconsCleared), surface.clearedProfiles]).toEqual([[], ["links"], []]);
    expect(await requestAsync(BrowserMethods.readPage, { instance: OWN })).not.toHaveProperty("image");
  });

  it("clears the icons with the history from its page too, and takes back the notice of an earlier clearing that failed", async () => {
    const notices: string[] = [];
    context.answer("postNotification", post => {
      notices.push(post.title);
      return new NotificationHandle("n-1", () => true, () => {
        notices.push("dismissed");
      });
    });
    await requestAsync(BrowserMethods.rememberPage, { instance: OWN, profileKey: "links", url: "https://example.com/a", image: ICON });
    load("https://example.com/a");
    context.database.failNext("run", new CodedError("The disk is full.", "ERR_SQLITE_ERROR"));
    await expect(requestAsync(BrowserMethods.clearHistory, null)).rejects.toThrow("The disk is full.");
    await requestAsync(BrowserMethods.sayNotCleared, { profileKey: "links", part: "History", since: null });
    const failed: readonly unknown[] = [[...notices], [...(context.events.get(BrowserEvents.iconsCleared) ?? [])]];

    expect(await requestAsync(BrowserMethods.clearHistory, null)).toBeNull();

    expect(failed).toEqual([["Not cleared: History."], []]);
    expect([notices, context.events.get(BrowserEvents.iconsCleared), surface.clearedProfiles]).toEqual([["Not cleared: History.", "dismissed"], ["links"], []]);
    expect(await requestAsync(BrowserMethods.readPage, { instance: OWN })).not.toHaveProperty("image");
  });

  it("deletes what sites saved in the person's own tabs alone, and keeps the answers, the history, the bookmarks, the closed tabs and the open tabs with their icons", async () => {
    load("https://example.com/a");
    const closed: string = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
    await requestAsync(BrowserMethods.addBookmark, { url: "https://example.com/a", name: "Garden", image: ICON });
    await requestAsync(BrowserMethods.rememberPage, { instance: OWN, profileKey: "links", url: "https://example.com/a", image: ICON });
    await requestAsync(BrowserMethods.rememberPage, { instance: closed, profileKey: "links", url: "https://example.com/closed" });
    await requestAsync(BrowserMethods.forgetPage, { instance: closed, title: "Closed" });
    const kept = (): Promise<readonly JsonValue[]> => Promise.all([requestAsync(BrowserMethods.readHistory, { text: "", before: null }), requestAsync(BrowserMethods.readBookmarks, null),
      requestAsync(BrowserMethods.readClosedPages, null), requestAsync(BrowserMethods.readPage, { instance: OWN })]);
    const before: readonly JsonValue[] = await kept();

    expect(await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "SiteData", since: null })).toBeNull();

    expect(JSON.stringify(before)).toContain("https://example.com/closed");
    expect(await kept()).toEqual(before);
    expect([surface.clearedProfiles, surface.keptAnswers, context.events.get(BrowserEvents.iconsCleared) ?? []]).toEqual([["links"], ["links"], []]);
  });

  it("fails to delete what sites saved when Noldova Desktop couldn't", async () => {
    const failure: Error = new Error("The profile wasn't cleared.");
    surface.webViews.answer("clearProfileAsync", () => Promise.reject(failure));

    await expect(requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "SiteData", since: null })).rejects.toBe(failure);
  });

  it("takes what the person removes out of what is kept of their tabs, the entry's page, the site or everything, and answers a window that none is left", async () => {
    load("https://one.example/a");
    load("https://two.example/b");
    const { visits }: HistoryListing = await listAsync();
    await requestAsync(BrowserMethods.removeVisit, { id: visits.find(t => t.url === "https://one.example/a")?.id ?? 0 });
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "two.example" });
    await requestAsync(BrowserMethods.clearHistory, null);
    await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: Date.now() - 3_600_000 });
    await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "SiteData", since: null });
    const removals: readonly unknown[] = surface.keptRemovals.map(t => t.entries);

    expect(removals).toEqual([{ hosts: [], addresses: ["https://one.example/a"] }, { hosts: ["two.example"], addresses: [] }, null, null]);
    expect([await requestAsync(BrowserMethods.settleRemovals, null), surface.keptRemovals.length]).toEqual([true, 4]);
  });

  it("says that a clearing isn't done while something of a tab is still kept, not for one entry or site, and does it at the next start", async () => {
    surface.removingKept = () => Promise.reject(new Error("The disk is full."));
    expect(await requestAsync(BrowserMethods.removeSiteVisits, { host: "two.example" })).toBeNull();
    await expect(requestAsync(BrowserMethods.clearHistory, null)).rejects.toThrow(KeptTabsNotClearedException);
    await expect(requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null })).rejects.toThrow(KeptTabsNotClearedException);
    const stillKept: JsonValue = await requestAsync(BrowserMethods.settleRemovals, null);
    surface.removingKept = () => Promise.resolve();
    surface.keptRemovals.splice(0);
    await requestAsync(BrowserMethods.holdPages, { instances: [] });

    await vi.waitFor(() => expect(surface.keptRemovals).toEqual([{ profileKey: "links", entries: null }]));
    expect([stillKept, await requestAsync(BrowserMethods.settleRemovals, null), surface.keptRemovals.length]).toEqual([false, true, 1]);
  });

  async function zoomsAsync(profileKey: string = "links"): Promise<ReadonlyMap<string, number> | null> {
    return SiteZooms.fromJson(await requestAsync(BrowserMethods.readSiteZooms, { profileKey })).hosts;
  }

  it("remembers the zoom the person gives a site for the workspace of the tab, forgets it once they reset it, and tells every window without a name", async () => {
    await requestAsync(BrowserMethods.rememberZoom, { instance: OWN, host: "example.com", zoom: 1.25 });
    await requestAsync(BrowserMethods.rememberZoom, { instance: CHAT, host: "example.com", zoom: 2 });
    await requestAsync(BrowserMethods.rememberZoom, { instance: "6ba7b810-9dad-11d1-80b4-00c04fd430c8", host: "closed.example", zoom: 2 });
    const kept: readonly unknown[] = [await zoomsAsync(), await zoomsAsync(surface.webViews.list()[0]?.profileKey)];
    await requestAsync(BrowserMethods.rememberZoom, { instance: OWN, host: "example.com" });

    expect([kept, await zoomsAsync()]).toEqual([[new Map([["example.com", 1.25]]), new Map([["example.com", 2]])], new Map()]);
    expect([context.events.get(BrowserEvents.siteZoomsChanged), context.events.get(BrowserEvents.historyChanged) ?? []]).toEqual([[null, null, null], []]);
  });

  it("remembers no zoom from a tab that an agent has, nor from a workspace's page it acted in, but one from a tab opened by another program's link", async () => {
    const unused: string = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
    await part.deactivateAsync();
    context = new BrowserContext(surface);
    new DatabaseHoldStore(context.database).add(OWN);
    const asking: DatabaseAskingStore = new DatabaseAskingStore(context.database);
    asking.add(CHAT);
    asking.add(unused);
    part = new RuntimePart();
    await part.activateAsync(context);
    surface.instances.set("view-3", unused);
    surface.open("view-3", "links");
    await requestAsync(BrowserMethods.rememberZoom, { instance: unused, host: "example.com", zoom: 1.25 });
    await requestAsync(BrowserMethods.rememberZoom, { instance: OWN, host: "example.com", zoom: 2 });
    await requestAsync(BrowserMethods.rememberZoom, { instance: OWN, host: "example.com" });
    await requestAsync(BrowserMethods.rememberZoom, { instance: CHAT, host: "example.com", zoom: 2 });

    expect([await zoomsAsync(), await zoomsAsync(surface.webViews.list()[0]?.profileKey)]).toEqual([new Map([["example.com", 1.25]]), new Map()]);
  });

  it("clears the zooms of the workspace whose browsing data the person clears, and those of a removed site", async () => {
    for (const [instance, host] of [[OWN, "example.com"], [OWN, "removed.example"], [CHAT, "example.com"]] as const)
      await requestAsync(BrowserMethods.rememberZoom, { instance, host, zoom: 1.25 });
    load("https://example.com/");
    load("https://removed.example/");
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "removed.example" });
    const afterSite: ReadonlyMap<string, number> | null = await zoomsAsync();
    const chat: string = surface.webViews.list()[0]?.profileKey ?? "";
    await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: chat, part: "SiteData", since: null });
    const afterChat: readonly unknown[] = [await zoomsAsync(), await zoomsAsync(chat)];
    await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null });

    expect([afterSite, afterChat, await zoomsAsync()]).toEqual([new Map([["example.com", 1.25]]), [new Map([["example.com", 1.25]]), new Map()], new Map()]);
  });

  it("refuses requests it can't read", async () => {
    for (const method of [BrowserMethods.readHistory, BrowserMethods.suggestVisits, BrowserMethods.removeVisit, BrowserMethods.removeSiteVisits, BrowserMethods.readSiteZooms, BrowserMethods.rememberZoom])
      await expect(requestAsync(method, { other: 1 }), method).rejects.toThrow(WindowRequestUnreadException);
  });
});
