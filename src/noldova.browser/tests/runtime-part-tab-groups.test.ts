/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, ClosedPage, ClosedPageListing, HistoryListing, KeptTabGroup, KeptTabGroupListing } from "@noldova/browser.protocol";
import { ShellClients } from "@noldova/desktop.protocol";
import { type IMethodHandler, MethodFailureException, RequestContext } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { RuntimePart } from "../src/runtime-part.ts";
import { DatabaseHoldStore } from "../src/services/database-hold-store.ts";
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

describe("RuntimePart's kept groups", () => {
  let context: BrowserContext;
  let part: RuntimePart;

  beforeEach(async () => {
    context = new BrowserContext(new ScriptedViews([]));
    new DatabaseHoldStore(context.database).add(HELD);
    part = new RuntimePart();
    await part.activateAsync(context);
  });

  afterEach(() => part.deactivateAsync());

  function requestAsync(method: string, payload: JsonValue, client: string = ShellClients.mainProcess): Promise<JsonValue> {
    const handler: IMethodHandler | undefined = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new MissingPartError(`method ${method} the part registered`);
    return handler.handleAsync(new RequestContext(client, payload, new AbortController().signal, 1, 1, null, null));
  }

  async function rememberAsync(instance: string, url: string, profileKey: string = "links"): Promise<void> {
    await requestAsync(BrowserMethods.rememberPage, { instance, profileKey, url, title: "Kept", image: ICON });
  }

  // Closes the tabs as a window does with a group the person closes: the group first, then each tab.
  async function closeGroupAsync(name: string, ...instances: readonly string[]): Promise<void> {
    await requestAsync(BrowserMethods.keepTabGroup, { name, color: "Green", instances });
    for (const instance of instances)
      await requestAsync(BrowserMethods.forgetPage, { instance, title: "Example" });
  }

  async function listAsync(): Promise<readonly KeptTabGroup[]> {
    return KeptTabGroupListing.fromJson(await requestAsync(BrowserMethods.readTabGroups, null)).groups;
  }

  async function closedAsync(): Promise<readonly string[]> {
    return ClosedPageListing.fromJson(await requestAsync(BrowserMethods.readClosedPages, null)).pages.map(t => t.url);
  }

  async function onlyAsync(): Promise<KeptTabGroup> {
    const [group]: readonly KeptTabGroup[] = await listAsync();
    if (Object.isUndefined(group))
      throw new MissingPartError("kept group");
    return group;
  }

  async function startAgainAsync(isRestored: boolean): Promise<void> {
    await part.deactivateAsync();
    context = new BrowserContext(new ScriptedViews([]), context.database);
    if (isRestored) {
      context.database.answer("restoredFrom", new Date());
      context.database.answer("settleRestored", () => undefined);
    }
    part = new RuntimePart();
    await part.activateAsync(context);
  }

  function marks(): readonly string[] {
    return new DatabaseHoldStore(context.database).read();
  }

  it("keeps a closed group with its pages in their order across a start, puts none of its tabs among the closed ones, and tells every window without an address", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(SECOND, "https://example.com/b");
    await closeGroupAsync("Garden", SECOND, FIRST);
    const closed: readonly string[] = await closedAsync();
    const told = context.events.get(BrowserEvents.tabGroupsChanged);
    await startAgainAsync(false);

    expect(await onlyAsync()).toMatchObject({ name: "Garden", color: "Green",
      pages: [new ClosedPage(SECOND, "https://example.com/b", "Kept", ICON), new ClosedPage(FIRST, "https://example.com/a", "Kept", ICON)] });
    expect([closed, told]).toEqual([[], [null]]);
  });

  it("keeps only the person's own pages with an address, and no group without one", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(CHAT, "https://example.com/chat", "workspace-1");
    await rememberAsync(EMPTY, "");
    await closeGroupAsync("Garden", FIRST, CHAT, EMPTY, UNKNOWN);
    await rememberAsync(CHAT, "https://example.com/chat", "workspace-1");
    await closeGroupAsync("Chat", CHAT, UNKNOWN);

    expect((await listAsync()).map(t => [t.name, t.pages.map(u => u.url)])).toEqual([["Garden", ["https://example.com/a"]]]);
  });

  it("puts the tabs among the closed ones when their group can't be written, so none is lost", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    context.database.failNext("run", new Error("disk I/O error"));

    await expect(requestAsync(BrowserMethods.keepTabGroup, { name: "Garden", color: "Green", instances: [FIRST] })).rejects.toThrow();

    await requestAsync(BrowserMethods.forgetPage, { instance: FIRST, title: "Example" });

    expect([await listAsync(), await closedAsync()]).toEqual([[], ["https://example.com/a"]]);
  });

  it("puts a tab the person opens again from a group among the closed ones once it closes by itself", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    await rememberAsync(FIRST, "https://example.com/a");
    await requestAsync(BrowserMethods.forgetPage, { instance: FIRST, title: "Example" });

    expect(await closedAsync()).toEqual(["https://example.com/a"]);
  });

  it("opens a group again once, each page under a new instance, one an agent acted in marked before a window hears of it", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(HELD, "https://example.com/b");
    await closeGroupAsync("Garden", FIRST, HELD);
    const { id }: KeptTabGroup = await onlyAsync();
    const closed: readonly string[] = marks();
    const opening: Promise<JsonValue> = requestAsync(BrowserMethods.reopenTabGroup, { instance: id });
    const opened: readonly string[] = marks();
    const { name, color, pages }: KeptTabGroup = KeptTabGroup.fromJson(await opening);
    const again: readonly JsonValue[] = [await requestAsync(BrowserMethods.reopenTabGroup, { instance: id }), await requestAsync(BrowserMethods.reopenTabGroup, { instance: null })];

    expect([name, color, pages.map(t => t.url)]).toEqual(["Garden", "Green", ["https://example.com/a", "https://example.com/b"]]);
    expect(new Set(pages.map(t => t.instance)).difference(new Set([FIRST, HELD])).size).toBe(2);
    expect([closed, opened]).toEqual([[], [pages[1]?.instance]]);
    expect([again, await listAsync()]).toEqual([[null, null], []]);
  });

  it("opens one page of a group under a new instance and keeps the group, and none for a page it doesn't know", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    const page: ClosedPage = ClosedPage.fromJson(await requestAsync(BrowserMethods.openTabGroupPage, { instance: HELD }));
    const none: readonly JsonValue[] = [await requestAsync(BrowserMethods.openTabGroupPage, { instance: UNKNOWN }), await requestAsync(BrowserMethods.openTabGroupPage, { instance: null })];

    expect([page.url, page.instance === HELD, marks()]).toEqual(["https://example.com/a", false, [page.instance]]);
    expect([none, (await onlyAsync()).pages.map(t => t.instance)]).toEqual([[null, null], [HELD]]);
  });

  it("leaves a group in the list when a tab's mark can't be written, so it never opens without", async () => {
    await rememberAsync(HELD, "https://example.com/a");
    await closeGroupAsync("Garden", HELD);
    const { id }: KeptTabGroup = await onlyAsync();
    context.database.failNext("run", new Error("disk I/O error"));

    await expect(requestAsync(BrowserMethods.reopenTabGroup, { instance: id })).rejects.toThrow("disk I/O error");
    expect((await onlyAsync()).id).toBe(id);
  });

  it("holds every page of a group from a restored database", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    await startAgainAsync(true);
    const { pages }: KeptTabGroup = KeptTabGroup.fromJson(await requestAsync(BrowserMethods.reopenTabGroup, { instance: (await onlyAsync()).id }));

    expect(marks()).toEqual(expect.arrayContaining(pages.map(t => t.instance)));
  });

  it("deletes a group and gives it back, and does nothing without one named", async () => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    const group: KeptTabGroup = await onlyAsync();
    await requestAsync(BrowserMethods.deleteTabGroup, { instance: null });
    const kept: readonly KeptTabGroup[] = await listAsync();
    await requestAsync(BrowserMethods.deleteTabGroup, { instance: group.id });
    await requestAsync(BrowserMethods.restoreTabGroup, { instance: null });
    const deleted: readonly KeptTabGroup[] = await listAsync();
    await requestAsync(BrowserMethods.restoreTabGroup, { instance: group.id });

    expect([kept, deleted, await listAsync()]).toEqual([[group], [], [group]]);
  });

  it.each([
    ["the browsing data", BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null }], ["the history", BrowserMethods.clearHistory, null],
    ["the site", BrowserMethods.removeSiteVisits, { host: "example.com" }]
  ] as const)("forgets the groups with %s, also one that closes while it is being cleared", async (_name, method, payload) => {
    await rememberAsync(FIRST, "https://example.com/a");
    await closeGroupAsync("Garden", FIRST);
    await rememberAsync(SECOND, "https://example.com/b");

    await Promise.all([requestAsync(method, payload), closeGroupAsync("Late", SECOND)]);

    expect(await listAsync()).toEqual([]);
  });

  it("takes a page removed from the history out of its group", async () => {
    await part.deactivateAsync();
    const surface: ScriptedViews = new ScriptedViews([]);
    surface.instances.set("view-1", SECOND);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    surface.serveWorlds();
    surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "about:blank", securityOrigin: "null" } } });
    context = new BrowserContext(surface, context.database);
    part = new RuntimePart();
    await part.activateAsync(context);
    surface.open("view-1", "links");
    surface.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "main", url: "https://example.com/b", loaderId: "loader", navigationType: "differentDocument" });
    surface.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "main", url: "https://example.com/b" }, type: "Navigation" });
    await rememberAsync(FIRST, "https://example.com/a");
    await rememberAsync(SECOND, "https://example.com/b");
    await closeGroupAsync("Garden", FIRST, SECOND);
    const [visit] = HistoryListing.fromJson(await requestAsync(BrowserMethods.readHistory, { text: "", before: null })).visits;

    await requestAsync(BrowserMethods.removeVisit, { id: visit?.id ?? 0 });

    expect((await onlyAsync()).pages.map(t => t.url)).toEqual(["https://example.com/a"]);
  });

  it.each([
    [BrowserMethods.readTabGroups, null], [BrowserMethods.keepTabGroup, { name: "Garden", color: "Green", instances: [] }], [BrowserMethods.reopenTabGroup, { instance: FIRST }],
    [BrowserMethods.deleteTabGroup, { instance: FIRST }], [BrowserMethods.restoreTabGroup, { instance: FIRST }], [BrowserMethods.openTabGroupPage, { instance: FIRST }]
  ] as const)("takes %s only from a window of the app", async (method, payload) => {
    await expect(requestAsync(method, payload, "other")).rejects.toThrow(MethodFailureException);
  });
});
