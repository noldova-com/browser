/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import { ShellClients, WebViewDocument, WebViewEventKind, WebViewRequest, WebViewResourceType, WebViewVerdict } from "@noldova/desktop.protocol";
import { type IWebViewFilter, MethodFailureException, RequestContext } from "@noldova/desktop.runtime";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FilterDownloaded } from "../src/models/filter-downloaded.ts";
import { FilterText } from "../src/models/filter-text.ts";
import { FilterTexts } from "../src/models/filter-texts.ts";
import { RuntimePart } from "../src/runtime-part.ts";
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
  const views: ScriptedViews = new ScriptedViews(["view-1"]);
  views.instances.set("view-1", INSTANCE);
  views.acknowledge(...ScriptedViews.emptyReplies);
  views.answer("Page.getFrameTree", { frameTree: { frame: { id: "F1", loaderId: "L1", url: "https://news.example/", securityOrigin: "https://news.example" } } });
  const context: BrowserContext = new BrowserContext(views);
  context.answer("getWorkFolderAsync", () => Promise.resolve(folder.path));
  return context;
}

function filterOf(context: BrowserContext): IWebViewFilter | undefined {
  return context.webViews.callsOf("filter").at(0)?.[0] as IWebViewFilter | undefined;
}

describe("RuntimePart, the ad blocker", () => {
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
    await part.activateAsync(context);
    const filter: IWebViewFilter | undefined = filterOf(context);

    const before: readonly unknown[] = [await requestAsync(context, BrowserMethods.readFilterLists), filter?.judge(REQUEST), read.mock.calls.length];
    context.changeSetting("browser.blockAds", true);
    const updated: JsonValue = await requestAsync(context, BrowserMethods.updateFilterLists);
    await filter?.injectAsync?.(new WebViewDocument("view-1", "https://news.example/"));
    context.views.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "F1", url: "https://news.example/" } });
    const on: readonly unknown[] = [filter?.judge(REQUEST), await requestAsync(context, BrowserMethods.readBlocking, { instance: INSTANCE })];
    context.changeSetting("browser.unblockedSites", "news.example");
    const site: unknown = filter?.judge(REQUEST);
    context.changeSetting("browser.runScriptlets", false);
    await requestAsync(context, BrowserMethods.updateFilterLists);
    context.views.emitViewEvent("view-1", WebViewEventKind.Closed);

    expect(before).toEqual([expect.objectContaining({ updatedAt: null, isUpdating: false, hasFailed: false }), WebViewVerdict.Allow, 0]);
    expect(updated).toEqual({
      titles: ["EasyList", "EasyPrivacy", "uBlock filters", "uBlock filters: Privacy", "uBlock filters: Badware risks", "uBlock filters: Unbreak", "uBlock filters: Quick fixes"],
      updatedAt: expect.any(Number), isUpdating: false, hasFailed: false, lacksScriptlets: false
    });
    expect([wanted.at(0), wanted.at(-1)]).toEqual([true, false]);
    expect([on, site]).toEqual([[WebViewVerdict.Block, { instance: INSTANCE, state: "On", count: 1, hosts: [{ host: "ads.example", count: 1 }] }], WebViewVerdict.Allow]);
    expect(await requestAsync(context, BrowserMethods.readBlocking, { instance: INSTANCE })).toMatchObject({ count: 0 });
    expect(context.events.get(BrowserEvents.filterListsChanged)).toContainEqual(updated);
    await part.deactivateAsync();
    expect(context.webViews.activeCallsOf("filter")).toEqual([]);
  });

  it("tells the window what it blocked on a page", async () => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const context: BrowserContext = contextIn(folder);
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);

    await filterOf(context)?.injectAsync?.(new WebViewDocument("view-1", "https://news.example/"));
    context.views.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "F1", url: "https://news.example/" } });
    await vi.waitFor(() => expect(context.events.get(BrowserEvents.pageBlocking)).toEqual([{ instance: INSTANCE, state: "Off", count: 0, hosts: [] }]));
    await part.deactivateAsync();
  });

  it.each([BrowserMethods.readBlocking, BrowserMethods.readFilterLists, BrowserMethods.updateFilterLists])("answers %s only to a window", async method => {
    await using folder: TemporaryFolder = await TemporaryFolder.createAsync();
    const context: BrowserContext = contextIn(folder);
    const part: RuntimePart = new RuntimePart();
    await part.activateAsync(context);

    await expect(requestAsync(context, method, { instance: INSTANCE }, null)).rejects.toBeInstanceOf(MethodFailureException);
    await part.deactivateAsync();
  });
});
