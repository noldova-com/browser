/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { BookmarkListing, BrowserMethods, HistoryListing, PageRecord, SearchOpening, TypedSites } from "@noldova/browser.protocol";
import { ShellClients, WebViewEventKind } from "@noldova/desktop.protocol";
import { type IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { RuntimePart } from "../src/runtime-part.ts";
import { DatabaseHoldStore } from "../src/services/database-hold-store.ts";
import { DatabasePageStore } from "../src/services/database-page-store.ts";
import type { JsonValue } from "../src/types/json-value.ts";
import { BrowserContext } from "./fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { ProductFile } from "./fixtures/product-file.fixture.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const OWN: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";

describe("RuntimePart in an app that is a browser", () => {
  let surface: ScriptedViews;
  let context: BrowserContext;
  let part: RuntimePart;

  // The person's own tab opens under the part, and a page of an app's workspace is open before.
  beforeEach(async () => {
    surface = new ScriptedViews(["view-1"]);
    surface.instances.set("view-2", OWN);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    surface.serveWorlds();
    surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "about:blank", securityOrigin: "null" } } });
    context = new BrowserContext(surface);
    context.runIn(new ProductFile(null));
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

  it("marks a tab from another program before it opens so a saved Allow cannot carry over", async () => {
    const request = { profileKey: "links", instance: OWN, url: "http://localhost:3000/" };
    for (const [url, reason] of [["file:///page", "NotWeb"], ["javascript:void(0)", "NotWeb"], ["https://user@example.com", "Credentials"]] as const)
      expect(await requestAsync(BrowserMethods.prepareBrowserLink, { ...request, url })).toEqual({ kind: "Refused", reason });
    expect(await requestAsync(BrowserMethods.prepareBrowserLink, { profileKey: request.profileKey, url: request.url })).toEqual({ kind: "Left" });
    expect(await requestAsync(BrowserMethods.prepareBrowserLink, { ...request, profileKey: "other" })).toEqual({ kind: "Left" });
    expect(await requestAsync(BrowserMethods.readListedPages, null)).toMatchObject({ asking: [] });

    for (const origin of ["http://localhost:3000", "http://169.254.1.1", "http://0.0.0.0:3000"])
      expect(await requestAsync(BrowserMethods.prepareBrowserLink, { ...request, url: `${origin}/` })).toEqual({ kind: "Allowed", origin });

    expect(await requestAsync(BrowserMethods.readListedPages, null)).toMatchObject({ asking: [OWN], held: [], opened: [] });
  });

  it("accepts a saved page only through the browser app's launch request and keeps asking in its tab", async () => {
    const request = { profileKey: "links", instance: OWN, url: "file:///Page%20one.html" };
    expect(await requestAsync(BrowserMethods.prepareBrowserLink, { ...request, url: "file:///" + "x".repeat(32_768) + ".html" }))
      .toEqual({ kind: "Refused", reason: "TooLong" });
    for (const url of ["file:///folder/page.html", "file:///notes.txt", "file://server/share/page.html", "file:///folder/a%2Fb.html", "file:///folder/../page.html"])
      expect(await requestAsync(BrowserMethods.prepareBrowserLink, { ...request, url })).toMatchObject({ kind: "Refused" });
    expect(await requestAsync(BrowserMethods.allowTypedAddress, request)).toMatchObject({ kind: "Refused" });
    expect(await requestAsync(BrowserMethods.readListedPages, null)).toMatchObject({ asking: [] });
    for (const url of [request.url, request.url + "#section%2Fpart", "file:///second.HTM", "file:///third.xhtml"])
      expect(await requestAsync(BrowserMethods.prepareBrowserLink, { ...request, url })).toMatchObject({ kind: "Allowed" });
    expect(await requestAsync(BrowserMethods.readListedPages, null)).toMatchObject({ asking: [OWN], held: [], opened: [] });
  });

  // Goes to the address as the person does who types it, and to the next one with a press on a link. The last request waits its turn behind the press.
  async function visitAsync(typed: string, pressed: string, viewId: string = "view-2"): Promise<void> {
    await requestAsync(BrowserMethods.allowTypedAddress, { profileKey: "links", url: typed, instance: surface.instances.get(viewId) ?? null });
    load(typed, viewId);
    surface.emitViewEvent(viewId, WebViewEventKind.LinkPressed, { address: pressed });
    load(pressed, viewId);
    await requestAsync(BrowserMethods.allowTypedAddress, { profileKey: "links", url: typed });
  }

  function load(url: string, viewId: string = "view-2"): void {
    surface.emitProtocolEvent(viewId, "Page.frameStartedNavigating", { frameId: "main", url, loaderId: "loader", navigationType: "differentDocument" });
    surface.emitProtocolEvent(viewId, "Page.frameNavigated", { frame: { id: "main", url }, type: "Navigation" });
  }

  // What the module's own database keeps, by workspace.
  function kept(): readonly unknown[] {
    return context.database.readAll("SELECT profile_key, origin FROM allowed_origins ORDER BY origin").map(t => Object.values(t));
  }

  // Every site the history's file names.
  function namedInHistory(): readonly unknown[] {
    using file: DatabaseSync = new DatabaseSync(path.join(context.moduleFolder, "history.sqlite"), { readOnly: true });
    return file.prepare("SELECT host FROM visits UNION SELECT host FROM cleared_hosts UNION SELECT host FROM visit_icons").all().map(t => t["host"]);
  }

  it("keeps no list of the person's sites beside the history, whose sites the address field completes", async () => {
    await visitAsync("https://typed.example/a", "https://pressed.example/b");

    expect(await requestAsync(BrowserMethods.readTypedSites, null)).toEqual({ hosts: ["pressed.example", "typed.example"] });
    expect(kept()).toEqual([]);
  });

  it("completes no site of a tab that a page opened by itself, until the person goes there themself", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    await requestAsync(BrowserMethods.openFromPage, { instance, opener: OWN, isByPage: true });
    surface.instances.set("view-3", instance);
    surface.open("view-3", "links");
    await requestAsync(BrowserMethods.readyPage, { instance });
    load("https://looks-known.example/", "view-3");
    const opened: JsonValue = await requestAsync(BrowserMethods.readTypedSites, null);
    const { visits }: HistoryListing = HistoryListing.fromJson(await requestAsync(BrowserMethods.readHistory, { text: "", before: null }));
    await visitAsync("https://looks-known.example/", "https://also.example/b", "view-3");

    expect([opened, visits.map(t => t.url)]).toEqual([{ hosts: [] }, ["https://looks-known.example/"]]);
    expect(await requestAsync(BrowserMethods.readTypedSites, null)).toEqual({ hosts: ["also.example", "looks-known.example"] });
  });

  it("completes the site of a search and of a typed address's redirect, and none that a tab went on to when nothing says that the person chose it", async () => {
    load("https://opened.example/");
    load("https://looks-known.example/");
    const { url } = SearchOpening.fromJson(await requestAsync(BrowserMethods.openSearch, { text: "rust", instance: OWN }));
    load(url ?? "");
    await requestAsync(BrowserMethods.passTypedRedirect, { instance: OWN, profileKey: "links", url: "https://www.moved.example/" });
    load("https://www.moved.example/");
    expect(await requestAsync(BrowserMethods.passTypedRedirect, { instance: OWN, profileKey: "links", url: "file:///etc/hosts" })).toMatchObject({ kind: "Refused" });
    const { hosts }: TypedSites = TypedSites.fromJson(await requestAsync(BrowserMethods.readTypedSites, null));

    expect(hosts.toSorted()).toEqual([new URL(url ?? "").host, "opened.example", "www.moved.example"].toSorted());
  });

  it("writes no site down while the person has the history off", async () => {
    context.changeSetting("browser.saveHistory", false);
    await visitAsync("https://typed.example/a", "https://pressed.example/b");

    expect(await requestAsync(BrowserMethods.readTypedSites, null)).toEqual({ hosts: [] });
    expect([kept(), namedInHistory()]).toEqual([[], []]);
  });

  it("names a site nowhere any more once the person removes it from the history", async () => {
    await visitAsync("https://typed.example/a", "https://pressed.example/b");
    await requestAsync(BrowserMethods.removeSiteVisits, { host: "typed.example" });

    expect(await requestAsync(BrowserMethods.readTypedSites, null)).toEqual({ hosts: ["pressed.example"] });
    expect([kept(), namedInHistory()]).toEqual([[], ["pressed.example"]]);
  });

  it.each([[BrowserMethods.clearHistory, null], [BrowserMethods.clearBrowsingData, { profileKey: "links", part: "History", since: null }]] as const)("names no site any more after %s, and keeps the bookmarks and the open tabs", async (method, payload) => {
    await visitAsync("https://typed.example/a", "https://pressed.example/b");
    await requestAsync(BrowserMethods.addBookmark, { url: "https://typed.example/a", name: "Garden", image: null });
    await requestAsync(BrowserMethods.rememberPage, { instance: OWN, profileKey: "links", url: "https://pressed.example/b" });
    await requestAsync(method, payload);

    expect(await requestAsync(BrowserMethods.readTypedSites, null)).toEqual({ hosts: [] });
    expect([kept(), namedInHistory()]).toEqual([[], []]);
    expect(HistoryListing.fromJson(await requestAsync(BrowserMethods.readHistory, { text: "", before: null })).visits).toEqual([]);
    expect(BookmarkListing.fromJson(await requestAsync(BrowserMethods.readBookmarks, null)).bookmarks.map(t => t.url)).toEqual(["https://typed.example/a"]);
    expect(await requestAsync(BrowserMethods.readPage, { instance: OWN })).toMatchObject({ url: "https://pressed.example/b" });
  });

  it("still keeps the sites of a page that opens only those on its list", async () => {
    await requestAsync(BrowserMethods.allowTypedAddress, { profileKey: "workspace-1", url: "https://typed.example/" });

    expect(kept()).toEqual([["workspace-1", "https://typed.example"]]);
  });

  it("opens the tabs of a restored database like any others, since no agent acted there, and is done with the restore", async () => {
    let settled: number = 0;
    new DatabasePageStore(context.database).write(new PageRecord(OWN, "links", "https://typed.example/a"));
    await part.deactivateAsync();
    context = new BrowserContext(new ScriptedViews([]), context.database);
    context.runIn(new ProductFile(null));
    context.database.answer("restoredFrom", new Date());
    context.database.answer("settleRestored", () => void settled++);
    part = new RuntimePart();
    await part.activateAsync(context);
    await requestAsync(BrowserMethods.holdPages, { instances: [OWN] });

    expect([settled, new DatabaseHoldStore(context.database).read()]).toEqual([1, []]);
  });

  it.each([["has agents", "permissions", "browser"], ["shows web pages through another module", null, "other"], ["is no browser", null, null]])("keeps the list whatever the history holds in an app that %s", async (_name, permissionsModule, browserModule) => {
    context.runIn(new ProductFile(permissionsModule, browserModule));
    expect(await requestAsync(BrowserMethods.prepareBrowserLink, { profileKey: "links", instance: OWN, url: "https://typed.example/" })).toEqual({ kind: "Left" });
    context.changeSetting("browser.saveHistory", false);
    await visitAsync("https://typed.example/a", "https://pressed.example/b");

    expect(await requestAsync(BrowserMethods.readTypedSites, null)).toEqual({ hosts: ["typed.example", "pressed.example"] });
    await requestAsync(BrowserMethods.clearHistory, null);
    expect(kept()).toEqual([["links", "https://pressed.example"], ["links", "https://typed.example"]]);
  });
});
