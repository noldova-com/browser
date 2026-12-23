/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import { ShellClients, WebViewDocument, WebViewEventKind, WebViewPrivacy, WebViewRequest, WebViewResourceType, WebViewVerdict } from "@noldova/desktop.protocol";
import { type IWebViewFilter, MethodFailureException, RequestContext } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FilterDownloaded } from "../src/models/filter-downloaded.ts";
import { FilterText } from "../src/models/filter-text.ts";
import { FilterTexts } from "../src/models/filter-texts.ts";
import { RuntimePart } from "../src/runtime-part.ts";
import { FilterCompilation } from "../src/services/filter-compilation.ts";
import { FilterCompiler } from "../src/services/filter-compiler.ts";
import { FilterDownloads } from "../src/services/filter-downloads.ts";
import type { JsonValue } from "../src/types/json-value.ts";
import { BrowserContext } from "./fixtures/desktop-fakes.fixture.ts";
import { FilterServer } from "./fixtures/filter-server.fixture.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";
import { TemporaryFolder } from "./fixtures/temporary-folder.fixture.ts";

const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const REQUEST: WebViewRequest = new WebViewRequest("view-1", "https://ads.example/a.js", WebViewResourceType.Script, "https://news.example", "https://news.example");

function requestAsync(context: BrowserContext, method: string, payload: JsonValue = null, window: number | null = 1): Promise<JsonValue> {
  return Promise.resolve(context.methods.get(method)?.handleAsync(new RequestContext(ShellClients.mainProcess, payload, new AbortController().signal, 1, window)) ?? null);
}

function contextIn(folder: TemporaryFolder): BrowserContext {
  const views: ScriptedViews = new ScriptedViews([]);
  views.instances.set("view-1", INSTANCE);
  views.acknowledge(...ScriptedViews.emptyReplies);
  views.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L1", url: "https://news.example/", securityOrigin: "https://news.example" } } });
  const context: BrowserContext = new BrowserContext(views);
  context.answer("getWorkFolderAsync", () => Promise.resolve(folder.path));
  return context;
}

// Noldova Desktop reports the views that are open, also after a restart of the runtime part, only once the part is active.
async function activateAsync(part: RuntimePart, context: BrowserContext): Promise<void> {
  await part.activateAsync(context);
  context.views.open("view-1", "workspace-1");
}

function filterOf(context: BrowserContext): IWebViewFilter | undefined {
  return context.webViews.callsOf("filter").at(0)?.[0] as IWebViewFilter | undefined;
}

async function showAsync(context: BrowserContext): Promise<void> {
  context.views.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "F1", loaderId: "L2", navigationType: "differentDocument" });
  await filterOf(context)?.injectAsync?.(new WebViewDocument("view-1", "https://news.example/"));
  context.views.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "F1", loaderId: "L2", url: "https://news.example/" } });
}

