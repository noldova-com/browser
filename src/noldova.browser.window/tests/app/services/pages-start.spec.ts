/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, PageRecord, PageRequest } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { WebViewZooms } from "@noldova/desktop.protocol";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import type { FakeWebView } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("Pages' first tab and zoom", () => {
  const ZOOM: string = "browser.pageZoom";
  let context: WindowContext;
  let pages: Pages;

  async function openAsync(profileKey: string): Promise<PaneTab> {
    const tab: PaneTab | null = await pages.showAsync(pages.open(profileKey, null));
    if (Object.isNull(tab))
      throw new MissingPartError("shown page");
    return tab;
  }

  function viewOf(tab: PaneTab): FakeWebView {
    const view: FakeWebView | undefined = context.views.views.find(t => t === tab.view);
    if (Object.isUndefined(view))
      throw new MissingPartError("view of the tab");
    return view;
  }

  function setZoom(percent: string): void {
    context.settings.set(ZOOM, percent);
    context.raiseSettingChanged(ZOOM, percent, null, true);
  }

  beforeEach(() => {
    context = new WindowContext();
    pages = new Pages(context);
  });

  it("opens a new tab of the person's own once the person closed the last one", async () => {
    context.settings.set("browser.lastTab", "NewTab");
    const tab: PaneTab = await openAsync("links");

    context.closeByPerson(tab.id);

    await vi.waitFor(() => expect(context.opened.map(t => t.title)).toEqual(["New tab", "New tab"]));
    const next: PaneTab | null = await pages.showAsync(context.opened[1]?.instance ?? "");
    expect(!Object.isNull(next) && pages.isOwn(next)).toBe(true);
  });

  it("brings back an unused tab of the person's own at a start with a new tab, and opens one beside a used tab, a chat's or none's", async () => {
    const records: ReadonlyMap<string, JsonValue> = new Map<string, JsonValue>([
      ["used", { instance: "used", profileKey: "links", url: "https://docs.example/" }],
      ["chat", { instance: "chat", profileKey: "workspace-1", url: "" }],
      ["unused", { instance: "unused", profileKey: "links", url: "" }]
    ]);
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === "browser.readPage"
      ? Promise.resolve(records.get(PageRequest.fromJson(parameters).instance) ?? null) : declared(method, parameters);
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");

    context.openDocuments = ["used", "chat", "lost", "unused"];
    await pages.startTabs.startAsync();
    const reused: readonly string[] = context.opened.map(t => t.instance);
    context.openDocuments = ["used", "chat", "lost"];
    await pages.startTabs.startAsync();

    expect([reused, context.opened.length, records.has(context.opened[1]?.instance ?? "unused"), context.opened[0]?.title]).toEqual([["unused"], 2, false, "New tab"]);
  });

  it("keeps the new tab it opens at a start at once, before anything shows it, so the next start uses it again", async () => {
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");

    await pages.startTabs.startAsync();

    expect(context.requests.filter(t => t.method === BrowserMethods.rememberPage).map(t => t.parameters)).toEqual([{ instance: context.opened[0]?.instance, profileKey: "links", url: "" }]);
  });

  it.each([
    { others: ["other"], left: ["other"], opened: "other", what: "the other unused one" },
    { others: [], left: [], opened: null, what: "a new tab" },
    { others: [], left: null, opened: null, what: "a new tab, also when the open tabs can't be read any more" }
  ])("doesn't bring back an unused tab the person closed while the start read it, and shows $what", async ({ others, left, opened }) => {
    const reading: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = async (method, parameters) => {
      if (method !== BrowserMethods.readPage)
        return await declared(method, parameters);
      await reading.promise;
      return { instance: PageRequest.fromJson(parameters).instance, profileKey: "links", url: "" };
    };
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");
    context.openDocuments = ["unused", ...others];

    const starting: Promise<void> = pages.startTabs.startAsync();
    await vi.waitFor(() => expect(context.requests.filter(t => t.method === BrowserMethods.readPage)).toHaveLength(1 + others.length));
    context.openDocuments = left;
    context.closeByPerson("unused");
    reading.resolve();
    await starting;

    const instances: readonly string[] = context.opened.map(t => t.instance);
    expect([instances.length, instances.includes("unused"), Object.isNull(opened) || instances.includes(opened)]).toEqual([1, false, true]);
  });

  it("keeps the address of each link from another app as its tab opens, so both pages come back after the app ended without a warning before it drew them", async () => {
    const links: readonly string[] = ["https://docs.example/first", "https://docs.example/second"];
    context.answer("isBrowserApp", true);
    await Promise.all(links.map(t => pages.openBrowserLinkAsync(t)));
    const records: ReadonlyMap<string, JsonValue> = new Map<string, JsonValue>(context.requests.filter(t => t.method === BrowserMethods.rememberPage)
      .map(t => [PageRecord.fromJson(t.parameters).instance, t.parameters]));
    const instances: readonly string[] = context.opened.map(t => t.instance);

    context = new WindowContext();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: records.get(PageRequest.fromJson(parameters).instance) ?? null }) : declared(method, parameters);
    pages = new Pages(context);
    const addresses: string[] = [];
    for (const instance of instances) {
      const tab: PaneTab | null = await pages.showAsync(instance);
      if (Object.isNull(tab))
        throw new MissingPartError("shown page");
      const view: FakeWebView = viewOf(tab);
      await vi.waitFor(() => expect(view.calls.some(t => t.startsWith("navigate "))).toBe(true));
      addresses.push(...view.calls.filter(t => t.startsWith("navigate ")));
    }

    expect(addresses).toEqual(links.map(t => `navigate ${t}`));
  });

  it("opens another new tab at a start while another window holds the unused one", async () => {
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (method === "browser.readPage")
        return Promise.resolve({ instance: PageRequest.fromJson(parameters).instance, profileKey: "links", url: "" });
      return method === "browser.claimPage" ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null }) : declared(method, parameters);
    };
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");
    context.openDocuments = ["unused"];

    const shown: PaneTab | null = await pages.showAsync("unused");
    await pages.startTabs.startAsync();

    expect([shown, [...pages.elsewhere()], context.opened.map(t => t.title), context.opened.some(t => t.instance === "unused")]).toEqual([null, ["unused"], ["New tab"], false]);
  });

  it("opens a page at the zoom from Settings, and changes the open ones the person didn't zoom as it changes", async () => {
    context.settings.set(ZOOM, "125");
    const [own, chat, zoomed] = [await openAsync("links"), await openAsync("workspace-1"), await openAsync("links")];
    await vi.waitFor(() => expect([own, chat, zoomed].map(t => t.controller.zoom)).toEqual([1.25, 1.25, 1.25]));
    const chosen: number = await zoomed.controller.zoomInAsync();

    setZoom("90");
    await vi.waitFor(() => expect([own, chat, zoomed].map(t => t.controller.zoom)).toEqual([0.9, 0.9, chosen]));
    pages.close();
    setZoom("150");

    expect([own.controller.defaultZoom, context.logs]).toEqual([0.9, []]);
  });

  it("leaves a page at the zoom the person gives it while the runtime part can't keep one", async () => {
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readSiteZooms ? Promise.resolve({ hosts: null }) : declared(method, parameters);
    const tab: PaneTab = await openAsync("links");
    viewOf(tab).emit(new ViewStateEvent("https://docs.example/", "Docs", false, false, false));
    const zoom: number = await tab.controller.zoomInAsync();

    context.emit(BrowserEvents.siteZoomsChanged, null);
    await vi.waitFor(() => expect(context.requests.filter(t => t.method === BrowserMethods.readSiteZooms)).toHaveLength(2));
    setZoom("90");

    expect([zoom > 1, tab.controller.zoom, tab.controller.defaultZoom]).toEqual([true, zoom, 0.9]);
  });

  it("lets the person reset a site whose zoom Settings has now too, after which each of its tabs follows Settings", async () => {
    const tabs: readonly PaneTab[] = [await openAsync("links"), await openAsync("links")];
    for (const tab of tabs)
      viewOf(tab).emit(new ViewStateEvent("https://docs.example/", "Docs", false, false, false));
    const [first, second] = tabs.map(t => t.controller);
    const zoom: number = await first?.zoomInAsync() ?? 0;
    await vi.waitFor(() => expect(second?.zoom).toBe(zoom));

    setZoom(String(Math.round(zoom * 100)));
    const canReset: unknown[] = [first?.zoom === first?.defaultZoom, first?.canResetZoom, second?.canResetZoom];
    await second?.resetZoomAsync();
    await vi.waitFor(() => expect([first?.canResetZoom, second?.canResetZoom]).toEqual([false, false]));
    setZoom("90");

    await vi.waitFor(() => expect([first?.zoom, second?.zoom]).toEqual([0.9, 0.9]));
    expect([canReset, context.siteZooms.size]).toEqual([[true, true, true], 0]);
  });

  it("opens a site at the zoom the person gave it, in a new tab from its first page, and other tabs of it follow at once, but none an agent has", async () => {
    const opening = async (url: string): Promise<PaneTab> => {
      const tab: PaneTab | null = await pages.showAsync(pages.open("links", url));
      if (Object.isNull(tab))
        throw new MissingPartError("shown page");
      const view: FakeWebView = viewOf(tab);
      await vi.waitFor(() => expect(view.calls).toContain(`navigate ${url}`));
      view.emit(new ViewStateEvent(url, "Docs", false, false, false));
      return tab;
    };
    const [first, second, used] = [await opening("https://docs.example/a"), await opening("https://docs.example/b"), await opening("https://docs.example/c")];
    context.emit(BrowserEvents.listedPages, { held: [used.id], opened: [], asking: [] });

    const zoom: number = await first.controller.zoomInAsync();
    await vi.waitFor(() => expect(second.controller.zoom).toBe(zoom));
    await used.controller.zoomOutAsync();
    const third: PaneTab = await opening("https://docs.example/d");

    expect([used.controller.zoom, first.controller.zoom, context.requests.filter(t => t.method === BrowserMethods.rememberZoom).map(t => t.parameters)])
      .toEqual([0.9, zoom, [{ instance: first.id, host: "docs.example", zoom }]]);
    expect(viewOf(third).firstZooms).toEqual(new WebViewZooms(1, new Map([["docs.example", zoom]])));
  });

  it("logs a zoom that a page didn't take", async () => {
    const tab: PaneTab = await openAsync("links");
    viewOf(tab).failNextCall(new Error("gone"));

    setZoom("150");

    await vi.waitFor(() => expect(context.logs).toEqual(["The zoom of pages in Settings wasn't applied to an open page: Error."]));
  });
});
