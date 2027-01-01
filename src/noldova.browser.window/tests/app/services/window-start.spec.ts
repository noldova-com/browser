/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods, OpenPagesRequest } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("WindowStart", () => {
  let context: WindowContext;
  let pages: Pages;
  let declared: WindowContext["answerRequest"];

  beforeEach(() => {
    context = new WindowContext();
    declared = context.answerRequest;
    pages = new Pages(context);
  });

  function answerPutAway(instances: readonly string[], isStart: boolean): void {
    context.answerRequest = (method, parameters) => method === BrowserMethods.putAwayPages ? Promise.resolve({ instances, isStart }) : declared(method, parameters);
  }

  function requestsOf(method: string): readonly JsonValue[] {
    return context.requests.filter(t => t.method === method).map(t => t.parameters);
  }

  it.each(["LastTabs", "LastTabsAndNewTab"])("replaces an unused tab restored by %s only after opening the launch link", async choice => {
    context.answer("isBrowserApp", true);
    context.settings.set("browser.startTabs", choice);
    context.openDocuments = ["unused"];
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage
      ? Promise.resolve({ instance: "unused", profileKey: "links", url: "" }) : declared(method, parameters);
    await pages.start.startAsync();
    const address = "https://example.com/launch";
    const close = vi.spyOn(context, "closeDocument");
    const open = vi.spyOn(context, "openDocument");
    await pages.openBrowserLinkAsync(address, true);
    expect(open).toHaveBeenCalledBefore(close);
    expect(context.closed).toEqual(["unused"]);
    expect(context.opened.at(-1)?.title).toBe(address);
  });

  it("leaves a restored page and a later link in separate tabs", async () => {
    context.answer("isBrowserApp", true);
    context.openDocuments = ["saved"];
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage
      ? Promise.resolve({ instance: "saved", profileKey: "links", url: "https://example.com/saved" }) : declared(method, parameters);
    await pages.start.startAsync();
    await pages.openBrowserLinkAsync("https://example.com/launch", true);
    expect(context.opened).toHaveLength(1);
    expect(context.closed).toEqual([]);
  });

  it.each(["missing", "workspace", "edited", "closed"])("keeps a restored tab when its record is %s as the launch link arrives", async change => {
    context.answer("isBrowserApp", true);
    context.openDocuments = ["saved"];
    await pages.start.startAsync();
    const record = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage ? record.promise : declared(method, parameters);
    const before = requestsOf(BrowserMethods.readPage).length;
    const opening = pages.openBrowserLinkAsync("https://example.com/launch", true);
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.readPage)).toHaveLength(before + 1));
    if (change === "edited")
      pages.keepFileTab("saved");
    if (change === "closed")
      pages.close();
    record.resolve(change === "missing" ? null : { instance: "saved", profileKey: change === "workspace" ? "workspace-1" : "links", url: "" });
    await opening;
    expect(context.closed).toEqual([]);
  });

  it("keeps a restored empty startup tab held in another window", async () => {
    context.answer("isBrowserApp", true);
    context.openDocuments = ["elsewhere"];
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage
      ? Promise.resolve({ instance: "elsewhere", profileKey: "links", url: "" })
      : method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null }) : declared(method, parameters);
    await pages.start.startAsync();
    expect(await pages.showAsync("elsewhere")).toBeNull();
    expect(pages.elsewhere().has("elsewhere")).toBe(true);
    await pages.openBrowserLinkAsync("https://example.com/launch", true);
    expect(context.closed).toEqual([]);
  });

  it("keeps a startup tab whose address the person edited before the launch link arrived", async () => {
    context.answer("isBrowserApp", true);
    await pages.start.startAsync();
    const tab = context.opened[0]?.instance ?? "";
    pages.keepFileTab(tab);
    await pages.openBrowserLinkAsync("https://example.com/launch", true);
    expect(context.opened).toHaveLength(2);
    expect(context.closed).not.toContain(tab);
  });

  it("keeps the unused tab for a link without the launch flag", async () => {
    context.answer("isBrowserApp", true);
    await pages.start.startAsync();
    await pages.openBrowserLinkAsync("https://example.com/other");
    expect(context.opened.map(t => t.title)).toEqual(["New tab", "https://example.com/other"]);
    expect(context.closed).toEqual([]);
  });

  it.each(["LastTabs", "LastTabsAndNewTab"])("leaves the tabs from last time with %s", async choice => {
    context.settings.set("browser.startTabs", choice);
    context.openDocuments = ["page-1"];
    await pages.start.startAsync();

    expect([context.closed, requestsOf(BrowserMethods.putAwayPages), requestsOf(BrowserMethods.holdPages).length, context.opened.length]).toEqual([[], [], 1, choice === "LastTabs" ? 0 : 1]);
  });

  it("opens no new tab beside a tab that moved to the window it opened for, and keeps its own beside the rest", async () => {
    context.settings.set("browser.startTabs", "LastTabsAndNewTab");
    context.openDocuments = ["moved"];
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.resolve({ agents: [], refused: [], hasArrived: true }) : declared(method, parameters);
    await pages.start.startAsync();

    expect([context.opened, pages.beganWithMovedTab, pages.start.isOver()]).toEqual([[], true, true]);
  });

  it("opens a new tab, then closes the tabs the runtime part put away with the history and the bookmarks, and tells it the rest", async () => {
    context.settings.set("browser.startTabs", "NewTab");
    context.openDocuments = ["own", "chat"];
    context.openLists.set("browser.history", ["history"]);
    context.openLists.set("browser.bookmarks", ["bookmarks"]);
    answerPutAway(["own"], true);
    const closedAtOpen: number[] = [];
    vi.spyOn(pages, "open").mockImplementationOnce(() => {
      closedAtOpen.push(context.closed.length);
      return "new";
    });
    await pages.start.startAsync();

    expect([closedAtOpen, context.closed, requestsOf(BrowserMethods.putAwayPages)]).toEqual([[0], ["own", "history", "bookmarks"], [new OpenPagesRequest(["own", "chat"]).toJson()]]);
    expect(context.requests.map(t => t.method).filter(t => t === BrowserMethods.putAwayPages || t === BrowserMethods.holdPages)).toEqual([BrowserMethods.putAwayPages, BrowserMethods.holdPages]);
  });

  it("is over once the window has its tabs, also when the part goes on in the same window", async () => {
    const before: boolean = pages.start.isOver();
    await pages.start.startAsync();
    const other: Pages = new Pages(new WindowContext());
    await other.start.resumeAsync();

    expect([before, pages.start.isOver(), other.start.isOver()]).toEqual([false, true, true]);
  });

  it("opens an empty tab that stays blank until it closes", async () => {
    context.settings.set("browser.startTabs", "EmptyTab");
    await pages.start.startAsync();
    const instance: string = context.opened[0]?.instance ?? "";
    const isBlank: boolean = pages.isBlank(instance);
    context.closeByPerson(instance);

    expect([context.opened.map(t => t.title), isBlank, pages.isBlank(instance)]).toEqual([["New tab"], true, false]);
  });

  it("opens the chosen page as a page of the person's own", async () => {
    context.settings.set("browser.startTabs", "ChosenPage");
    context.settings.set("browser.startPage", "example.com");
    context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Allowed", origin: "https://example.com" }) : declared(method, parameters);
    await pages.start.startAsync();
    const tab: PaneTab | null = await pages.showAsync(context.opened[0]?.instance ?? "");

    expect([context.opened.map(t => t.title), requestsOf(BrowserMethods.allowTypedAddress).length, !Object.isNull(tab) && pages.isOwn(tab)]).toEqual([["https://example.com/"], 1, true]);
  });

  it.each(["", "not an address"])("opens a new tab while the chosen page is %j", async text => {
    context.settings.set("browser.startTabs", "ChosenPage");
    context.settings.set("browser.startPage", text);
    await pages.start.startAsync();

    expect([context.opened.map(t => t.title), context.logs]).toEqual([["New tab"], []]);
  });

  it("opens a new tab instead of a chosen page the runtime part refuses, and logs it without the address", async () => {
    context.settings.set("browser.startTabs", "ChosenPage");
    context.settings.set("browser.startPage", "example.com");
    context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Refused", reason: "Local" }) : declared(method, parameters);
    await pages.start.startAsync();

    expect([context.opened.map(t => t.title), context.logs]).toEqual([["New tab"], ["The page chosen for the start didn't open, so a new tab opens: LinkRefusedException."]]);
  });

  it.each([["browser.history", "history"], ["browser.bookmarks", "bookmarks"]])("opens a tab in place of %s in a window that starts with that alone, and closes nothing else", async (name, instance) => {
    context.settings.set("browser.startTabs", "NewTab");
    context.openLists.set(name, [instance]);
    answerPutAway([], true);
    await pages.start.startAsync();

    expect([context.opened.map(t => t.title), context.closed]).toEqual([["New tab"], [instance]]);
  });

  it.each([["browser.history", "history", "browser.bookmarks", "bookmarks"], ["browser.bookmarks", "bookmarks", "browser.history", "history"]])(
    "keeps %s, its %s closed and opened again by the person while the chosen page opens, and closes %s from last time", async (name, instance, other, untouched) => {
      context.settings.set("browser.startTabs", "ChosenPage");
      context.settings.set("browser.startPage", "example.com");
      context.openLists.set(name, [instance]);
      context.openLists.set(other, [untouched]);
      const allowing = Promise.withResolvers<JsonValue>();
      answerPutAway([], true);
      const answered: WindowContext["answerRequest"] = context.answerRequest;
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? allowing.promise : answered(method, parameters);
      const starting: Promise<void> = pages.start.startAsync();
      await vi.waitFor(() => expect(requestsOf(BrowserMethods.allowTypedAddress)).toHaveLength(1));
      context.closeByPerson(instance, name);
      if (name === "browser.history")
        pages.showHistory();
      else
        pages.showBookmarks();
      allowing.resolve({ kind: "Allowed", origin: "https://example.com" });
      await starting;

      expect(context.closed).toEqual([untouched]);
    });

  it("opens nothing more in a window that loads again with its tabs, and a tab in one without any", async () => {
    context.settings.set("browser.startTabs", "NewTab");
    context.openDocuments = ["own"];
    answerPutAway([], false);
    await pages.start.startAsync();
    const again: number = context.opened.length;
    context.openDocuments = [];
    await pages.start.startAsync();

    expect([again, context.opened.length, context.closed]).toEqual([0, 1, []]);
  });

  it.each(["browser.history", "browser.bookmarks"])("opens nothing beside %s in a window that loads again with that alone", async name => {
    context.settings.set("browser.startTabs", "NewTab");
    context.openLists.set(name, ["only"]);
    answerPutAway([], false);
    await pages.start.startAsync();

    expect([context.opened, context.closed]).toEqual([[], []]);
  });

  it("opens the tab beside the ones from last time when they can't be put away, and logs a tab that doesn't open", async () => {
    context.settings.set("browser.startTabs", "NewTab");
    context.openDocuments = ["own"];
    context.answerRequest = (method, parameters) => method === BrowserMethods.putAwayPages ? Promise.reject(new Error("gone")) : declared(method, parameters);
    await pages.start.startAsync();
    const opened: number = context.opened.length;
    vi.spyOn(pages, "open").mockImplementationOnce(() => {
      throw new Error("refused");
    });
    await pages.start.startAsync();

    const kept: string = "The tabs from last time weren't put among the closed tabs, so they stay: Error.";
    expect([opened, context.closed, context.logs]).toEqual([1, [], [kept, kept, "The new page didn't open: Error."]]);
  });

  it("does nothing once the part closed, or while the window's tabs aren't known", async () => {
    context.settings.set("browser.startTabs", "NewTab");
    context.openDocuments = null;
    await pages.start.startAsync();
    const asked: number = requestsOf(BrowserMethods.putAwayPages).length;
    context.openDocuments = ["own"];
    const starting: Promise<void> = pages.start.startAsync();
    pages.close();
    await starting;

    expect([asked, context.opened, context.closed]).toEqual([0, [], []]);
  });

  it("claims no page from last time before it is known which ones stay, and none that was put away", async () => {
    context.settings.set("browser.startTabs", "NewTab");
    context.openDocuments = ["own", "chat"];
    const answer = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.putAwayPages ? answer.promise : declared(method, parameters);
    const starting: Promise<void> = pages.start.startAsync();
    const shown: Promise<readonly (PaneTab | null)[]> = Promise.all([pages.showAsync("own"), pages.showAsync("chat")]);
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.putAwayPages)).toHaveLength(1));
    const early: number = requestsOf(BrowserMethods.claimPage).length;
    answer.resolve({ instances: ["own"], isStart: true });
    await Promise.all([starting, shown]);

    expect([early, requestsOf(BrowserMethods.claimPage), (await shown)[0]]).toEqual([0, [{ instance: "chat" }], null]);
  });
});