describe("RuntimePart, the ad blocker", () => {
  // A thread loads the whole filter package from the disk before it compiles a rule, which takes seconds on a slow machine. So the lists are compiled here,
  // and FilterCompilation's own tests start the real thread.
  beforeEach(() => void vi.spyOn(FilterCompilation, "runAsync").mockImplementation(texts => Promise.resolve(FilterCompiler.compile(texts))));

  afterEach(() => void vi.restoreAllMocks());

  it("filters its views' pages with the lists an update brings, and turns on and off with its settings, without a restart", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const wanted: boolean[] = [];
    const read = vi.spyOn(FilterDownloads.prototype, "readAsync").mockImplementation((_signal: AbortSignal, wanting: AbortSignal) => {
      wanted.push(!wanting.aborted);
      return Promise.resolve(new FilterDownloaded(new FilterTexts([new FilterText("||ads.example^")], FilterServer.scriptlets), new Map<string, string>(), []));
    });
    const context: BrowserContext = contextIn(folder);
    const part: RuntimePart = new RuntimePart();
    await activateAsync(part, context);
    const filter: IWebViewFilter | undefined = filterOf(context);

    const before: readonly unknown[] = [await requestAsync(context, BrowserMethods.readFilterLists), filter?.judge(REQUEST), read.mock.calls.length];
    context.changeSetting("browser.blockAds", true);
    const updated: JsonValue = await requestAsync(context, BrowserMethods.updateFilterLists);
    await showAsync(context);
    const on: readonly unknown[] = [filter?.judge(REQUEST), await requestAsync(context, BrowserMethods.readBlocking, { instance: INSTANCE })];
    context.changeSetting("browser.unblockedSites", "news.example");
    const site: unknown = filter?.judge(REQUEST);
    context.changeSetting("browser.runScriptlets", false);
    await requestAsync(context, BrowserMethods.updateFilterLists);
    context.views.emitViewEvent("view-1", WebViewEventKind.Closed);

    expect(before).toEqual([expect.objectContaining({ updatedAt: null, isUpdating: false, hasFailed: false }), WebViewVerdict.Allow, 0]);
    expect(updated).toEqual({
      titles: ["EasyList", "EasyPrivacy", "uBlock filters", "uBlock filters: Privacy", "uBlock filters: Badware risks", "uBlock filters: Unbreak", "uBlock filters: Quick fixes", "AdGuard disguised trackers"],
      updatedAt: expect.any(Number), isUpdating: false, hasFailed: false, lacksScriptlets: false
    });
    expect([wanted.at(0), wanted.at(-1)]).toEqual([true, false]);
    expect([on, site]).toEqual([[WebViewVerdict.Block, { instance: INSTANCE, state: "On", count: 1, hosts: [{ host: "ads.example", count: 1 }], tracking: "On", isTrackingPending: false }], WebViewVerdict.Allow]);
    expect(await requestAsync(context, BrowserMethods.readBlocking, { instance: INSTANCE })).toMatchObject({ count: 0 });
    expect(context.events.get(BrowserEvents.filterListsChanged)).toContainEqual(updated);
    await part.deactivateAsync();
    expect(context.webViews.activeCallsOf("filter")).toEqual([]);
  });

  it("tells the window what it blocked on a page", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const context: BrowserContext = contextIn(folder);
    const part: RuntimePart = new RuntimePart();
    await activateAsync(part, context);
    await requestAsync(context, BrowserMethods.readyPage, { instance: INSTANCE });

    await showAsync(context);
    await vi.waitFor(() => expect(context.events.get(BrowserEvents.pageBlocking)).toEqual([{ instance: INSTANCE, state: "Off", count: 0, hosts: [], tracking: "On", isTrackingPending: false }]));
    await part.deactivateAsync();
  });

  it.each([
    ["asks for a reload of a page that was open before a restart", "https://news.example/", true],
    ["asks for nothing in a new tab, whose first page still loads", "about:blank", false]
  ])("%s", async (_, url, isPending) => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const context: BrowserContext = contextIn(folder);
    context.views.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L1", url, securityOrigin: "https://news.example" } } });
    const part: RuntimePart = new RuntimePart();
    await activateAsync(part, context);
    await requestAsync(context, BrowserMethods.readyPage, { instance: INSTANCE });
    context.views.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "F1", loaderId: "L2", navigationType: "differentDocument" });

    await vi.waitFor(async () => expect(await requestAsync(context, BrowserMethods.readBlocking, { instance: INSTANCE })).toMatchObject({ tracking: "On", isTrackingPending: isPending }));
    await part.deactivateAsync();
  });

  it("gives each workspace its privacy as the part starts and as a page opens, and again with a change, which the windows hear of", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const context: BrowserContext = contextIn(folder);
    const part: RuntimePart = new RuntimePart();
    await activateAsync(part, context);
    context.views.open("view-2", "second");
    const given = (): readonly unknown[] => context.webViews.callsOf("setPrivacyAsync")
      .map(([key, privacy]) => [key, (privacy as WebViewPrivacy).thirdPartyCookies, (privacy as WebViewPrivacy).exemptSites]);
    const [first]: readonly unknown[] = context.webViews.callsOf("setPrivacyAsync").map(([key]) => key);
    const opened: readonly unknown[] = given();
    await requestAsync(context, BrowserMethods.readyPage, { instance: INSTANCE });
    await showAsync(context);
    context.changeSetting("browser.trackingSites", "news.example");

    expect([opened, given().slice(2)]).toEqual([[[first, "Block", []], ["second", "Block", []]], [[first, "Block", ["news.example"]], ["second", "Block", ["news.example"]]]]);
    await vi.waitFor(() => expect(context.events.get(BrowserEvents.pageBlocking)?.at(-1)).toEqual({ instance: INSTANCE, state: "Off", count: 0, hosts: [], tracking: "SiteOff", isTrackingPending: true }));
    expect(await requestAsync(context, BrowserMethods.readyPage, { instance: INSTANCE })).toBeNull();
    await part.deactivateAsync();
  });

  it.each([BrowserMethods.readBlocking, BrowserMethods.readFilterLists, BrowserMethods.updateFilterLists])("answers %s only to a window", async method => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const context: BrowserContext = contextIn(folder);
    const part: RuntimePart = new RuntimePart();
    await activateAsync(part, context);

    await expect(requestAsync(context, method, { instance: INSTANCE }, null)).rejects.toBeInstanceOf(MethodFailureException);
    await part.deactivateAsync();
  });
});
