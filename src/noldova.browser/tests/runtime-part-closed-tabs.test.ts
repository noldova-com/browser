/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, ClosedPage, ClosedPageListing, HistoryListing, PageRecord } from "@noldova/browser.protocol";
import { ShellClients } from "@noldova/desktop.protocol";
import { type IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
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

  function requestAsync(method: string, payload: JsonValue, client: string = ShellClients.mainProcess): Promise<JsonValue> {
    const handler: IMethodHandler | undefined = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new MissingPartError(`method ${method} the part registered`);
    return handler.handleAsync(new RequestContext(client, payload, new AbortController().signal, 1, 1));
  }

  async function listAsync(): Promise<ClosedPageListing> {
    return ClosedPageListing.fromJson(await requestAsync(BrowserMethods.readClosedPages, null));
  }

  async function closeAsync(instance: string, url: string, profileKey: string = "links"): Promise<void> {
    await requestAsync(BrowserMethods.rememberPage, { instance, profileKey, url, image: ICON });
    await requestAsync(BrowserMethods.forgetPage, { instance, title: "Example" });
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
    ["the browsing data", BrowserMethods.clearBrowsingData, { profileKey: "links" }], ["the history", BrowserMethods.clearHistory, null], ["the site", BrowserMethods.removeSiteVisits, { host: "example.com" }]
  ] as const)("forgets the closed tabs with %s, also one that closes while it is being cleared", async (_name, method, payload) => {
    await closeAsync(FIRST, "https://example.com/a");
    await requestAsync(BrowserMethods.rememberPage, { instance: SECOND, profileKey: "links", url: "https://example.com/b", image: ICON });
    const clearing: Promise<JsonValue> = requestAsync(method, payload);
    const closing: Promise<JsonValue> = requestAsync(BrowserMethods.forgetPage, { instance: SECOND, title: "Example" });
    await Promise.all([clearing, closing]);

    expect(await listAsync()).toEqual(new ClosedPageListing([]));
  });

  it("forgets a closed tab whose page the person removes from the history", async () => {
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
    surface.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "main", url: "https://example.com/b", loaderId: "loader", navigationType: "differentDocument" });
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://example.com/b" }, type: "Navigation" });
    const { visits }: HistoryListing = HistoryListing.fromJson(await requestAsync(BrowserMethods.readHistory, { text: "", before: null }));
    await closeAsync(FIRST, "https://example.com/a");
    await closeAsync(SECOND, "https://example.com/b");
    for (const { id } of [...visits, ...visits])
      await requestAsync(BrowserMethods.removeVisit, { id });

    expect([visits.length, (await listAsync()).pages.map(t => t.url)]).toEqual([1, ["https://example.com/a"]]);
  });

  it("keeps the closed tabs of other sites, and all of them when a chat's data is cleared", async () => {
    await closeAsync(FIRST, "https://example.com/a");
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "other.example" });
    await requestAsync(BrowserMethods.clearBrowsingData, { profileKey: "workspace-1" });

    expect((await listAsync()).pages).toHaveLength(1);
  });

  it("answers only the app's windows, and refuses requests it can't read", async () => {
    for (const [method, payload] of [[BrowserMethods.readClosedPages, null], [BrowserMethods.reopenClosedPage, { instance: null }], [BrowserMethods.putAwayPages, { instances: [] }]] as const)
      await expect(requestAsync(method, payload, "command-line"), method).rejects.toThrow("Only the app's main process");

    await expect(requestAsync(BrowserMethods.reopenClosedPage, { other: 1 })).rejects.toThrow(WindowRequestUnreadException);
  });
});
