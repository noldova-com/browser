/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, ClosedPage, ClosedPageListing, HistoryListing, type HistoryVisit, ListedPages, PageRecord } from "@noldova/browser.protocol";
import { ShellClients } from "@noldova/desktop.protocol";
import { ClientClosure, type IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { WindowRequestUnreadException } from "../src/exceptions/window-request-unread.exception.ts";
import { RuntimePart } from "../src/runtime-part.ts";
import { DatabaseAskingStore } from "../src/services/database-asking-store.ts";
import { DatabaseHoldStore } from "../src/services/database-hold-store.ts";
import { DatabasePageStore } from "../src/services/database-page-store.ts";
import type { JsonValue } from "../src/types/json-value.ts";
import { BrowserContext } from "./fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const FIRST: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const SECOND: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const HELD: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const CHAT: string = "1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b";
const EMPTY: string = "6fa459ea-ee8a-4ca4-894e-db77e160355e";
const UNKNOWN: string = "9b2d7a40-51c6-4f0e-b1d3-2a7c8e5f6011";
const ICON: string = "data:image/png;base64,iVBORw0KGgo=";

describe("RuntimePart's closed tabs", () => {
  let context: BrowserContext;
  let part: RuntimePart;

  // An agent acted in one of the person's tabs before the part started.
  beforeEach(async () => {
    context = new BrowserContext(new ScriptedViews([]));
    new DatabaseHoldStore(context.database).add(HELD);
    new DatabaseAskingStore(context.database).add(HELD);
    part = new RuntimePart();
    await part.activateAsync(context);
  });

  afterEach(() => part.deactivateAsync());

  function requestAsync(method: string, payload: JsonValue, client: string = ShellClients.mainProcess, windowKey: string | null = null): Promise<JsonValue> {
    const handler: IMethodHandler | undefined = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new MissingPartError(`method ${method} the part registered`);
    return handler.handleAsync(new RequestContext(client, payload, new AbortController().signal, 1, 1, null, windowKey));
  }

  async function listAsync(): Promise<ClosedPageListing> {
    return ClosedPageListing.fromJson(await requestAsync(BrowserMethods.readClosedPages, null));
  }

  async function closeAsync(instance: string, url: string, profileKey: string = "links"): Promise<void> {
    await requestAsync(BrowserMethods.rememberPage, { instance, profileKey, url, image: ICON });
    await requestAsync(BrowserMethods.forgetPage, { instance, title: "Example" });
  }

  // Closes a tab, which is its window's last one, and the window with it, unless the window stays.
  async function closeLastAsync(instance: string, url: string, closure: ClientClosure | null): Promise<void> {
    await closeAsync(instance, url);
    await requestAsync(BrowserMethods.keepLastPage, { instance }, ShellClients.mainProcess, "main");
    if (!Object.isNull(closure))
      await context.close(closure);
  }

  function closureOf(isForgotten: boolean, window: number = 1): ClientClosure {
    return new ClientClosure(1, window, "main", isForgotten);
  }

  async function reopenLastAsync(windowKey: string = "window-2"): Promise<ClosedPage | null> {
    const answer: JsonValue = await requestAsync(BrowserMethods.reopenLastPage, null, ShellClients.mainProcess, windowKey);
    return Object.isNull(answer) ? null : ClosedPage.fromJson(answer);
  }

  function marks(): readonly string[] {
    return new DatabaseHoldStore(context.database).read();
  }

  it("keeps the person's own tabs they closed, the last one first, and tells every window without an address", async () => {
    await closeAsync(FIRST, "https://example.com/a");
    await closeAsync(SECOND, "https://example.com/b");

    expect(await listAsync()).toEqual(new ClosedPageListing([new ClosedPage(SECOND, "https://example.com/b", "Example", ICON), new ClosedPage(FIRST, "https://example.com/a", "Example", ICON)]));
    expect(context.events.get(BrowserEvents.closedPagesChanged)).toEqual([null, null]);
  });

  it("keeps a tab whose page has no icon, without one", async () => {
    await requestAsync(BrowserMethods.rememberPage, { instance: FIRST, profileKey: "links", url: "https://example.com/a" });
    await requestAsync(BrowserMethods.forgetPage, { instance: FIRST, title: "Example" });

    expect(await listAsync()).toEqual(new ClosedPageListing([new ClosedPage(FIRST, "https://example.com/a", "Example", null)]));
  });

  it("names a tab by the title it last showed when the window that closes it has none", async () => {
    await requestAsync(BrowserMethods.rememberPage, { instance: FIRST, profileKey: "links", url: "https://example.com/a", title: "Kept", image: ICON });
    await requestAsync(BrowserMethods.forgetPage, { instance: FIRST, title: "" });
    await requestAsync(BrowserMethods.rememberPage, { instance: SECOND, profileKey: "links", url: "https://example.com/b", title: "Before" });
    await requestAsync(BrowserMethods.forgetPage, { instance: SECOND, title: "Now" });

    expect(await listAsync()).toEqual(new ClosedPageListing([new ClosedPage(SECOND, "https://example.com/b", "Now", null), new ClosedPage(FIRST, "https://example.com/a", "Kept", ICON)]));
  });

  it("keeps a tab that never had a title, without one", async () => {
    await requestAsync(BrowserMethods.rememberPage, { instance: FIRST, profileKey: "links", url: "https://example.com/a" });
    await requestAsync(BrowserMethods.forgetPage, { instance: FIRST, title: "" });

    expect(await listAsync()).toEqual(new ClosedPageListing([new ClosedPage(FIRST, "https://example.com/a", "", null)]));
  });

  it("keeps no chat's page, no tab without an address, none it doesn't know and none the app closed", async () => {
    await closeAsync(FIRST, "https://example.com/a", "workspace-1");
    await closeAsync(SECOND, "");
    await requestAsync(BrowserMethods.forgetPage, { instance: HELD, title: "Example" });
    await requestAsync(BrowserMethods.rememberPage, { instance: FIRST, profileKey: "links", url: "https://example.com/a" });
    await requestAsync(BrowserMethods.forgetPage, { instance: FIRST });

    expect(await listAsync()).toEqual(new ClosedPageListing([]));
  });

  it("gives a closed tab once, the one asked for or the last one, and null when there is none", async () => {
    await closeAsync(FIRST, "https://example.com/a");
    await closeAsync(SECOND, "https://example.com/b");
    await closeAsync(HELD, "https://example.com/c");
    const taken: readonly JsonValue[] = [
      await requestAsync(BrowserMethods.reopenClosedPage, { instance: SECOND }), await requestAsync(BrowserMethods.reopenClosedPage, { instance: SECOND }),
      await requestAsync(BrowserMethods.reopenClosedPage, { instance: null }), await requestAsync(BrowserMethods.reopenClosedPage, { instance: null }),
      await requestAsync(BrowserMethods.reopenClosedPage, { instance: null })
    ];

    const pages: readonly (ClosedPage | null)[] = taken.map(t => Object.isNull(t) ? null : ClosedPage.fromJson(t));
    expect(pages.map(t => t?.url ?? null)).toEqual(["https://example.com/b", null, "https://example.com/c", "https://example.com/a", null]);
    expect(new Set(pages.flatMap(t => Object.isNull(t) ? [] : [t.instance])).difference(new Set([FIRST, SECOND, HELD])).size).toBe(3);
    expect(await listAsync()).toEqual(new ClosedPageListing([]));
  });

  it("marks a tab an agent acted in again before a window hears of it, and keeps no mark while it is closed", async () => {
    await closeAsync(HELD, "https://example.com/a");
    await closeAsync(FIRST, "https://example.com/b");
    const closed: readonly string[] = marks();
    await requestAsync(BrowserMethods.reopenClosedPage, { instance: FIRST });
    const other: readonly string[] = marks();
    const reopening: Promise<JsonValue> = requestAsync(BrowserMethods.reopenClosedPage, { instance: HELD });
    const reopened: readonly string[] = marks();
    const { instance }: ClosedPage = ClosedPage.fromJson(await reopening);

    expect([closed, other, reopened]).toEqual([[], [], [instance]]);
    expect(await requestAsync(BrowserMethods.readListedPages, null)).toEqual({ held: [instance], opened: [], asking: [instance] });
  });

  it("holds a tab a restored database says nothing about", async () => {
    await part.deactivateAsync();
    context = new BrowserContext(new ScriptedViews([]));
    context.database.answer("restoredFrom", new Date());
    context.database.answer("settleRestored", () => undefined);
    part = new RuntimePart();
    await part.activateAsync(context);
    await closeAsync(FIRST, "https://example.com/a");
    const { instance }: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.reopenClosedPage, { instance: null }));

    expect(marks()).toContain(instance);
  });

  it("asks the person again in every tab a window still has open after a restore", async () => {
    await part.deactivateAsync();
    context = new BrowserContext(new ScriptedViews([]));
    context.database.answer("restoredFrom", new Date());
    context.database.answer("settleRestored", () => undefined);
    part = new RuntimePart();
    await part.activateAsync(context);

    await requestAsync(BrowserMethods.holdPages, { instances: [FIRST, SECOND] });

    expect(await requestAsync(BrowserMethods.readListedPages, null)).toMatchObject({ asking: [FIRST, SECOND] });
  });

  // Starts the part on a database that holds the pages from last time.
  async function startAgainAsync(pages: readonly PageRecord[]): Promise<void> {
    await part.deactivateAsync();
    const store: DatabasePageStore = new DatabasePageStore(context.database);
    for (const page of pages)
      store.write(page);
    context = new BrowserContext(new ScriptedViews([]), context.database);
    part = new RuntimePart();
    await part.activateAsync(context);
  }

  it("puts the person's own tabs from last time among the closed ones at a start, in their order and once, and leaves a chat's, a new and an unknown one", async () => {
    await startAgainAsync([new PageRecord(FIRST, "links", "https://example.com/a", ICON, "First"), new PageRecord(HELD, "links", "https://example.com/b"),
      new PageRecord(EMPTY, "links", ""), new PageRecord(CHAT, "workspace-1", "https://example.com/c")]);
    await requestAsync(BrowserMethods.rememberPage, { instance: SECOND, profileKey: "links", url: "https://example.com/d" });
    const instances: readonly string[] = [FIRST, CHAT, HELD, EMPTY, SECOND, UNKNOWN];
    const answers: readonly JsonValue[] = [await requestAsync(BrowserMethods.putAwayPages, { instances }), await requestAsync(BrowserMethods.putAwayPages, { instances })];
    const store: DatabasePageStore = new DatabasePageStore(context.database);

    expect(answers).toEqual([{ instances: [FIRST, HELD, EMPTY], isStart: true }, { instances: [], isStart: false }]);
    expect(await listAsync()).toEqual(new ClosedPageListing([new ClosedPage(FIRST, "https://example.com/a", "First", ICON), new ClosedPage(HELD, "https://example.com/b", "", null)]));
    expect([instances.filter(t => !Object.isNull(store.read(t))), marks()]).toEqual([[CHAT, SECOND], []]);
    const { instance }: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.reopenClosedPage, { instance: HELD }));
    expect(marks()).toEqual([instance]);
  });

  it("has each window that came back start by itself, whatever another one took up", async () => {
    await startAgainAsync([new PageRecord(FIRST, "links", "https://example.com/a"), new PageRecord(HELD, "links", "https://example.com/b")]);
    const askAsync = (instances: readonly string[], key: string): Promise<JsonValue> => requestAsync(BrowserMethods.putAwayPages, { instances }, ShellClients.mainProcess, key);
    await requestAsync(BrowserMethods.claimPage, { instance: FIRST }, ShellClients.mainProcess, "main");

    expect([await askAsync([FIRST], "main"), await askAsync([HELD], "window-2"), await askAsync([], "window-3"), await askAsync([], "window-3")]).toEqual([
      { instances: [], isStart: false }, { instances: [HELD], isStart: true }, { instances: [], isStart: true }, { instances: [], isStart: false }]);
  });

  it("knows that a window without a page has started once it said so, so its next request is no start", async () => {
    await startAgainAsync([new PageRecord(FIRST, "links", "https://example.com/a")]);
    const askAsync = (method: string, instances: readonly string[], key: string): Promise<JsonValue> => requestAsync(method, { instances }, ShellClients.mainProcess, key);
    await askAsync(BrowserMethods.holdPages, [FIRST], "main");
    await askAsync(BrowserMethods.holdPages, [], "window-2");

    expect(await askAsync(BrowserMethods.putAwayPages, [], "window-2")).toEqual({ instances: [], isStart: false });
  });

  it("starts no window that opened for a tab that moved to it, and says so with its pages", async () => {
    await startAgainAsync([new PageRecord(FIRST, "links", "https://example.com/a")]);
    const askAsync = (method: string, payload: JsonValue, key: string): Promise<JsonValue> => requestAsync(method, payload, ShellClients.mainProcess, key);
    const before: JsonValue = await askAsync(BrowserMethods.holdPages, { instances: [FIRST] }, "main");
    await askAsync(BrowserMethods.leavePage, { instance: FIRST, profileKey: "links", url: "" }, "main");

    expect([before, await askAsync(BrowserMethods.putAwayPages, { instances: [FIRST] }, "window-2"), await askAsync(BrowserMethods.holdPages, { instances: [FIRST] }, "window-2")])
      .toEqual([{ agents: [], refused: [] }, { instances: [], isStart: false }, { agents: [], refused: [], hasArrived: true }]);
  });

  it("keeps the tabs a window took up, as when it loads again, and drops one that closed", async () => {
    await startAgainAsync([new PageRecord(FIRST, "links", "https://example.com/a"), new PageRecord(SECOND, "links", "https://example.com/b"), new PageRecord(HELD, "links", "https://example.com/c")]);
    await requestAsync(BrowserMethods.claimPage, { instance: FIRST });
    await requestAsync(BrowserMethods.holdPages, { instances: [SECOND] });
    await requestAsync(BrowserMethods.forgetPage, { instance: HELD });

    expect(await requestAsync(BrowserMethods.putAwayPages, { instances: [FIRST, SECOND, HELD] })).toEqual({ instances: [], isStart: false });
    expect(await listAsync()).toEqual(new ClosedPageListing([]));
  });

  it.each([[[FIRST, HELD], 1], [[FIRST, CHAT], 0]] as const)("holds a restored database's tabs it puts away, and is done with the restore once none stays, %j", async (instances, settled) => {
    let count: number = 0;
    const store: DatabasePageStore = new DatabasePageStore(context.database);
    store.write(new PageRecord(FIRST, "links", "https://example.com/a"));
    store.write(new PageRecord(HELD, "links", "https://example.com/b"));
    store.write(new PageRecord(CHAT, "workspace-1", "https://example.com/c"));
    await part.deactivateAsync();
    context = new BrowserContext(new ScriptedViews([]), context.database);
    context.database.answer("restoredFrom", new Date());
    context.database.answer("settleRestored", () => void count++);
    part = new RuntimePart();
    await part.activateAsync(context);
    await requestAsync(BrowserMethods.putAwayPages, { instances });
    const before: number = count;
    const { instance }: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.reopenClosedPage, { instance: FIRST }));

    expect([before, marks().includes(instance)]).toEqual([settled, true]);
  });

  it("allows no site and gives the tab to the window that asked", async () => {
    await closeAsync(FIRST, "https://example.com/a");
    const { instance }: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.reopenClosedPage, { instance: null }));
    const handler: IMethodHandler | undefined = context.methods.get(BrowserMethods.claimPage);
    const claim: JsonValue | undefined = await handler?.handleAsync(new RequestContext(ShellClients.mainProcess, { instance }, new AbortController().signal, 2, 2));

    expect(claim).toMatchObject({ isClaimed: false });
    expect(await requestAsync(BrowserMethods.readTypedSites, null)).toEqual({ hosts: [] });
  });

  it("forgets everything when the part starts again", async () => {
    await closeAsync(FIRST, "https://example.com/a");
    await part.deactivateAsync();
    context = new BrowserContext(new ScriptedViews([]), context.database);
    part = new RuntimePart();
    await part.activateAsync(context);

    expect(await requestAsync(BrowserMethods.reopenClosedPage, { instance: FIRST })).toBeNull();
  });

  it("gives the tab the last window closed with once at the next start, under a new instance and as held as it was, and is among the closed ones until then", async () => {
    await closeAsync(FIRST, "https://example.com/a");
    await closeLastAsync(HELD, "https://example.com/b", closureOf(false));
    const sameRun: ClosedPage | null = await reopenLastAsync();
    await startAgainAsync([]);
    const listed: readonly string[] = (await listAsync()).pages.map(t => t.url);
    const page: ClosedPage | null = await reopenLastAsync();
    const again: ClosedPage | null = await reopenLastAsync();
    const { held, asking }: ListedPages = ListedPages.fromJson(await requestAsync(BrowserMethods.readListedPages, null));

    expect([sameRun, listed, page?.url, page?.title, page?.image, again]).toEqual([null, ["https://example.com/b"], "https://example.com/b", "Example", ICON, null]);
    expect([held, asking, (await listAsync()).pages]).toEqual([[page?.instance], [page?.instance], []]);
    await startAgainAsync([]);
    expect(await reopenLastAsync()).toBeNull();
  });

  it("keeps with a closed tab and with the last window's tab whether a page led it to its address", async () => {
    const url: string = "http://127.0.0.1:1455/";
    const reopened: (boolean | undefined)[] = [];
    for (const [instance, isLed] of [[FIRST, true], [SECOND, false]] as const) {
      await requestAsync(BrowserMethods.rememberPage, { instance, profileKey: "links", url, isLed });
      await requestAsync(BrowserMethods.forgetPage, { instance, title: "Tool" });
      reopened.push((await listAsync()).pages[0]?.isLed, ClosedPage.fromJson(await requestAsync(BrowserMethods.reopenClosedPage, { instance })).isLed);
    }
    const last: (boolean | undefined)[] = [];
    for (const [instance, isLed] of [[UNKNOWN, true], [CHAT, false]] as const) {
      await requestAsync(BrowserMethods.rememberPage, { instance, profileKey: "links", url, isLed });
      await requestAsync(BrowserMethods.forgetPage, { instance, title: "Tool" });
      await requestAsync(BrowserMethods.keepLastPage, { instance }, ShellClients.mainProcess, "main");
      await context.close(closureOf(false));
      await startAgainAsync([]);
      last.push((await reopenLastAsync())?.isLed);
    }

    expect([reopened, last]).toEqual([[true, true, false, false], [true, false]]);
  });

  it("gives the tab the last window closed with back to that window once it opens again in the same run, and to no other", async () => {
    await closeLastAsync(FIRST, "https://example.com/a", closureOf(false));
    const other: ClosedPage | null = await reopenLastAsync();
    const same: ClosedPage | null = await reopenLastAsync("main");
    const again: ClosedPage | null = await reopenLastAsync("main");

    expect([other, same?.url, again]).toEqual([null, "https://example.com/a", null]);
    await startAgainAsync([]);
    expect(await reopenLastAsync("main")).toBeNull();
  });

  it("keeps no tab of a window that closed while others stay, and the one of the window that closed last", async () => {
    await closeLastAsync(FIRST, "https://example.com/a", closureOf(true));
    await startAgainAsync([]);
    const forgotten: ClosedPage | null = await reopenLastAsync();
    await closeLastAsync(SECOND, "https://example.com/b", closureOf(true, 2));
    await startAgainAsync([]);

    expect([forgotten, (await reopenLastAsync())?.url]).toEqual([null, "https://example.com/b"]);
  });

  it.each([
    ["a window opens a tab", BrowserMethods.claimPage, { instance: SECOND }], ["a window has a tab", BrowserMethods.holdPages, { instances: [SECOND] }],
    ["the person opens it again", BrowserMethods.reopenClosedPage, { instance: null }], ["the person clears the history", BrowserMethods.clearHistory, null],
    ["the person clears the browsing data", BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null }], ["the person removes its site", BrowserMethods.removeSiteVisits, { host: "example.com" }]
  ] as const)("keeps the last tab for the next start no more once %s", async (_name, method, payload) => {
    await closeLastAsync(FIRST, "https://example.com/a", closureOf(false));
    await requestAsync(method, payload);
    await startAgainAsync([]);

    expect(await reopenLastAsync()).toBeNull();
  });

  it.each([[3_600_000, "https://example.com/a"], [-3_600_000, undefined]])("clears the closed tabs with the history's time, also the one the last window closed with, from %d ms after now", async (after, left) => {
    await closeLastAsync(FIRST, "https://example.com/a", closureOf(false));
    await startAgainAsync([]);
    await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: Date.now() + after });

    expect((await listAsync()).pages.map(t => t.url)).toEqual(Object.isUndefined(left) ? [] : [left]);
    await startAgainAsync([]);
    expect((await reopenLastAsync())?.url).toBe(left);
  });

  it.each([
    ["the history", BrowserMethods.clearHistory, null], ["its site", BrowserMethods.removeSiteVisits, { host: "example.com" }]
  ] as const)("fails to clear %s while the last tab stays on the disk, and takes it off when the person tries again", async (_name, method, payload) => {
    await closeLastAsync(FIRST, "https://example.com/a", null);
    context.database.failNext("run", new Error("disk I/O error"));
    await expect(requestAsync(method, payload)).rejects.toThrow("disk I/O error");
    const left: number = (await listAsync()).pages.length;
    await requestAsync(method, payload);
    const cleared: number = (await listAsync()).pages.length;
    await startAgainAsync([]);

    expect([left, cleared, await reopenLastAsync()]).toEqual([1, 0, null]);
  });

  it("gives up the tab a window kept, as before the person cancelled its close, once the window closes with none, and leaves another window's", async () => {
    await closeLastAsync(FIRST, "https://example.com/a", null);
    await requestAsync(BrowserMethods.keepLastPage, { instance: null });
    const listed: readonly string[] = (await listAsync()).pages.map(t => t.instance);
    await startAgainAsync([]);
    const own: ClosedPage | null = await reopenLastAsync();
    await closeLastAsync(SECOND, "https://example.com/b", closureOf(false));
    await context.methods.get(BrowserMethods.keepLastPage)?.handleAsync(new RequestContext(ShellClients.mainProcess, { instance: null }, new AbortController().signal, 2, 2));
    await startAgainAsync([]);

    expect([listed, own, (await reopenLastAsync())?.url]).toEqual([[FIRST], null, "https://example.com/b"]);
  });

  it("gives up the tab a window kept, as before the person cancelled its close, once the window closes with a new tab that never went anywhere", async () => {
    await closeLastAsync(FIRST, "https://example.com/a", null);
    await requestAsync(BrowserMethods.forgetPage, { instance: EMPTY, title: "New tab" });
    await requestAsync(BrowserMethods.keepLastPage, { instance: EMPTY }, ShellClients.mainProcess, "main");
    await context.close(closureOf(false));
    const listed: readonly string[] = (await listAsync()).pages.map(t => t.instance);
    await startAgainAsync([]);

    expect([listed, await reopenLastAsync()]).toEqual([[FIRST], null]);
  });

  it("keeps the last tab while a window without a tab says so, keeps none that isn't among the closed ones, and holds one from a restored database", async () => {
    await requestAsync(BrowserMethods.keepLastPage, { instance: UNKNOWN });
    await startAgainAsync([]);
    const unknown: ClosedPage | null = await reopenLastAsync();
    await closeLastAsync(FIRST, "https://example.com/a", closureOf(false));
    await requestAsync(BrowserMethods.holdPages, { instances: [] });
    await part.deactivateAsync();
    context = new BrowserContext(new ScriptedViews([]), context.database);
    context.database.answer("restoredFrom", new Date());
    context.database.answer("settleRestored", () => undefined);
    part = new RuntimePart();
    await part.activateAsync(context);
    const page: ClosedPage | null = await reopenLastAsync();

    expect([unknown, page?.url]).toEqual([null, "https://example.com/a"]);
    expect(marks()).toContain(page?.instance);
  });

  it("takes back a reopened tab the window couldn't open, still held, and keeps no mark for it", async () => {
    await closeAsync(HELD, "https://example.com/a");
    const { instance }: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.reopenClosedPage, { instance: null }));
    await closeAsync(instance, "https://example.com/a");
    const returned: readonly string[] = [...(await listAsync()).pages.map(t => t.instance), ...marks()];
    const again: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.reopenClosedPage, { instance }));

    expect(returned).toEqual([instance]);
    expect(marks()).toEqual([again.instance]);
  });

  it("leaves a tab in the list whose mark can't be written, so it never opens without", async () => {
    await closeAsync(HELD, "https://example.com/a");
    context.database.failNext("run", new Error("disk I/O error"));

    await expect(requestAsync(BrowserMethods.reopenClosedPage, { instance: HELD })).rejects.toThrow("disk I/O error");
    expect((await listAsync()).pages.map(t => t.instance)).toEqual([HELD]);
  });

  it.each([
    ["the browsing data", BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null }], ["the history", BrowserMethods.clearHistory, null], ["the site", BrowserMethods.removeSiteVisits, { host: "example.com" }]
  ] as const)("forgets the closed tabs with %s, also one that closes while it is being cleared", async (_name, method, payload) => {
    await closeAsync(FIRST, "https://example.com/a");
    await requestAsync(BrowserMethods.rememberPage, { instance: SECOND, profileKey: "links", url: "https://example.com/b", image: ICON });
    const clearing: Promise<JsonValue> = requestAsync(method, payload);
    const closing: Promise<JsonValue> = requestAsync(BrowserMethods.forgetPage, { instance: SECOND, title: "Example" });
    await Promise.all([clearing, closing]);

    expect(await listAsync()).toEqual(new ClosedPageListing([]));
  });

  // Shows the pages in the second tab, so the history has a visit of each.
  async function visitAsync(urls: readonly string[] = ["https://example.com/b"]): Promise<readonly HistoryVisit[]> {
    await part.deactivateAsync();
    const surface: ScriptedViews = new ScriptedViews([]);
    surface.instances.set("view-1", SECOND);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    surface.serveWorlds();
    surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "about:blank", securityOrigin: "null" } } });
    context = new BrowserContext(surface);
    part = new RuntimePart();
    await part.activateAsync(context);
    surface.open("view-1", "links");
    for (const url of urls) {
      surface.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "main", url, loaderId: "loader", navigationType: "differentDocument" });
      surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url }, type: "Navigation" });
    }
    return readVisitsAsync();
  }

  async function readVisitsAsync(): Promise<readonly HistoryVisit[]> {
    return HistoryListing.fromJson(await requestAsync(BrowserMethods.readHistory, { text: "", before: null })).visits;
  }

  it("forgets a closed tab whose page the person removes from the history", async () => {
    const visits: readonly HistoryVisit[] = await visitAsync();
    await closeAsync(FIRST, "https://example.com/a");
    await closeAsync(SECOND, "https://example.com/b");
    for (const { id } of [...visits, ...visits])
      await requestAsync(BrowserMethods.removeVisit, { id });

    expect([visits.length, (await listAsync()).pages.map(t => t.url)]).toEqual([1, ["https://example.com/a"]]);
  });

  it.each([
    ["the disk fails", new Error("disk I/O error")],
    ["the database of the closed tabs is damaged", Object.assign(new Error("database disk image is malformed"), { errcode: 11 })],
    ["something failed because that database is no database", new Error("not kept", { cause: Object.assign(new Error("file is not a database"), { errcode: 26 }) })]
  ])("keeps a visit and every other one in the history while its closed tab stays on the disk since %s, so removing it again takes both", async (_, failure) => {
    const id: number = (await visitAsync(["https://other.example/", "https://example.com/b"])).find(t => t.url === "https://example.com/b")?.id ?? 0;
    await closeLastAsync(SECOND, "https://example.com/b", null);
    context.database.failNext("run", failure);
    await expect(requestAsync(BrowserMethods.removeVisit, { id })).rejects.toBe(failure);
    const readAsync = async (): Promise<readonly unknown[]> => [(await readVisitsAsync()).map(t => t.url).sort(), (await listAsync()).pages.length];
    const left: readonly unknown[] = await readAsync();
    await requestAsync(BrowserMethods.removeVisit, { id });
    const removed: readonly unknown[] = await readAsync();
    await startAgainAsync([]);

    expect([left, removed, await reopenLastAsync()]).toEqual([[["https://example.com/b", "https://other.example/"], 1], [["https://other.example/"], 0], null]);
  });

  it("keeps the closed tabs of other sites, and all of them when a chat's data is cleared", async () => {
    await closeAsync(FIRST, "https://example.com/a");
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "other.example" });
    await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "workspace-1", part: "SiteData", since: null });

    expect((await listAsync()).pages).toHaveLength(1);
  });

  it("answers only the app's windows, and refuses requests it can't read", async () => {
    for (const [method, payload] of [[BrowserMethods.readClosedPages, null], [BrowserMethods.reopenClosedPage, { instance: null }], [BrowserMethods.putAwayPages, { instances: [] }],
      [BrowserMethods.keepLastPage, { instance: FIRST }], [BrowserMethods.reopenLastPage, null]] as const)
      await expect(requestAsync(method, payload, "command-line"), method).rejects.toThrow("Only the app's main process");

    await expect(requestAsync(BrowserMethods.reopenClosedPage, { other: 1 })).rejects.toThrow(WindowRequestUnreadException);
  });
});
