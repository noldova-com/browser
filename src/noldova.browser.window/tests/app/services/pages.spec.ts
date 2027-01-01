/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, computed } from "@angular/core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { BrowserEvents, BrowserMethods, ClosedPage, ClosedPageListing, KeptTabGroup, PageRecord, PageRequest, TypedAddressRequest, TypedRedirectRequest } from "@noldova/browser.protocol";
import { WebViewEventKind, type WebViewNavigation, WebViewPermission, WebViewPermissionSetting } from "@noldova/desktop.protocol";
import { DocumentMarkerTone, DocumentTone, type IBrowserFile, type StatusBarItemState } from "@noldova/desktop.window";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AddressRefusal } from "../../../src/app/enums/address-refusal.ts";
import { EntryAnswer } from "../../../src/app/enums/entry-answer.ts";
import { ClearingChoice } from "../../../src/app/enums/clearing-choice.ts";
import { HistoryRange } from "../../../src/app/enums/history-range.ts";
import { PaneState } from "../../../src/app/enums/pane-state.ts";
import { RefusalCause } from "../../../src/app/enums/refusal-cause.ts";
import { RefusedRequest } from "../../../src/app/enums/refused-request.ts";
import { LinkRefusedException } from "../../../src/app/exceptions/link-refused.exception.ts";
import { PageClaimAnswerMalformedException } from "../../../src/app/exceptions/page-claim-answer-malformed.exception.ts";
import { PageInAnotherWindowException } from "../../../src/app/exceptions/page-in-another-window.exception.ts";
import { PageOnOtherWorkspaceException } from "../../../src/app/exceptions/page-on-other-workspace.exception.ts";
import { PageRecordAnswerMalformedException } from "../../../src/app/exceptions/page-record-answer-malformed.exception.ts";
import { PagesInactiveException } from "../../../src/app/exceptions/pages-inactive.exception.ts";
import { TypedAddressAnswerMalformedException } from "../../../src/app/exceptions/typed-address-answer-malformed.exception.ts";
import { PaneStatus } from "../../../src/app/models/pane-status.ts";
import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { PopupOffer } from "../../../src/app/models/popup-offer.ts";
import { RefusedPage } from "../../../src/app/models/refused-page.ts";
import { SiteDetail } from "../../../src/app/models/site-detail.ts";
import { ViewCrashEvent } from "../../../src/app/models/view-crash-event.ts";
import { ViewFaviconEvent } from "../../../src/app/models/view-favicon-event.ts";
import { ViewLoadFailureEvent } from "../../../src/app/models/view-load-failure-event.ts";
import { ViewNewWindowEvent } from "../../../src/app/models/view-new-window-event.ts";
import { ViewRefusalEvent } from "../../../src/app/models/view-refusal-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { PageAnswers } from "../../../src/app/services/page-answers.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import { FakeWebView, type FakeWebViews, WebViewValues } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { OpenedDocument, TitleUpdate, WindowContext, WindowRequest } from "../../fixtures/window-context.fixture.ts";

describe("Pages", () => {
  const UUID: RegExp = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
  const REOPENED: ClosedPage = new ClosedPage("3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d", "https://docs.example.com/pricing", "Pricing", "data:image/png;base64,iVBORw0KGgo=");
  let context: WindowContext;
  let pages: Pages;
  let declared: WindowContext["answerRequest"];
  const RESTORED: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

  function surface(): FakeWebViews {
    return context.views;
  }

  function viewOf(tab: PaneTab): FakeWebView {
    const view: FakeWebView | undefined = surface().views.find(t => t === tab.view);
    if (Object.isUndefined(view))
      throw new MissingPartError("fake view on the tab");
    return view;
  }

  function lastOpened(): string {
    const opened = context.opened.at(-1);
    if (Object.isUndefined(opened))
      throw new MissingPartError("page document opened");
    return opened.instance;
  }

  async function openAsync(url: string | null = null, profileKey: string = "workspace-1"): Promise<PaneTab> {
    pages.open(profileKey, url);
    const tab: PaneTab = shownOf(await pages.showAsync(lastOpened()));
    place(tab);
    return tab;
  }

  function shownOf(tab: PaneTab | null): PaneTab {
    if (Object.isNull(tab))
      throw new MissingPartError("shown page");
    return tab;
  }

  function place(tab: PaneTab): void {
    if (Object.isNull(tab.view))
      return;
    const view: FakeWebView = viewOf(tab);
    view.mount(document.createElement("div"));
    view.calls.splice(view.calls.indexOf("mount"), 1);
  }

  function present<T>(value: T | undefined, part: string): T {
    if (Object.isUndefined(value))
      throw new MissingPartError(part);
    return value;
  }

  function typedUrlOf(parameters: JsonValue): string {
    return TypedAddressRequest.fromJson(parameters).url;
  }

  function redirectUrlOf(parameters: JsonValue): string {
    return TypedRedirectRequest.fromJson(parameters).url;
  }

  function requestsOf(method: string): JsonValue[] {
    return context.requests.filter(t => t.method === method).map(t => t.parameters);
  }

  function answerReopening(page: ClosedPage): void {
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenClosedPage ? Promise.resolve(page.toJson()) : answer(method, parameters);
  }

  function answerWith(asked: string, reply: JsonValue): void {
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === asked ? Promise.resolve(reply) : answer(method, parameters);
  }

  function underlines(): string[] {
    return context.titles.filter(t => !Object.isUndefined(t.update.underline)).map(t => t.instance);
  }

  function agentPagesState(): StatusBarItemState {
    return present(context.statusBarItems[0], "agent pages item in the status bar").state();
  }

  function agentPagesText(): string {
    return agentPagesState().text;
  }

  function loading(view: FakeWebView, address: string, isLoading: boolean, title: string = ""): void {
    view.emit(new ViewStateEvent(address, title, isLoading, false, false));
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    context = new WindowContext();
    declared = context.answerRequest;
    pages = new Pages(context);
  });

  async function shownStartAsync(): Promise<PaneTab> {
    context.answer("isBrowserApp", true);
    await pages.start.startAsync();
    const tab = shownOf(await pages.showAsync(lastOpened()));
    place(tab);
    return tab;
  }

  it("does not ask for a file when the tab has no closed file notice", async () => {
    const tab = await shownStartAsync();
    const chooseBrowserFileAsync = vi.fn(async () => null);
    Object.assign(viewOf(tab), { chooseBrowserFileAsync });

    await pages.chooseFileAsync(tab);

    expect(chooseBrowserFileAsync).not.toHaveBeenCalled();
  });

  it.each(["opened", "cancelled", "failed", "history", "moved"])("replaces only the unchanged file notice after a successful choice (%s)", async outcome => {
    const tab = await shownStartAsync();
    const view = viewOf(tab);
    const original = "file:///Original.html";
    view.emit(new ViewStateEvent(original, "", true, outcome === "history", false));
    view.emit(new ViewLoadFailureEvent(original, -6, "ERR_FILE_ACCESS_DENIED"));
    const address = "file:///Picked.html";
    const instance = crypto.randomUUID();
    const choice = Promise.withResolvers<IBrowserFile | null>();
    Object.assign(view, { chooseBrowserFileAsync: () => choice.promise });
    const pending = pages.chooseFileAsync(tab);
    await pages.openBrowserLinkAsync("file:///Unrelated.html", false, crypto.randomUUID());
    expect(context.closed).toEqual([]);
    if (outcome === "moved")
      loading(view, "https://example.com/next", true);
    choice.resolve(outcome === "cancelled" ? null : { address, instance });
    await pending;
    if (outcome === "cancelled") {
      expect(lastOpened()).not.toBe(instance);
      expect(tab.controller.status.url).toBe(original);
      return;
    }
    expect(lastOpened()).toBe(instance);
    surface().script(address, { kind: "awaited" });
    const picked = shownOf(await pages.showAsync(instance));
    place(picked);
    const fresh = viewOf(picked);
    await vi.waitFor(() => expect(picked.controller.status.state).toBe(PaneState.Loading));
    expect(context.closed).toEqual([]);
    if (outcome === "failed")
      fresh.emit(new ViewLoadFailureEvent(address, -6, "ERR_FILE_NOT_FOUND"));
    else
      loading(fresh, address, false);
    expect(context.closed).toEqual(outcome === "opened" ? [tab.id] : []);
  });

  it("closes a shown startup tab that is still empty when the launch link arrives", async () => {
    const tab = await shownStartAsync();
    await pages.openBrowserLinkAsync("https://example.com/launch", true);
    expect(context.closed).toEqual([tab.id]);
  });

  it("keeps a shown startup tab that is loading when the launch link arrives", async () => {
    const tab = await shownStartAsync();
    surface().script("https://docs.example.com/slow", { kind: "awaited" });
    await tab.controller.navigateAsync("https://docs.example.com/slow");
    expect(tab.controller.status.state).toBe(PaneState.Loading);
    await pages.openBrowserLinkAsync("https://example.com/launch", true);
    expect(context.closed).toEqual([]);
  });

  it.each(["shared", "opened from a shared tab", "in use"])("keeps an empty startup tab that is %s", async use => {
    const tab = await shownStartAsync();
    if (use === "in use")
      context.emit(BrowserEvents.pageActivity, {
        instance: tab.id, activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false
      });
    else {
      const instance = use === "shared" ? tab.id : "source";
      if (instance !== tab.id)
        context.emit(BrowserEvents.listedPages, { held: [instance], opened: [tab.id], asking: [] });
      context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "session-1", agentName: "Scout", sites: [] }] });
    }
    await pages.openBrowserLinkAsync("https://example.com/launch", true);
    expect(context.closed).toEqual([]);
  });

  it("keeps the startup tab while a favorite waits for the runtime to answer", async () => {
    const tab = await shownStartAsync();
    const answer = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? answer.promise : declared(method, parameters);
    const favorite = pages.goToAsync(tab, "https://docs.example.com/plans");
    expect(requestsOf(BrowserMethods.allowTypedAddress)).toHaveLength(1);
    await pages.openBrowserLinkAsync("https://example.com/launch", true);
    answer.resolve({ kind: "Allowed", origin: "https://docs.example.com" });
    await favorite;
    expect(context.closed).toEqual([]);
    expect(viewOf(tab).calls).toContain("navigate https://docs.example.com/plans");
  });

  it("opens the Bookmarks page as one document of its own", () => {
    pages.showBookmarks();

    expect([context.opened.at(-1)?.name, context.opened.at(-1)?.title]).toEqual(["browser.bookmarks", "Bookmarks"]);
  });

  it("tells the runtime part the title of a tab the person closes, and none for one it closes itself", async () => {
    const closed: PaneTab = await openAsync("https://docs.example.com/", "links");
    loading(viewOf(closed), "https://docs.example.com/", false, "Docs");
    context.closeByPerson(closed.id);
    const own: PaneTab = await openAsync("https://shop.example/", "links");
    context.openDocuments = [own.id];
    await pages.closeAsync("links", own.id);

    expect(requestsOf(BrowserMethods.forgetPage)).toEqual([{ instance: closed.id, title: "Docs" }, { instance: own.id }]);
  });

  it("keeps the address of a tab opened behind at once, before anything shows it, so it is there after a restart and among the closed tabs", () => {
    const instance: string = pages.open("links", "https://docs.example.com/", null, null, true);
    const beforeClose: readonly JsonValue[] = requestsOf(BrowserMethods.rememberPage);
    context.closeByPerson(instance);

    expect([beforeClose, surface().views, requestsOf(BrowserMethods.forgetPage)])
      .toEqual([[{ instance, profileKey: "links", url: "https://docs.example.com/" }], [], [{ instance, title: "" }]]);
  });

  it("keeps the title the person's own tab last showed with its record, and none of a chat's page", async () => {
    const own: PaneTab = await openAsync("https://docs.example.com/", "links");
    loading(viewOf(own), "https://docs.example.com/", true, "Docs");
    loading(viewOf(own), "https://docs.example.com/", false, "Docs");
    loading(viewOf(own), "https://docs.example.com/pricing", false, "Pricing");
    loading(viewOf(own), "https://docs.example.com/slow", true);
    loading(viewOf(own), "https://docs.example.com/slow", false, "Slow");
    loading(viewOf(own), "https://docs.example.com/untitled", false);
    const chats: PaneTab = await openAsync("https://news.example/");
    loading(viewOf(chats), "https://news.example/", false, "News");

    const record = { instance: own.id, profileKey: "links", url: "https://docs.example.com/" };
    const chatsRecord = { instance: chats.id, profileKey: "workspace-1", url: "https://news.example/" };
    expect(requestsOf(BrowserMethods.rememberPage)).toEqual([record, record, { ...record, title: "Docs" }, { ...record, url: "https://docs.example.com/pricing", title: "Pricing" },
      { ...record, url: "https://docs.example.com/slow" }, { ...record, url: "https://docs.example.com/slow", title: "Slow" },
      { ...record, url: "https://docs.example.com/untitled" }, chatsRecord, chatsRecord]);
  });

  it("keeps a restored tab's title, offline too, until its page shows another", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const record = { instance, profileKey: "links", url: "https://docs.example.com/", title: "Docs" };
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: true, record }) : declared(method, parameters);
    const tab: PaneTab = shownOf(await pages.showAsync(instance));
    place(tab);
    loading(viewOf(tab), record.url, true);
    viewOf(tab).emit(new ViewLoadFailureEvent(record.url, -106, "ERR_INTERNET_DISCONNECTED"));
    loading(viewOf(tab), record.url, false);
    const whileOffline: readonly JsonValue[] = requestsOf(BrowserMethods.rememberPage);
    loading(viewOf(tab), record.url, true);
    loading(viewOf(tab), record.url, false, "New docs");

    expect([whileOffline, requestsOf(BrowserMethods.rememberPage).at(-1)]).toEqual([[record], { ...record, title: "New docs" }]);
  });

  it("opens a closed tab again as the person's own, with its icon, in the place of the empty tab it was chosen in", async () => {
    answerReopening(REOPENED);
    const empty: PaneTab = await openAsync(null, "links");

    await pages.reopenAsync("closed-1", empty);
    const shown: PaneTab = shownOf(await pages.showAsync(REOPENED.instance));

    expect([requestsOf(BrowserMethods.reopenClosedPage), context.opened.at(-1)?.title, context.opened.at(-1)?.after, pages.isOwn(shown), context.closed, requestsOf(BrowserMethods.forgetPage)])
      .toEqual([[{ instance: "closed-1" }], REOPENED.url, empty.id, true, [empty.id], [{ instance: empty.id }]]);
    expect([context.titles.filter(t => t.instance === REOPENED.instance && !Object.isUndefined(t.update.image)).at(-1)?.update.image, requestsOf(BrowserMethods.allowTypedAddress)]).toEqual([REOPENED.image, []]);
  });

  it("has the page of a closed tab that opens again take the focus once, unless the person types in its address field by then", async () => {
    answerReopening(REOPENED);
    await pages.reopenAsync("closed-1");
    const first: readonly boolean[] = [pages.takeFocus(REOPENED.instance), pages.takeFocus(REOPENED.instance)];
    await pages.reopenAsync("closed-1");
    pages.keepFileTab(REOPENED.instance);

    expect([first, pages.takeFocus(REOPENED.instance)]).toEqual([[true, false], false]);
  });

  it("closes no tab for a closed one that is gone, nor one that has a page by now or closed meanwhile", async () => {
    const empty: PaneTab = await openAsync(null, "links");
    await pages.reopenAsync("closed-1", empty);
    const whileGone: number = context.opened.length;
    answerReopening(REOPENED);
    const used: PaneTab = await openAsync("https://docs.example.com/", "links");
    await vi.waitFor(() => expect(used.controller.status.state).not.toBe(PaneState.Empty));
    await pages.reopenAsync(null, used);
    const besideUsed: readonly unknown[] = [context.opened.at(-1)?.instance, context.opened.at(-1)?.after];
    const again: ClosedPage = new ClosedPage("7d444840-9dc0-41d1-b245-5ffdce74fad2", REOPENED.url, REOPENED.title, null);
    const answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const answering: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenClosedPage ? answer.promise : answering(method, parameters);
    const reopening: Promise<void> = pages.reopenAsync(null, empty);
    pages.release(empty);
    answer.resolve(again.toJson());
    await reopening;

    expect([whileGone, context.closed]).toEqual([1, []]);
    expect([besideUsed, [context.opened.at(-1)?.instance, context.opened.at(-1)?.after]]).toEqual([[REOPENED.instance, null], [again.instance, null]]);
  });

  it("opens a closed group again in its order, name and color, with its first tab shown and the others' titles, in the place of the empty tab it was chosen in, and says it has it", async () => {
    const second: ClosedPage = new ClosedPage("7d444840-9dc0-41d1-b245-5ffdce74fad2", "https://docs.example.com/", "", null);
    answerWith(BrowserMethods.reopenTabGroup, new KeptTabGroup("1", "Garden", "Green", [REOPENED, second], 5).toJson());
    const empty: PaneTab = await openAsync(null, "links");
    context.opened.splice(0);
    context.requests.splice(0);

    await pages.reopenGroupAsync("1", empty);

    expect(context.opened.map(t => [t.instance, t.after])).toEqual([[REOPENED.instance, empty.id], [second.instance, REOPENED.instance], [REOPENED.instance, null]]);
    expect([context.openedGroups, context.closed]).toEqual([[{ name: "Garden", color: "Green", instances: [REOPENED.instance, second.instance] }], [empty.id]]);
    expect([REOPENED.instance, second.instance].map(t => context.titles.filter(u => u.instance === t && !Object.isUndefined(u.update.title)).at(-1)?.update.title)).toEqual(["Pricing", "https://docs.example.com/"]);
    expect([requestsOf(BrowserMethods.reopenTabGroup), requestsOf(BrowserMethods.finishTabGroup)]).toEqual([[{ instance: "1" }], [{ instance: "1" }]]);
    expect(requestsOf(BrowserMethods.rememberPage).map(t => PageRecord.fromJson(t).instance)).toEqual([REOPENED.instance, second.instance]);
    expect([pages.takeFocus(REOPENED.instance), pages.takeFocus(second.instance)]).toEqual([true, false]);
  });

  it("opens a group beside the tabs when it was chosen in none that is still empty, and nothing for a group that is gone, but reads the groups again", async () => {
    const used: PaneTab = await openAsync("https://docs.example.com/", "links");
    await vi.waitFor(() => expect(used.controller.status.state).not.toBe(PaneState.Empty));
    const before: number = requestsOf(BrowserMethods.readTabGroups).length;
    await pages.reopenGroupAsync("1", used);
    const whileGone: readonly unknown[] = [context.openedGroups.length, requestsOf(BrowserMethods.readTabGroups).length - before, requestsOf(BrowserMethods.finishTabGroup)];
    answerWith(BrowserMethods.reopenTabGroup, new KeptTabGroup("1", "Garden", "Green", [REOPENED], 5).toJson());
    context.opened.splice(0);

    await pages.reopenGroupAsync("1", used);

    expect([whileGone, context.opened.map(t => t.after), context.closed, context.openedGroups.length]).toEqual([[0, 1, []], [null, null], [], 1]);
  });

  it("closes the empty tab a group takes the place of at once, before the runtime part hears that this window has the group", async () => {
    const finishing: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    answerWith(BrowserMethods.reopenTabGroup, new KeptTabGroup("1", "Garden", "Green", [REOPENED], 5).toJson());
    const answering: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.finishTabGroup ? finishing.promise : answering(method, parameters);
    const empty: PaneTab = await openAsync(null, "links");
    const opening: Promise<void> = pages.reopenGroupAsync("1", empty);
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.finishTabGroup)).toHaveLength(1));
    const whileFinishing: readonly string[] = [...context.closed];
    finishing.resolve(null);
    await opening;

    expect([whileFinishing, context.closed]).toEqual([[empty.id], [empty.id]]);
  });

  it.each([
    ["typed in", (tab: PaneTab) => {
      tab.hasDraft = () => true;
    }],
    ["entered an address in, which still waits for its answer", (tab: PaneTab) => {
      const answering: WindowContext["answerRequest"] = context.answerRequest;
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? new Promise(() => undefined) : answering(method, parameters);
      void pages.goToAsync(tab, "https://example.com/docs");
    }],
    ["entered an address in, which the pane went to though no load shows yet", async (tab: PaneTab) => {
      answerWith(BrowserMethods.allowTypedAddress, { kind: "Allowed", origin: "https://example.com" });
      surface().script("https://example.com/docs", { kind: "unheard" });
      await pages.enterAsync(tab, "https://example.com/docs");
    }],
    ["chose a favorite in, which the pane went to though no load shows yet", async (tab: PaneTab) => {
      answerWith(BrowserMethods.allowTypedAddress, { kind: "Allowed", origin: "https://example.com" });
      surface().script("https://example.com/docs", { kind: "unheard" });
      await pages.goToAsync(tab, "https://example.com/docs");
    }],
    ["searched in, whose results the pane went to though no load shows yet", async (tab: PaneTab) => {
      answerWith(BrowserMethods.openSearch, { url: "https://search.example/?q=beds", opensTab: false });
      surface().script("https://search.example/?q=beds", { kind: "unheard" });
      await pages.searchAsync(tab, "beds");
    }],
    ["had an agent act in", (tab: PaneTab) => {
      context.emit(BrowserEvents.pageActivity, { instance: tab.id, activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });
    }],
    ["had closed", (tab: PaneTab) => {
      pages.release(tab);
    }]
  ] as const)("keeps a tab the person %s while a group, a closed tab or one tab of a group was on its way to its place, and opens that right beside it while it is there", async (name, use) => {
    const group: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const page: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const kept: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const empty: PaneTab = await openAsync(null, "links");
    pages.open("links", "https://right.example/");
    const answering: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenTabGroup ? group.promise : method === BrowserMethods.reopenClosedPage ? page.promise : method === BrowserMethods.openTabGroupPage ? kept.promise : answering(method, parameters);
    const opening: readonly Promise<void>[] = [pages.reopenGroupAsync("1", empty), pages.reopenAsync(null, empty), pages.openKeptPageAsync("kept", empty)];
    await use(empty);
    const state: PaneState = empty.controller.status.state;
    const isLoading: boolean = state === PaneState.Loading || state === PaneState.Loaded;
    context.opened.splice(0);
    group.resolve(new KeptTabGroup("1", "Garden", "Green", [REOPENED], 5).toJson());
    page.resolve(new ClosedPage("7d444840-9dc0-41d1-b245-5ffdce74fad2", "https://docs.example.com/", "Docs", null).toJson());
    kept.resolve(new ClosedPage("1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b", "https://status.example.com/", "Status", null).toJson());
    await Promise.all(opening);

    const places: readonly unknown[] = [REOPENED.instance, "7d444840-9dc0-41d1-b245-5ffdce74fad2", "1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b"].map(t => context.opened.find(u => u.instance === t)?.after);
    expect([isLoading, context.closed, places]).toEqual([false, [], Array.from({ length: 3 }, () => name === "had closed" ? null : empty.id)]);
  });

  it("keeps a tab whose first load still waits for the runtime part, and opens a closed tab beside it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const answering: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? new Promise(() => undefined) : answering(method, parameters);
    answerReopening(REOPENED);
    const waiting: PaneTab = await openAsync("https://docs.example.com/", "links");
    await vi.advanceTimersByTimeAsync(0);
    const state: PaneState = waiting.controller.status.state;
    await pages.reopenAsync(null, waiting);

    expect([state, context.closed, context.opened.at(-1)?.after]).toEqual([PaneState.Empty, [], waiting.id]);
  });

  it("opens only the tabs it doesn't have when a group is opened once more, and leaves those it has as they went on", async () => {
    const live: ClosedPage = new ClosedPage("7d444840-9dc0-41d1-b245-5ffdce74fad2", "https://docs.example.com/", "Docs", null);
    const last: ClosedPage = new ClosedPage("9c858901-8a57-4791-81fe-4c455b099bc9", "https://status.example.com/", "Status", null);
    answerWith(BrowserMethods.reopenTabGroup, new KeptTabGroup("1", "Garden", "Green", [live, REOPENED, last], 5).toJson());
    await pages.reopenGroupAsync("1");
    const tab: PaneTab = shownOf(await pages.showAsync(live.instance));
    pages.release(shownOf(await pages.showAsync(last.instance)));
    place(tab);
    await vi.waitFor(() => expect(tab.controller.status.state).toBe(PaneState.Loaded));
    context.openDocuments = [live.instance, last.instance];
    context.raiseDocumentClosed("browser.page", REOPENED.instance);
    const fresh: ClosedPage = new ClosedPage("1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b", REOPENED.url, REOPENED.title, null);
    answerWith(BrowserMethods.reopenTabGroup, new KeptTabGroup("1", "Garden", "Green", [live, fresh, last], 5).toJson());
    context.opened.splice(0);
    context.requests.splice(0);
    context.titles.splice(0);

    await pages.reopenGroupAsync("1");

    expect(context.opened.map(t => [t.instance, t.after])).toEqual([[fresh.instance, live.instance], [live.instance, null]]);
    expect(requestsOf(BrowserMethods.rememberPage).map(t => PageRecord.fromJson(t).instance)).toEqual([fresh.instance]);
    expect([context.titles.filter(t => !Object.isUndefined(t.update.title)).map(t => t.instance), context.openedGroups.at(-1)?.instances]).toEqual([[fresh.instance], [live.instance, fresh.instance, last.instance]]);
  });

  it("asks once more for a group when one of its tabs closed while the answer was on its way", async () => {
    context.openDocuments = null;
    const answers: PromiseWithResolvers<JsonValue>[] = [];
    const group = (page: ClosedPage): JsonValue => new KeptTabGroup("1", "Garden", "Green", [page], 5).toJson();
    answerWith(BrowserMethods.reopenTabGroup, group(REOPENED));
    await pages.reopenGroupAsync("1");
    const answering: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.reopenTabGroup)
        return answering(method, parameters);
      const answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      answers.push(answer);
      return answer.promise;
    };
    context.opened.splice(0);
    const opening: Promise<void> = pages.reopenGroupAsync("1");
    context.raiseDocumentClosed("browser.page", REOPENED.instance);
    answers[0]?.resolve(group(REOPENED));
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    const early: number = context.opened.length;
    const fresh: ClosedPage = new ClosedPage("7d444840-9dc0-41d1-b245-5ffdce74fad2", REOPENED.url, REOPENED.title, null);
    answers[1]?.resolve(group(fresh));
    await opening;

    expect([early, new Set(context.opened.map(t => t.instance))]).toEqual([0, new Set([fresh.instance])]);
  });

  it("keeps a group it could not open whole, and doesn't say that it has it", async () => {
    const refusal: Error = new Error("Not now.");
    answerWith(BrowserMethods.reopenTabGroup, new KeptTabGroup("1", "Garden", "Green", [REOPENED], 5).toJson());
    vi.spyOn(context, "openTabGroup").mockImplementation(() => {
      throw refusal;
    });

    await expect(pages.reopenGroupAsync("1")).rejects.toBe(refusal);

    expect(requestsOf(BrowserMethods.finishTabGroup)).toEqual([]);
  });

  it("opens one tab of a closed group on its own, in the place of the empty tab, and reads both lists again when it is gone", async () => {
    const empty: PaneTab = await openAsync(null, "links");
    const reads = (): readonly number[] => [requestsOf(BrowserMethods.readClosedPages).length, requestsOf(BrowserMethods.readTabGroups).length];
    const before: readonly number[] = reads();
    await pages.openKeptPageAsync(REOPENED.instance, empty);
    const whileGone: readonly number[] = reads();
    answerWith(BrowserMethods.openTabGroupPage, REOPENED.toJson());

    await pages.openKeptPageAsync(REOPENED.instance, empty);

    expect([whileGone, requestsOf(BrowserMethods.openTabGroupPage)]).toEqual([before.map(t => t + 1), [{ instance: REOPENED.instance }, { instance: REOPENED.instance }]]);
    expect([context.opened.at(-1)?.instance, context.opened.at(-1)?.after, context.closed, context.openedGroups]).toEqual([REOPENED.instance, empty.id, [empty.id], []]);
  });

  it("reads the closed tabs again when the one asked for is gone, so the window shows it no more", async () => {
    let kept: readonly ClosedPage[] = [REOPENED];
    context.answerRequest = (method, parameters) => method === BrowserMethods.readClosedPages ? Promise.resolve(new ClosedPageListing(kept).toJson()) : declared(method, parameters);
    await pages.closedPages.readAsync();
    const before: readonly ClosedPage[] = pages.closedPages.pages();
    kept = [];

    await pages.reopenAsync(REOPENED.instance);

    expect([before, pages.closedPages.pages(), context.opened]).toEqual([[REOPENED], [], []]);
  });

  it("gives a closed tab back to the runtime part, title and all, when Noldova Desktop doesn't open it, and keeps the empty one", async () => {
    const refusal: Error = new Error("The title is blank.");
    answerReopening(REOPENED);
    const empty: PaneTab = await openAsync(null, "links");
    const before: number = context.requests.length;
    vi.spyOn(context, "openDocument").mockImplementation(() => {
      throw refusal;
    });

    await expect(pages.reopenAsync(null, empty)).rejects.toBe(refusal);

    const { instance, url, title, image }: ClosedPage = REOPENED;
    expect([context.requests.slice(before).map(t => [t.method, t.parameters]), context.closed]).toEqual([[[BrowserMethods.reopenClosedPage, { instance: null }],
      [BrowserMethods.rememberPage, { instance, profileKey: "links", url, image }], [BrowserMethods.forgetPage, { instance, title }]], []]);
  });

  it("brings the tab the last window closed with back at the start of an app that is a browser, and opens a new one when there is none", async () => {
    context.answer("isBrowserApp", true);
    context.openDocuments = [];
    await pages.startTabs.startAsync();
    const before: readonly string[] = context.opened.map(t => t.title);
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenLastPage ? Promise.resolve(REOPENED.toJson()) : declared(method, parameters);
    await pages.startTabs.startAsync();

    expect([before, context.opened.map(t => t.instance).slice(1)]).toEqual([["New tab"], [REOPENED.instance]]);
  });

  it("opens no new tab beside a link that arrives while the last window's tab is asked for, and one when the link is refused", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    context.answer("isBrowserApp", true);
    const opened: string[][][] = [];
    for (const isRefused of [false, true]) {
      context.openDocuments = [];
      const asked: number = requestsOf(BrowserMethods.reopenLastPage).length;
      const last: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      const link: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      context.answerRequest = (method, parameters) => method === BrowserMethods.reopenLastPage ? last.promise
        : method === BrowserMethods.allowTypedAddress ? link.promise : declared(method, parameters);
      void link.promise.then(() => void (context.openDocuments = ["link"]), () => undefined);
      const before: number = context.opened.length;
      const starting: Promise<void> = pages.startTabs.startAsync();
      await vi.waitFor(() => expect(requestsOf(BrowserMethods.reopenLastPage)).toHaveLength(asked + 1));
      const settled: Promise<unknown> = Promise.allSettled([pages.openLinkAsync("https://link.example/")]);
      last.resolve(null);
      // A whole turn, in which a start that doesn't wait for the link would open its own tab.
      await vi.advanceTimersByTimeAsync(0);
      const whileAsked: string[] = context.opened.slice(before).map(t => t.title);
      if (isRefused)
        link.reject(new Error("refused"));
      else
        link.resolve({ kind: "Allowed", origin: "https://link.example" });
      await Promise.all([starting, settled]);
      opened.push([whileAsked, context.opened.slice(before).map(t => t.title)]);
    }

    expect(opened).toEqual([[[], ["https://link.example/"]], [[], ["New tab"]]]);
  });

  it("names the tab that closed last in the window to keep for the next start, and none before one closed or after the history or the bookmarks did", async () => {
    await pages.keepLastAsync();
    context.closeByPerson("page-1", "browser.page");
    context.closeByPerson("page-2", "browser.page");
    await pages.keepLastAsync();
    context.closeByPerson("history", "browser.history");
    await pages.keepLastAsync();
    context.closeByPerson("page-3", "browser.page");
    context.closeByPerson("bookmarks", "browser.bookmarks");
    await pages.keepLastAsync();

    expect(requestsOf(BrowserMethods.keepLastPage)).toEqual([{ instance: null }, { instance: "page-2" }, { instance: null }, { instance: null }]);
  });

  it("gives a closed tab back when the part closed before the answer", async () => {
    const answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenClosedPage ? answer.promise : declared(method, parameters);
    const reopening: Promise<void> = pages.reopenAsync(null);
    pages.close();
    answer.resolve(new ClosedPage(REOPENED.instance, REOPENED.url, REOPENED.title, null).toJson());

    await expect(reopening).rejects.toThrow(PagesInactiveException);
    expect([context.opened, requestsOf(BrowserMethods.rememberPage), requestsOf(BrowserMethods.forgetPage)])
      .toEqual([[], [{ instance: REOPENED.instance, profileKey: "links", url: REOPENED.url }], [{ instance: REOPENED.instance, title: REOPENED.title }]]);
  });

  it("keeps the page a tab shows, with its icon once it has one", async () => {
    const image: string = "data:image/png;base64,iVBORw0KGgo=";
    const tab: PaneTab = await openAsync("https://one.example/");
    const { url, title } = tab.controller.status;
    await pages.bookmarkAsync(tab.id);
    viewOf(tab).emit(new ViewFaviconEvent(image));
    await pages.bookmarkAsync(tab.id);

    expect(await pages.bookmarkAsync("closed")).toBeNull();
    expect(context.requests.filter(t => t.method === BrowserMethods.addBookmark).map(t => t.parameters)).toEqual([{ url, name: title, image: null }, { url, name: title, image }]);
  });

  it("is the pages of its context until the part deactivates, and no other context has any", () => {
    expect(Pages.of(context)).toBe(pages);
    expect(() => Pages.of(new WindowContext())).toThrow(PagesInactiveException);

    pages.close();

    expect(() => Pages.of(context)).toThrow(PagesInactiveException);
  });

  it("marks each tab here as shared with its agent as the shares change, once per change, and reads the shares as it starts", async () => {
    const tab: PaneTab = await openAsync("https://mail.test/", "links");
    const share: JsonObject = { instance: tab.id, session: "session-1", agentName: "Scout", sites: [] };

    context.emit(BrowserEvents.pageShares, { shares: [share] });
    context.emit(BrowserEvents.pageShares, { shares: [{ ...share, sites: ["https://mail.test"] }] });
    context.emit(BrowserEvents.pageShares, { shares: [{ ...share, agentName: " " }] });
    context.emit(BrowserEvents.pageShares, { shares: [] });

    expect(context.titles.filter(t => !Object.isUndefined(t.update.marker)).map(t => [t.instance, t.update.marker])).toEqual([
      [tab.id, { glyph: "group", label: "Shared with Scout" }],
      [tab.id, { glyph: "group", label: "Shared with a teammate" }],
      [tab.id, null]
    ]);
    expect([requestsOf(BrowserMethods.readShares), pages.shares().size]).toEqual([[null], 0]);
  });

  it("keeps the shares it reads, logs a change it can't read and one it fails to ask for, and shows no change once closed", async () => {
    const tab: PaneTab = await openAsync("https://mail.test/", "links");
    context.answerRequest = (method, parameters) => method === BrowserMethods.readShares
      ? Promise.resolve({ shares: [{ instance: tab.id, session: "session-1", agentName: "Scout", sites: [] }] })
      : declared(method, parameters);

    expect(await pages.readSharesAsync()).toBe(true);
    context.emit(BrowserEvents.pageShares, { shares: "none" });
    context.answerRequest = (method, parameters) => method === BrowserMethods.readShares
      ? Promise.reject(new TypeError("Disconnected."))
      : declared(method, parameters);
    const read: boolean = await pages.readSharesAsync();
    const shared: string[] = [...pages.shares().keys()];
    pages.close();
    context.emit(BrowserEvents.pageShares, { shares: [] });

    expect([read, shared, pages.shares().size]).toEqual([false, [tab.id], 0]);
    expect(context.logs).toEqual([
      "A change to the shared tabs wasn't read, so their rows may be out of date: PageSharesMalformedException.",
      "The shared tabs weren't read, so their rows may be missing until the next change: TypeError."
    ]);
  });

  it("rethrows a failure that isn't a malformed share while it shows a change", async () => {
    await openAsync("https://mail.test/", "links");
    const bug: Error = new Error("The answers broke.");
    vi.spyOn(PageAnswers, "readShares").mockImplementation(() => {
      throw bug;
    });

    expect(() => context.emit(BrowserEvents.pageShares, { shares: [] })).toThrow(bug);
  });

  it("shares a shown page of the person's workspace only, asks the runtime part to share it or stop, and logs a request that fails", async () => {
    const own: PaneTab = await openAsync("https://mail.test/", "links");
    const app: PaneTab = await openAsync("https://docs.test/");

    expect(await pages.stopSharingAsync(own.id, null)).toBe(false);
    expect(context.logs.pop()).toContain("ShareChangedException");
    context.answerRequest = (method, parameters) => method === BrowserMethods.readTargetShares
      ? Promise.resolve(WindowContext.directTab(own.id)) : declared(method, parameters);
    await pages.targets.refreshAsync();
    context.emit(BrowserEvents.pageShares, { shares: [{ instance: own.id, session: "session-1", agentName: "Scout", sites: [] }] });
    pages.share(own.id, "session-1", "Scout");
    expect(await pages.stopSharingAsync(own.id, pages.shares().get(own.id) ?? null)).toBe(true);
    context.answerRequest = (method, parameters) => method === BrowserMethods.sharePage || method === BrowserMethods.stopTargetShare
      ? Promise.reject(new TypeError("Disconnected."))
      : declared(method, parameters);
    pages.share(own.id, "session-1", "Scout");
    expect(await pages.stopSharingAsync(own.id, pages.shares().get(own.id) ?? null)).toBe(false);
    await vi.waitFor(() => expect(context.logs).toHaveLength(2));

    expect([pages.canShare(own.id), pages.canShare(app.id), pages.canShare("7c9e6679-7425-40de-944b-e07fc1f90ae7")]).toEqual([true, false, false]);
    expect([requestsOf(BrowserMethods.sharePage)[0], requestsOf(BrowserMethods.stopTargetShare)[0]])
      .toMatchObject([{ instance: own.id, session: "session-1", agentName: "Scout" }, { instance: own.id, session: "session-1" }]);
    expect(context.logs).toEqual(["The tab wasn't shared: TypeError.", "The tab's sharing may not have stopped: TypeError."]);
  });

  it("asks the runtime part for the app's name once, as it starts, for the notices", async () => {
    await vi.waitFor(() => expect(pages.browserName()).toBe(`${WindowContext.appName}'s browser`));

    expect([requestsOf(BrowserMethods.readAppName), context.logs]).toEqual([[null], []]);
  });

  it("names no app, and logs the failure's kind, when the runtime part can't give the app's name or gives one that isn't a name", async () => {
    const failing: WindowContext = new WindowContext();
    const failingDeclared: WindowContext["answerRequest"] = failing.answerRequest;
    failing.answerRequest = (method, parameters) => method === BrowserMethods.readAppName
      ? Promise.reject(new TypeError("No product file."))
      : failingDeclared(method, parameters);
    const blank: WindowContext = new WindowContext();
    const blankDeclared: WindowContext["answerRequest"] = blank.answerRequest;
    blank.answerRequest = (method, parameters) => method === BrowserMethods.readAppName ? Promise.resolve(" ") : blankDeclared(method, parameters);
    const numbered: WindowContext = new WindowContext();
    const numberedDeclared: WindowContext["answerRequest"] = numbered.answerRequest;
    numbered.answerRequest = (method, parameters) => method === BrowserMethods.readAppName ? Promise.resolve(7) : numberedDeclared(method, parameters);

    const named: readonly Pages[] = [new Pages(failing), new Pages(blank), new Pages(numbered)];

    const malformed: string[] = ["The app's name wasn't read, so notices name no app: AppNameAnswerMalformedException."];
    await vi.waitFor(() => expect([failing.logs, blank.logs, numbered.logs]).toEqual([["The app's name wasn't read, so notices name no app: TypeError."], malformed, malformed]));
    expect(named.map(t => t.browserName())).toEqual([null, null, null]);
  });

  it("follows what agents do on each page by its instance until each activity ends, never underlines its tab, and leaves an end of another activity alone", () => {
    const acting: JsonObject = { instance: "page-1", activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, acting);
    context.emit(BrowserEvents.pageActivity, { ...acting, instance: "page-2", activity: "call-2" });
    context.emit(BrowserEvents.pageActivity, { ...acting, state: "Asking" });
    context.emit(BrowserEvents.pageActivity, { ...acting, activity: "call-0", state: "Ended" });

    expect([...pages.activities().entries()].map(t => [t[0], t[1].activity, t[1].state])).toEqual([["page-1", "call-1", "Asking"], ["page-2", "call-2", "Acting"]]);

    context.emit(BrowserEvents.pageActivity, { ...acting, state: "Ended" });
    context.emit(BrowserEvents.pageActivity, { ...acting, instance: "page-3", activity: "call-3", state: "Ended" });

    expect([...pages.activities().keys()]).toEqual(["page-2"]);
    expect(underlines()).toEqual([]);
  });

  it("keeps an agent's control of a page between its calls, until the control ends", () => {
    const control: JsonObject = { instance: "page-1", activity: "control-1", agentName: "Scout", action: "Reading", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, control);
    context.emit(BrowserEvents.pageActivity, { ...control, state: "Idle" });
    const resting: unknown[] = [...pages.activities().values()].map(t => [t.activity, t.state]);
    context.emit(BrowserEvents.pageActivity, { ...control, state: "Ended" });

    expect([resting, pages.activities().size]).toEqual([[["control-1", "Idle"]], 0]);
  });

  it("opens a page's document with no underline when a teammate's call on it already runs, and adds none to one already open", async () => {
    const picked: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const opening = vi.spyOn(context, "openDocument");
    context.emit(BrowserEvents.pageActivity, { instance: picked, activity: "call-1", agentName: " ", action: "Clicking", state: "Acting", box: null, point: null, refusal: null,
      isHandedOver: false });

    pages.open("workspace-1", null, picked);
    await pages.showAsync(picked);
    pages.open("workspace-1", null, picked);

    expect([opening.mock.calls, underlines()]).toEqual([[["browser.page", picked, "New tab", { imageGlyph: "public" }], ["browser.page", picked, "New tab", { imageGlyph: "public" }]], []]);
  });

  it("logs an activity event that isn't one, without its payload, and changes no page", () => {
    const acting: JsonObject = { instance: "page-1", activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, acting);

    context.emit(BrowserEvents.pageActivity, { ...acting, state: "dragging" });

    expect([[...pages.activities().values()].map(t => t.state), context.logs])
      .toEqual([["Acting"], ["A teammate's call on a page wasn't shown: PageActivityEventMalformedException."]]);
  });

  it("passes on an error reading an activity event that isn't the event's own malformation, and logs nothing", () => {
    const failure: TypeError = new TypeError("Cannot read properties of undefined");
    vi.spyOn(PageAnswers, "readActivity").mockImplementation(() => {
      throw failure;
    });

    const emitting = (): void => context.emit(BrowserEvents.pageActivity, { instance: "page-1" });

    expect(emitting).toThrow(failure);
    expect([pages.activities().size, context.logs]).toEqual([0, []]);
  });

  it("brings a page this window shows forward when its call ends handed over to the person, and no page for any other event", async () => {
    const tab: PaneTab = await openAsync("https://shop.example.com/");
    loading(viewOf(tab), "https://shop.example.com/login", false, "Sign in");
    const before: number = context.opened.length;
    const typing: JsonObject = { instance: tab.id, activity: "call-1", agentName: "Scout", action: "Typing", state: "Acting", box: null, point: null, refusal: null, isHandedOver: true };

    context.emit(BrowserEvents.pageActivity, typing);
    context.emit(BrowserEvents.pageActivity, { ...typing, instance: "page-elsewhere", activity: "call-2", state: "Ended" });
    context.emit(BrowserEvents.pageActivity, { ...typing, activity: "call-0", state: "Ended", isHandedOver: false });
    context.emit(BrowserEvents.pageActivity, { ...typing, state: "Ended" });

    expect(context.opened.slice(before).map(t => [t.name, t.instance, t.title, t.imageGlyph])).toEqual([["browser.page", tab.id, "Sign in", "public"]]);
  });

  it("reads the calls running on the pages again when the runtime starts again, with the events that arrive meanwhile over them", async () => {
    const acting: JsonObject = { instance: "page-1", activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, acting);
    const answer: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readActivities ? answer.promise : declared(method, parameters);

    const reading: Promise<boolean> = pages.readActivitiesAsync();
    context.emit(BrowserEvents.pageActivity, { ...acting, instance: "page-2", activity: "call-5" });
    context.emit(BrowserEvents.pageActivity, { ...acting, instance: "page-3", activity: "call-7", state: "Ended" });
    answer.resolve([{ ...acting, instance: "page-3", activity: "call-7" }, { ...acting, instance: "page-4", activity: "call-8", state: "Asking" }]);
    const isRead: boolean = await reading;

    expect(isRead).toBe(true);
    expect([...pages.activities().entries()].map(t => [t[0], t[1].activity, t[1].state])).toEqual([["page-4", "call-8", "Asking"], ["page-2", "call-5", "Acting"]]);
    expect(underlines()).toEqual([]);
    expect(context.requests.filter(t => t.method === BrowserMethods.readActivities)).toEqual([new WindowRequest(BrowserMethods.readActivities, null)]);
  });

  it("shows only the calls that start after the runtime started again when it can't read them, or reads no array, and says so", async () => {
    const acting: JsonObject = { instance: "page-1", activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, acting);
    context.answerRequest = (method, parameters) => method === BrowserMethods.readActivities ? Promise.reject(new TypeError("Disconnected.")) : declared(method, parameters);

    const reading: Promise<boolean> = pages.readActivitiesAsync();
    context.emit(BrowserEvents.pageActivity, { ...acting, instance: "page-2", activity: "call-2" });
    const isRead: boolean = await reading;

    expect([isRead, [...pages.activities().keys()], context.logs.at(-1)]).toEqual([false, ["page-2"],
      "The teammates' calls on the pages weren't read again after the runtime started, so the pages show only the calls that start now: TypeError."]);
    context.answerRequest = () => Promise.resolve({ activities: [acting] });
    await pages.readActivitiesAsync();
    context.answerRequest = () => Promise.resolve([acting, { instance: "page-5" }]);
    await pages.readActivitiesAsync();

    expect([pages.activities().size, context.logs.slice(-2)]).toEqual([0, [
      "The teammates' calls on the pages weren't read again after the runtime started, so the pages show only the calls that start now: PageActivitiesAnswerMalformedException.",
      "The teammates' calls on the pages weren't read again after the runtime started, so the pages show only the calls that start now: PageActivitiesAnswerMalformedException."
    ]]);
  });

  it("counts each agent's pages open here in the status bar, from the reported tabs, the claims and the activities, and drops a closed or yielded tab's", async () => {
    const restored: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const other: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const picked: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
    const acting: JsonObject = { instance: other, activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.openDocuments = [restored, other];
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.resolve({ agents: [{ agentName: "Helper", instance: restored }], refused: [other] })
      : method === BrowserMethods.claimPage ? Promise.resolve({ agentName: "Scout", isClaimed: true, isHere: false, record: null })
        : method === BrowserMethods.readActivities ? Promise.resolve([{ ...acting, agentName: "Helper", instance: picked }]) : declared(method, parameters);

    await pages.reportOpenAsync();
    const reported: string = agentPagesText();
    await pages.openAsync("workspace-1", null, picked);
    const claimed: string = agentPagesText();
    const tab: PaneTab = await openAsync();
    context.emit(BrowserEvents.pageActivity, acting);
    context.emit(BrowserEvents.pageActivity, { ...acting, instance: tab.id });
    const acted: string = agentPagesText();
    context.closeByPerson(restored);
    await pages.readActivitiesAsync();

    expect([reported, claimed, acted, agentPagesText()]).toEqual(["Helper · 1 page open", "Helper · 1 page open, Scout · 1 page open",
      "Helper · 1 page open, Scout · 2 pages open", "Helper · 1 page open, Scout · 1 page open"]);
  });

  it("counts a restored tab's page for the agent its claim names as the tab shows", async () => {
    const restored: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: "Scout", isClaimed: true, isHere: false, record: { instance: restored, profileKey: "workspace-1", url: "" } }) : declared(method, parameters);

    const tab: PaneTab = shownOf(await pages.showAsync(restored));

    expect([tab.id, agentPagesText()]).toEqual([restored, "Scout · 1 page open"]);
  });

  it("opens no view, and counts and remembers nothing, for a restored tab the person closed while its claim was answered", async () => {
    const closing: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const kept: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const closingClaim: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const keptClaim: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const claims: Map<string, PromiseWithResolvers<JsonValue>> = new Map<string, PromiseWithResolvers<JsonValue>>([[closing, closingClaim], [kept, keptClaim]]);
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? present(claims.get(PageRequest.fromJson(parameters).instance), "claim of the page").promise : declared(method, parameters);
    const closingShow: Promise<PaneTab | null> = pages.showAsync(closing);
    const keptShow: Promise<PaneTab | null> = pages.showAsync(kept);
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.claimPage)).toHaveLength(2));

    context.closeByPerson(closing);
    closingClaim.resolve({ agentName: "Scout", isClaimed: true, isHere: false, record: { instance: closing, profileKey: "workspace-1", url: "" } });
    keptClaim.resolve({ agentName: "Helper", isClaimed: true, isHere: false, record: { instance: kept, profileKey: "workspace-1", url: "" } });
    const closed: PaneTab | null = await closingShow;
    const shown: PaneTab = shownOf(await keptShow);

    expect([closed, shown.id, agentPagesText(), surface().views.length, requestsOf(BrowserMethods.rememberPage).map(t => PageRecord.fromJson(t).instance), requestsOf(BrowserMethods.forgetPage)])
      .toEqual([null, kept, "Helper · 1 page open", 1, [kept], [{ instance: closing, title: "" }]]);
  });

  it("closes the view, and counts nothing and remembers nothing more, for a tab the person closed while its view opened", async () => {
    const instance: string = pages.open("workspace-1", "https://docs.example.com/");
    const release = surface().holdNextOpen();
    const showing: Promise<PaneTab | null> = pages.showAsync(instance);
    context.emit(BrowserEvents.pageActivity, { instance, activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });
    const counted: string = agentPagesText();

    context.closeByPerson(instance);
    release();

    expect(await showing).toBeNull();
    expect([counted, agentPagesText(), surface().views.map(t => t.isClosed), requestsOf(BrowserMethods.rememberPage)])
      .toEqual(["Scout · 1 page open", "", [true], [{ instance, profileKey: "workspace-1", url: "https://docs.example.com/" }]]);
  });

  it("doesn't hold apart as elsewhere a restored tab the person closed while its record was read after another window's claim", async () => {
    const restored: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.answerRequest = (method, parameters) => {
      if (method === BrowserMethods.claimPage)
        return Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null });
      if (method !== BrowserMethods.readPage)
        return declared(method, parameters);
      context.closeByPerson(restored);
      return Promise.resolve({ instance: restored, profileKey: "workspace-1", url: "https://docs.example.com/" });
    };

    const shown: PaneTab | null = await pages.showAsync(restored);

    expect([shown, [...pages.elsewhere()], requestsOf(BrowserMethods.readPage)]).toEqual([null, [], [{ instance: restored }]]);
  });

  it("doesn't hold apart as elsewhere a tab the person closed while its view opened and another window took its page", async () => {
    const instance: string = pages.open("workspace-1", "https://docs.example.com/");
    const release = surface().holdNextOpen();
    const showing: Promise<PaneTab | null> = pages.showAsync(instance);
    context.openDocuments = [instance];
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.resolve({ agents: [], refused: [instance] }) : declared(method, parameters);
    await pages.reportOpenAsync();

    context.closeByPerson(instance);
    release();

    expect([await showing, [...pages.elsewhere()], surface().views.map(t => t.isClosed)]).toEqual([null, [], [true]]);
  });

  it("keeps the address a navigation ended without because the person denied its site, until they answer, and drops it as the page loads", async () => {
    const tab = await openAsync();
    const view: FakeWebView = viewOf(tab);
    const refusal: JsonObject = { url: "https://docs.example.com/pricing", origin: "https://docs.example.com" };
    const refused: RefusedPage = new RefusedPage("Scout", "https://docs.example.com/pricing", "https://docs.example.com");
    const navigating: JsonObject = { instance: tab.id, activity: "call-1", agentName: "Scout", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, navigating);
    context.emit(BrowserEvents.pageActivity, { ...navigating, state: "Ended", refusal });

    expect([...pages.refusals().entries()]).toStrictEqual([[tab.id, refused]]);
    pages.dismissRefusal(tab.id);
    pages.dismissRefusal(tab.id);
    expect(pages.refusals().size).toBe(0);

    context.emit(BrowserEvents.pageActivity, { ...navigating, activity: "call-2" });
    context.emit(BrowserEvents.pageActivity, { ...navigating, activity: "call-2", state: "Ended", refusal });
    loading(view, "https://docs.example.com/", true);
    expect(pages.refusals().size).toBe(0);
  });

  it("ends a page's own refused navigation's hold for a teammate's navigation, so its reload ends loading and then shows loaded", async () => {
    const tab = await openAsync();
    const view: FakeWebView = viewOf(tab);
    loading(view, "https://docs.example.com/", true);
    loading(view, "https://docs.example.com/", false, "Docs");
    view.emit(new ViewRefusalEvent("http://127.0.0.1:8080/away", "http://127.0.0.1:8080", false));
    const navigating: JsonObject = { instance: tab.id, activity: "call-1", agentName: "Scout", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, { ...navigating, instance: "page-elsewhere" });
    context.emit(BrowserEvents.pageActivity, { ...navigating, state: "Asking" });
    context.emit(BrowserEvents.pageActivity, { ...navigating, action: "Reading" });
    expect([tab.controller.status.state, tab.controller.status.refusedOrigin]).toEqual([PaneState.Refused, "http://127.0.0.1:8080"]);

    context.emit(BrowserEvents.pageActivity, navigating);
    loading(view, "https://docs.example.com/", true);
    const reloading: string = tab.controller.status.state;
    loading(view, "https://docs.example.com/", false, "Docs");

    expect([reloading, tab.controller.status.state, tab.controller.status.refusedOrigin]).toEqual([PaneState.Loading, PaneState.Loaded, null]);
  });

  it("says in its tab that an allowed site's name can't be opened, and offers the person no site to allow", async () => {
    const tab = await openAsync();
    const other = await openAsync();
    const navigating: JsonObject = { instance: tab.id, activity: "call-1", agentName: "Scout", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, navigating);

    context.emit(BrowserEvents.pageActivity, { ...navigating, state: "Idle", refusal: { url: "https://docs.example.com/pricing", origin: "https://docs.example.com", cause: "Name" } });

    expect([tab.controller.status.state, tab.controller.status.refusedOrigin, tab.controller.status.refusalCause]).toEqual(["Refused", "https://docs.example.com", "Name"]);
    expect([pages.refusals().size, other.controller.status.state === PaneState.Refused]).toEqual([0, false]);
  });

  it("drops the refusal of a tab the person closes, so its page opened again under the same instance shows none", async () => {
    const tab = await openAsync();
    const navigating: JsonObject = { instance: tab.id, activity: "call-1", agentName: "Scout", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, navigating);
    context.emit(BrowserEvents.pageActivity, { ...navigating, state: "Ended", refusal: { url: "https://docs.example.com/pricing", origin: "https://docs.example.com" } });
    const isRefused: boolean = pages.refusals().has(tab.id);

    context.closeByPerson(tab.id);
    pages.release(tab);
    await pages.showAsync(tab.id);

    expect([isRefused, pages.refusals().has(tab.id)]).toEqual([true, false]);
  });

  it("keeps no refusal that comes after the person closed its tab, so its page opened again shows none, and keeps one once it opened again", async () => {
    const tab = await openAsync();
    const navigating: JsonObject = { instance: tab.id, activity: "call-1", agentName: "Scout", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    const refusing: JsonObject = { ...navigating, state: "Ended", refusal: { url: "https://docs.example.com/pricing", origin: "https://docs.example.com" } };
    context.emit(BrowserEvents.pageActivity, navigating);

    context.closeByPerson(tab.id);
    pages.release(tab);
    context.emit(BrowserEvents.pageActivity, refusing);
    pages.open("workspace-1", null, tab.id);
    const isRefusedOnOpen: boolean = pages.refusals().has(tab.id);
    context.emit(BrowserEvents.pageActivity, { ...refusing, activity: "call-2" });

    expect([isRefusedOnOpen, pages.refusals().has(tab.id)]).toEqual([false, true]);
  });

  it("holds a closed page apart only while a call runs on it, so a later call's refusal is kept without opening it again", async () => {
    const idle = await openAsync();
    const busy = await openAsync();
    const navigating = (instance: string, activity: string): JsonObject =>
      ({ instance, activity, agentName: "Scout", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });
    const refusal: JsonObject = { url: "https://docs.example.com/pricing", origin: "https://docs.example.com" };
    context.emit(BrowserEvents.pageActivity, navigating(busy.id, "call-1"));
    context.closeByPerson(idle.id);
    context.closeByPerson(busy.id);
    context.emit(BrowserEvents.pageActivity, { ...navigating(busy.id, "call-1"), state: "Ended" });

    const calls: Map<string, string> = new Map<string, string>([[idle.id, "call-2"], [busy.id, "call-3"]]);
    for (const [instance, activity] of calls) {
      context.emit(BrowserEvents.pageActivity, navigating(instance, activity));
      context.emit(BrowserEvents.pageActivity, { ...navigating(instance, activity), state: "Ended", refusal });
    }

    expect([pages.refusals().has(idle.id), pages.refusals().has(busy.id)]).toEqual([true, true]);
  });

  it("forgets the refused navigations once the part deactivates", () => {
    const navigating: JsonObject = { instance: "page-1", activity: "call-1", agentName: "Scout", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, navigating);
    context.emit(BrowserEvents.pageActivity, { ...navigating, state: "Ended", refusal: { url: "https://docs.example.com/", origin: "https://docs.example.com" } });

    pages.close();

    expect(pages.refusals().size).toBe(0);
  });

  it("stops following activities once the part deactivates, and shows none", () => {
    context.emit(BrowserEvents.pageActivity, { instance: "page-1", activity: "call-1", agentName: "Scout", action: "Typing", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });

    pages.close();
    context.emit(BrowserEvents.pageActivity, { instance: "page-2", activity: "call-2", agentName: "Scout", action: "Typing", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });

    expect([pages.activities().size, context.listenersOf(BrowserEvents.pageActivity)]).toEqual([0, 0]);
  });

  it("opens each page as a document of its own, titled by its address or as a new tab", () => {
    const first: string = pages.open("workspace-1", "https://docs.example.com/pricing");
    const second: string = pages.open("workspace-2", null);

    expect(context.opened).toEqual([
      new OpenedDocument("browser.page", first, "https://docs.example.com/pricing", null, null, undefined, "public"),
      new OpenedDocument("browser.page", second, "New tab", null, null, undefined, "public")
    ]);
    expect([UUID.test(first), UUID.test(second), first === second]).toEqual([true, true, false]);
  });

  it("opens a page with the instance the app picked, and brings that page forward as it is when it opens again", async () => {
    const picked: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";

    expect(pages.open("workspace-1", null, picked)).toBe(picked);
    expect(pages.open("workspace-1", "https://docs.example.com/", picked)).toBe(picked);
    const tab: PaneTab = shownOf(await pages.showAsync(picked));
    loading(viewOf(tab), "https://docs.example.com/guide", false, "Guide");
    expect(pages.open("workspace-1", "https://other.example.com/", picked)).toBe(picked);

    expect(context.opened.map(t => [t.instance, t.title])).toEqual([[picked, "New tab"], [picked, "New tab"], [picked, "Guide"]]);
    expect(tab.controller.status.url).toBe("https://docs.example.com/guide");
  });

  it("closes a page the app names as the person's close does, whether it shows, waits to show or was restored, and forgets its record", async () => {
    const shown: PaneTab = await openAsync();
    const waiting: string = pages.open("workspace-1", "https://docs.example.com/");
    const restored: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.openDocuments = [shown.id, waiting, restored];
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage
      ? Promise.resolve({ instance: restored, profileKey: "workspace-1", url: "https://docs.example.com/" }) : declared(method, parameters);
    context.emit(BrowserEvents.pageActivity, { instance: shown.id, activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });
    const counted: string = agentPagesText();

    for (const instance of [shown.id, waiting, restored])
      await pages.closeAsync("workspace-1", instance);

    expect([counted, agentPagesText()]).toEqual(["Scout · 1 page open", ""]);
    expect([context.closed, requestsOf(BrowserMethods.readPage), requestsOf(BrowserMethods.forgetPage)])
      .toEqual([[shown.id, waiting, restored], [{ instance: restored }], [{ instance: shown.id }, { instance: waiting }, { instance: restored }]]);
  });

  it("opens a page again at its new address when the app closed it while its view still opened, and closes the old view", async () => {
    const instance: string = pages.open("workspace-1", "https://one.example/");
    context.openDocuments = [instance];
    const releaseOld = surface().holdNextOpen();
    const oldShow: Promise<PaneTab | null> = pages.showAsync(instance);

    await pages.closeAsync("workspace-1", instance);
    pages.open("workspace-1", "https://two.example/", instance);
    const waits: boolean = pages.isWaiting(instance);
    const releaseNew = surface().holdNextOpen();
    const newShow: Promise<PaneTab | null> = pages.showAsync(instance);
    releaseOld();
    const old: PaneTab | null = await oldShow;
    pages.open("workspace-1", null, instance);
    const waitsTwice: boolean = pages.isWaiting(instance);
    releaseNew();
    const shown: PaneTab = shownOf(await newShow);

    expect([waits, old, waitsTwice, pages.isShown(shown), surface().views.map(t => t.isClosed)]).toEqual([true, null, false, true, [true, false]]);
    expect(context.opened.map(t => t.title)).toEqual(["https://one.example/", "https://two.example/", "https://two.example/"]);
    await vi.waitFor(() => expect(viewOf(shown).calls).toContain("navigate https://two.example/"));
  });

  it("opens a page again at its new address when the app closed it while its tab still showed it, on another workspace too", async () => {
    const instance: string = pages.open("workspace-1", "https://one.example/");
    const old: PaneTab = shownOf(await pages.showAsync(instance));
    context.openDocuments = [instance];

    await pages.closeAsync("workspace-1", instance);
    const isOldShown: boolean = pages.isShown(old);
    pages.open("workspace-2", "https://two.example/", instance);
    const shown: PaneTab = shownOf(await pages.showAsync(instance));
    pages.release(old);

    expect([isOldShown, pages.isShown(shown), surface().views.map(t => [t.profileKey, t.isClosed])]).toEqual([false, true, [["workspace-1", true], ["workspace-2", false]]]);
    const first = { instance, profileKey: "workspace-1", url: "https://one.example/" };
    const second = { instance, profileKey: "workspace-2", url: "https://two.example/" };
    expect(requestsOf(BrowserMethods.rememberPage)).toEqual([first, first, second, second]);
    await vi.waitFor(() => expect(viewOf(shown).calls).toContain("navigate https://two.example/"));
  });

  it("closes a tab whose page has no record any more", async () => {
    const forgotten: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.openDocuments = [forgotten];

    await pages.closeAsync("workspace-1", forgotten);

    expect(context.closed).toEqual([forgotten]);
  });

  it("changes nothing for a page the app closes that isn't open here", async () => {
    for (const open of [[], null]) {
      context.openDocuments = open;

      await pages.closeAsync("workspace-1", "0f8fad5b-d9cb-469f-a165-70867728950e");
    }

    expect([context.closed, requestsOf(BrowserMethods.forgetPage)]).toEqual([[], []]);
  });

  it("refuses to close a page of another workspace, the person's own browsing among them, and leaves it open", async () => {
    const person: string = pages.open("links", "https://docs.example.com/");
    const restored: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.openDocuments = [person, restored];
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage
      ? Promise.resolve({ instance: restored, profileKey: "links", url: "https://docs.example.com/" }) : declared(method, parameters);

    for (const instance of [person, restored])
      await expect(pages.closeAsync("workspace-1", instance)).rejects.toThrow(PageOnOtherWorkspaceException);

    expect([context.closed, requestsOf(BrowserMethods.forgetPage)]).toEqual([[], []]);
  });

  it("closes nothing once the part closed while the page's record was read", async () => {
    const restored: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.openDocuments = [restored];
    context.answerRequest = (method, parameters) => {
      if (method === BrowserMethods.readPage)
        pages.close();
      return declared(method, parameters);
    };

    await expect(pages.closeAsync("workspace-1", restored)).rejects.toThrow(PagesInactiveException);

    expect(context.closed).toEqual([]);
  });

  it("refuses to open a picked instance that is already opening or open on another workspace, and opens nothing", async () => {
    const picked: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    pages.open("workspace-1", "https://docs.example.com/", picked);
    expect(() => pages.open("workspace-2", null, picked)).toThrow(PageOnOtherWorkspaceException);
    pages.open("workspace-1", null, picked);
    await pages.showAsync(picked);

    expect(() => pages.open("workspace-2", null, picked)).toThrow(PageOnOtherWorkspaceException);
    expect(context.opened.map(t => t.title)).toEqual(["https://docs.example.com/", "https://docs.example.com/"]);
  });

  it("refuses a run on another workspace for a page whose view is opening, without a claim, and brings the page forward on its own workspace", async () => {
    const instance: string = pages.open("workspace-1", "https://docs.example.com/");
    const release = surface().holdNextOpen();
    const showing: Promise<PaneTab | null> = pages.showAsync(instance);

    await expect(pages.openAsync("workspace-2", null, instance)).rejects.toThrow(PageOnOtherWorkspaceException);
    const forward: string = await pages.openAsync("workspace-1", null, instance);
    release();
    const tab: PaneTab = shownOf(await showing);

    expect([forward, tab.id, requestsOf(BrowserMethods.claimPage), context.opened.map(t => [t.instance, t.title])])
      .toEqual([instance, instance, [], [[instance, "https://docs.example.com/"], [instance, "https://docs.example.com/"]]]);
    expect(() => pages.open("workspace-2", null, instance)).toThrow(PageOnOtherWorkspaceException);
  });

  it("claims a page another window took while its view was opening, and fails a run on it, rather than bringing forward a page it no longer holds", async () => {
    const instance: string = pages.open("workspace-1", "https://docs.example.com/");
    const release = surface().holdNextOpen();
    const showing: Promise<PaneTab | null> = pages.showAsync(instance);
    context.openDocuments = [instance];
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.resolve({ agents: [], refused: [instance] })
      : method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null }) : declared(method, parameters);
    await pages.reportOpenAsync();

    await expect(pages.openAsync("workspace-1", null, instance)).rejects.toThrow(PageInAnotherWindowException);
    release();

    expect([await showing, requestsOf(BrowserMethods.claimPage), context.opened.map(t => t.instance)]).toEqual([null, [{ instance }], [instance]]);
  });

  it("refuses the app's instance when this window doesn't hold it and the runtime part's claim says another window has it, shown or not", async () => {
    const picked: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null }) : declared(method, parameters);

    await expect(pages.openAsync("workspace-1", null, picked)).rejects.toThrow(PageInAnotherWindowException);
    expect([context.opened, requestsOf(BrowserMethods.claimPage)]).toEqual([[], [{ instance: picked }]]);
  });

  it("opens the app's instance whose record outlived its tab, as a page open at quit that no window restored, at its kept address", async () => {
    const picked: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance: picked, profileKey: "workspace-1", url: "https://docs.example.com/pricing" } }) : declared(method, parameters);

    expect(await pages.openAsync("workspace-1", null, picked)).toBe(picked);
    const tab: PaneTab = shownOf(await pages.showAsync(picked));
    place(tab);

    expect([context.opened.map(t => [t.instance, t.title]), requestsOf(BrowserMethods.claimPage), requestsOf(BrowserMethods.readPage)])
      .toEqual([[[picked, "https://docs.example.com/pricing"]], [{ instance: picked }], []]);
    expect([tab.id, viewOf(tab).profileKey]).toEqual([picked, "workspace-1"]);
    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://docs.example.com/pricing"]));
  });

  it("opens a kept page no window has at the address or on the workspace the app asks for, not where its record was", async () => {
    const first: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const second: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.answerRequest = (method, params) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance: PageRequest.fromJson(params).instance, profileKey: "workspace-1", url: "https://docs.example.com/pricing" } })
      : declared(method, params);

    await pages.openAsync("workspace-1", "https://status.example.com/", first);
    await pages.openAsync("workspace-2", null, second);
    const tabs: PaneTab[] = [shownOf(await pages.showAsync(first)), shownOf(await pages.showAsync(second))];
    tabs.forEach(place);

    expect(context.opened.map(t => t.title)).toEqual(["https://status.example.com/", "New tab"]);
    expect(tabs.map(t => viewOf(t).profileKey)).toEqual(["workspace-1", "workspace-2"]);
    await vi.waitFor(() => expect(tabs.map(t => viewOf(t).calls)).toEqual([["navigate https://status.example.com/"], []]));
  });

  it("brings forward a page this window restored but hasn't shown, on its own workspace, and refuses it on another", async () => {
    const kept: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const plain: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.answerRequest = (method, params) => method !== BrowserMethods.claimPage ? declared(method, params) : Promise.resolve(PageRequest.fromJson(params).instance === kept
      ? { agentName: null, isClaimed: true, isHere: true, record: { instance: kept, profileKey: "workspace-1", url: "https://docs.example.com/pricing" } }
      : { agentName: null, isClaimed: true, isHere: true, record: null });

    await expect(pages.openAsync("workspace-2", null, kept)).rejects.toThrow(PageOnOtherWorkspaceException);
    expect(await pages.openAsync("workspace-1", null, kept)).toBe(kept);
    expect(await pages.openAsync("workspace-2", null, plain)).toBe(plain);

    expect(context.opened.map(t => [t.instance, t.title])).toEqual([[kept, "https://docs.example.com/pricing"], [plain, "New tab"]]);
  });

  it("brings forward a page this window restored but hasn't shown at its kept address, not the one a run names", async () => {
    const kept: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    context.answerRequest = (method, params) => method !== BrowserMethods.claimPage ? declared(method, params)
      : Promise.resolve({ agentName: null, isClaimed: true, isHere: true, record: { instance: kept, profileKey: "workspace-1", url: "https://docs.example.com/pricing" } });

    await pages.openAsync("workspace-1", "https://run.example/start", kept);
    const tab: PaneTab = shownOf(await pages.showAsync(kept));
    place(tab);

    expect(context.opened.map(t => [t.instance, t.title])).toEqual([[kept, "https://docs.example.com/pricing"]]);
    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://docs.example.com/pricing"]));
  });

  it("opens a kept page that never went anywhere as a new tab, restored here but not shown or restored nowhere", async () => {
    const here: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const nowhere: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.answerRequest = (method, params) => {
      if (method !== BrowserMethods.claimPage)
        return declared(method, params);
      const instance: string = PageRequest.fromJson(params).instance;
      return Promise.resolve({ agentName: null, isClaimed: true, isHere: instance === here, record: { instance, profileKey: "workspace-1", url: "" } });
    };

    expect([await pages.openAsync("workspace-1", null, here), await pages.openAsync("workspace-1", null, nowhere)]).toEqual([here, nowhere]);
    const tab: PaneTab = shownOf(await pages.showAsync(nowhere));

    expect(context.opened.map(t => [t.instance, t.title])).toEqual([[here, "New tab"], [nowhere, "New tab"]]);
    expect([viewOf(tab).calls, tab.controller.status, requestsOf(BrowserMethods.letGoPage)]).toEqual([[], PaneStatus.empty, []]);
  });

  it("lets go of a page it claimed when Noldova Desktop refuses to open it, and keeps a page this window restored", async () => {
    const nowhere: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const here: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const refusal: Error = new Error("The title is blank.");
    context.answerRequest = (method, params) => method === BrowserMethods.letGoPage ? Promise.reject(new TypeError("The runtime part went away."))
      : method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: true, isHere: PageRequest.fromJson(params).instance === here, record: null }) : declared(method, params);
    vi.spyOn(context, "openDocument").mockImplementation(() => {
      throw refusal;
    });

    await expect(pages.openAsync("workspace-1", null, nowhere)).rejects.toThrow(refusal);
    await expect(pages.openAsync("workspace-1", null, here)).rejects.toThrow(refusal);

    expect(requestsOf(BrowserMethods.letGoPage)).toEqual([{ instance: nowhere }]);
    await vi.waitFor(() => expect(context.logs).toEqual([
      "A page the window claimed wasn't let go, so another window may not open it until this window closes: TypeError."
    ]));
  });

  it("lets go of a page it claimed, and opens nothing, when the part deactivates while the runtime part answers the claim", async () => {
    const nowhere: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const here: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const nowhereClaim: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const hereClaim: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const claims: Map<string, PromiseWithResolvers<JsonValue>> = new Map<string, PromiseWithResolvers<JsonValue>>([[nowhere, nowhereClaim], [here, hereClaim]]);
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? present(claims.get(PageRequest.fromJson(parameters).instance), "claim of the page").promise : declared(method, parameters);
    const nowhereOpening: Promise<string> = pages.openAsync("workspace-1", null, nowhere);
    const hereOpening: Promise<string> = pages.openAsync("workspace-1", null, here);

    pages.close();
    nowhereClaim.resolve({ agentName: null, isClaimed: true, isHere: false, record: null });
    hereClaim.resolve({ agentName: null, isClaimed: true, isHere: true, record: null });

    await expect(nowhereOpening).rejects.toThrow(PagesInactiveException);
    await expect(hereOpening).rejects.toThrow(PagesInactiveException);
    expect([context.opened, requestsOf(BrowserMethods.letGoPage)]).toEqual([[], [{ instance: nowhere }]]);
  });

  it("opens no view for a restored tab whose page another window claimed before this window reported its tabs, and claims it again on an open", async () => {
    const claimed: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const gone: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.answerRequest = (method, params) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null })
      : method === BrowserMethods.readPage && PageRequest.fromJson(params).instance === claimed
        ? Promise.resolve({ instance: claimed, profileKey: "workspace-1", url: "https://docs.example.com/" }) : declared(method, params);

    expect([await pages.showAsync(claimed), await pages.showAsync(gone)]).toEqual([null, null]);
    expect([[...pages.elsewhere()], surface().views, requestsOf(BrowserMethods.rememberPage)]).toEqual([[claimed], [], []]);
    await expect(pages.openAsync("workspace-1", null, claimed)).rejects.toThrow(PageInAnotherWindowException);
    expect([requestsOf(BrowserMethods.claimPage), context.opened, [...pages.elsewhere()]]).toEqual([[{ instance: claimed }, { instance: gone }, { instance: claimed }], [], [claimed]]);
  });

  it("doesn't hold apart as elsewhere a page a run here claims while the tab's record is read", async () => {
    const instance: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const record: JsonObject = { instance, profileKey: "workspace-1", url: "https://docs.example.com/" };
    const read = Promise.withResolvers<JsonValue>();
    let isFree: boolean = false;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: isFree, isHere: false, record: isFree ? record : null })
      : method === BrowserMethods.readPage ? read.promise : declared(method, parameters);
    const showing: Promise<PaneTab | null> = pages.showAsync(instance);
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.readPage)).toEqual([{ instance }]));

    isFree = true;
    await pages.openAsync("workspace-1", null, instance);
    read.resolve(record);

    expect([await showing, [...pages.elsewhere()], context.opened.map(t => [t.instance, t.title])]).toEqual([null, [], [[instance, "https://docs.example.com/"]]]);
  });

  it("gives a tab whose page another window had a view once this window claims the page on an open", async () => {
    const instance: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const record: JsonObject = { instance, profileKey: "workspace-1", url: "https://docs.example.com/" };
    let isFree: boolean = false;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: isFree, isHere: false, record: isFree ? record : null })
      : method === BrowserMethods.readPage ? Promise.resolve(record) : declared(method, parameters);
    await pages.showAsync(instance);

    isFree = true;
    expect(await pages.openAsync("workspace-1", null, instance)).toBe(instance);
    const tab: PaneTab = shownOf(await pages.showAsync(instance));
    place(tab);

    expect([[...pages.elsewhere()], context.opened.map(t => [t.instance, t.title]), viewOf(tab).profileKey])
      .toEqual([[], [[instance, "https://docs.example.com/"]], "workspace-1"]);
    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://docs.example.com/"]));
  });

  it("closes the view of a shown tab, and drops a tab yet to show, whose page another window claimed while the runtime started again", async () => {
    const shown: PaneTab = await openAsync("https://docs.example.com/");
    const kept: PaneTab = await openAsync("https://status.example.com/");
    const waiting: string = pages.open("workspace-1", "https://news.example.com/");
    context.openDocuments = [shown.id, kept.id, waiting];
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.resolve({ agents: [], refused: [shown.id, waiting] }) : declared(method, parameters);

    await pages.reportOpenAsync();

    expect([viewOf(shown).isClosed, viewOf(kept).isClosed, [...pages.elsewhere()]]).toEqual([true, false, [shown.id]]);
    expect(requestsOf(BrowserMethods.holdPages)).toEqual([{ instances: [shown.id, kept.id, waiting] }]);
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null }) : declared(method, parameters);
    expect(await pages.showAsync(waiting)).toBeNull();
    expect(requestsOf(BrowserMethods.claimPage)).toEqual([{ instance: waiting }]);
  });

  it("keeps a page the person opened again from the closed tabs before its view opens, so closing its tab meanwhile puts it back among them with its address", async () => {
    answerReopening(REOPENED);
    const release = surface().holdNextOpen();
    await pages.reopenAsync(null);
    const showing: Promise<PaneTab | null> = pages.showAsync(REOPENED.instance);

    context.closeByPerson(REOPENED.instance);
    release();

    expect(await showing).toBeNull();
    const kept = context.requests.filter(t => t.method === BrowserMethods.rememberPage || t.method === BrowserMethods.forgetPage);
    expect(kept.map(t => t.method)).toEqual([BrowserMethods.rememberPage, BrowserMethods.forgetPage]);
    expect(kept[0]?.parameters).toMatchObject({ instance: REOPENED.instance, profileKey: "links", url: REOPENED.url, title: REOPENED.title });
  });

  it("closes a view that opened while another window took its page, and says so", async () => {
    const instance: string = pages.open("workspace-1", "https://docs.example.com/");
    const release = surface().holdNextOpen();
    const showing: Promise<PaneTab | null> = pages.showAsync(instance);
    context.openDocuments = [instance];
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.resolve({ agents: [], refused: [instance] }) : declared(method, parameters);
    await pages.reportOpenAsync();
    release();

    expect(await showing).toBeNull();
    expect([surface().views.map(t => t.isClosed), [...pages.elsewhere()], requestsOf(BrowserMethods.rememberPage)])
      .toEqual([[true], [instance], [{ instance, profileKey: "workspace-1", url: "https://docs.example.com/" }]]);
  });

  it("logs an answer to the window's open pages that fails or isn't one, and changes no tab, nor counts a reported tab's page for its agent", async () => {
    const tab: PaneTab = await openAsync("https://docs.example.com/");
    const reported: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    context.openDocuments = [tab.id, reported];
    context.emit(BrowserEvents.pageActivity, { instance: reported, activity: "call-1", agentName: "Scout", action: "Clicking", state: "Acting", box: null, point: null,
      refusal: null, isHandedOver: false });
    const failure: Error = new Error("The runtime stopped.");
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.reject(failure) : declared(method, parameters);
    await pages.reportOpenAsync();
    context.answerRequest = (method, parameters) => method === BrowserMethods.holdPages ? Promise.resolve({ agents: [], refused: [1] }) : declared(method, parameters);
    await pages.reportOpenAsync();

    expect([context.logs, viewOf(tab).isClosed, [...pages.elsewhere()], agentPagesState().isHidden])
      .toEqual([[
        "The window's open pages weren't held, so another window may open one of them too: Error.",
        "The window's open pages weren't held, so another window may open one of them too: HeldPagesAnswerMalformedException."
      ], false, [], true]);
  });

  it("forgets that another window has the page of a tab the person closes", async () => {
    const instance: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null })
      : method === BrowserMethods.readPage ? Promise.resolve({ instance, profileKey: "workspace-1", url: "" }) : declared(method, parameters);
    await pages.showAsync(instance);

    context.closeByPerson(instance);

    expect([[...pages.elsewhere()], requestsOf(BrowserMethods.forgetPage)]).toEqual([[], [{ instance, title: "" }]]);
  });

  it("opens the app's instance that no window holds, and brings one this window holds forward without asking the runtime part", async () => {
    const picked: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: null }) : declared(method, parameters);

    expect(await pages.openAsync("workspace-1", null, picked)).toBe(picked);
    expect(await pages.openAsync("workspace-1", null, picked)).toBe(picked);
    await pages.showAsync(picked);
    expect(await pages.openAsync("workspace-1", null, picked)).toBe(picked);
    expect(UUID.test(await pages.openAsync("workspace-1", null, null))).toBe(true);

    expect([context.opened.map(t => t.instance).slice(0, 3), requestsOf(BrowserMethods.claimPage)]).toEqual([[picked, picked, picked], [{ instance: picked }]]);
  });

  it("tells the runtime part the pages this window has open, shown or not, also that it has none, and nothing when Noldova Desktop lists none", async () => {
    const open: readonly string[] = ["3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d", "0f8fad5b-d9cb-469f-a165-70867728950e"];
    context.openDocuments = open;
    await pages.reportOpenAsync();
    context.openDocuments = [];
    await pages.reportOpenAsync();
    context.openDocuments = null;
    await pages.reportOpenAsync();

    expect(requestsOf(BrowserMethods.holdPages)).toEqual([{ instances: open }, { instances: [] }]);
  });

  it("logs a list of open pages Noldova Desktop can't give, and tells the runtime part nothing", async () => {
    context.openDocuments = new Error("The part deactivated.");

    await pages.reportOpenAsync();

    expect([requestsOf(BrowserMethods.holdPages), context.logs]).toEqual([[], ["The window's open pages weren't read, so another window may open one of them too: Error."]]);
  });

  it("forgets the page of each tab the person closes, one that never showed too, so the app's instance takes a claim again, until the part closes", async () => {
    const unshown: string = pages.open("workspace-1", "https://docs.example.com/");
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null }) : declared(method, parameters);

    context.closeByPerson(unshown);
    await expect(pages.openAsync("workspace-1", null, unshown)).rejects.toThrow(PageInAnotherWindowException);
    pages.close();
    context.closeByPerson(unshown);

    expect([requestsOf(BrowserMethods.forgetPage), context.closeListenerCount]).toEqual([[{ instance: unshown, title: "" }], 0]);
  });

  it("waits for no page Noldova Desktop refused to open, so its instance shows only through its record", async () => {
    const refusal: Error = new Error("The title is blank.");
    const asked: string[] = [];
    vi.spyOn(context, "openDocument").mockImplementation((_name: string, instance: string) => {
      asked.push(instance);
      throw refusal;
    });

    expect(() => pages.open("workspace-1", "https://docs.example.com/")).toThrow(refusal);
    const refused: string = present(asked.at(0), "instance Noldova Desktop refused to open");
    expect(await pages.showAsync(refused)).toBeNull();
    expect(requestsOf(BrowserMethods.claimPage)).toEqual([{ instance: refused }]);
  });

  it("opens a shown page's view on its document's pane and workspace, keeps its record and goes to its address", async () => {
    const tab = await openAsync("https://docs.example.com/pricing");

    expect([viewOf(tab).pane, viewOf(tab).profileKey, tab.id]).toEqual([WebViewValues.pane("browser.page", lastOpened()), "workspace-1", lastOpened()]);
    const record = { instance: tab.id, profileKey: "workspace-1", url: "https://docs.example.com/pricing" };
    expect(requestsOf(BrowserMethods.rememberPage)).toEqual([record, record]);
    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://docs.example.com/pricing"]));
  });

  it("opens no page beside a page with no view, from New tab or its key, and none beside a page once its view is gone, which a computed follows", async () => {
    surface().refuseNextOpen(new Error("No views here."));
    const viewless: PaneTab = await openAsync();
    const shown: PaneTab = await openAsync();
    const canOpen: Signal<boolean[]> = computed(() => [viewless, shown].map(t => pages.canOpenBeside({ tabGroup: "1", document: "browser.page", instance: t.id })));
    const before: number = context.opened.length;

    const whileShown: boolean[] = canOpen();
    pages.openNew(viewless);
    viewOf(shown).closeFromHost();
    pages.openNew(shown);

    expect([viewless.view, whileShown, canOpen(), context.opened.length - before]).toEqual([null, [false, true], [false, false], 0]);
  });

  it("opens an empty page without going anywhere", async () => {
    const tab = await openAsync();

    const record = { instance: tab.id, profileKey: "workspace-1", url: "" };
    expect([viewOf(tab).calls, tab.controller.status, requestsOf(BrowserMethods.rememberPage)]).toEqual([[], PaneStatus.empty, [record, record]]);
  });

  it("keeps no about:blank in an empty page's record or tab, whether or not it heard its view's start there", async () => {
    const heard = await openAsync();
    const unheard = await openAsync();
    loading(viewOf(heard), "about:blank", false, "about:blank");
    for (const tab of [heard, unheard])
      loading(viewOf(tab), "https://docs.example.com/", true);
    for (const tab of [heard, unheard])
      loading(viewOf(tab), "https://docs.example.com/", false);

    expect(requestsOf(BrowserMethods.rememberPage)).toEqual([heard, heard, unheard, unheard, heard, unheard]
      .map((t, i) => ({ instance: t.id, profileKey: "workspace-1", url: i < 4 ? "" : "https://docs.example.com/" })));
    expect(context.titles.filter(t => !Object.isUndefined(t.update.title)).map(t => [t.instance, t.update.title]))
      .toEqual([[heard.id, "https://docs.example.com/"], [unheard.id, "https://docs.example.com/"]]);
  });

  it("keeps the title a tab opened with while its page loads without a title of its own, and names it by its address only once that load ends", async () => {
    const tab = await openAsync();
    const view = viewOf(tab);

    loading(view, "about:blank", false, "about:blank");
    loading(view, "https://docs.example.com/", true);
    loading(view, "https://docs.example.com/", true, "docs.example.com");
    const whileLoading: number = context.titles.filter(t => !Object.isUndefined(t.update.title)).length;
    loading(view, "https://docs.example.com/", false);
    loading(view, "https://docs.example.com/next", true);
    loading(view, "https://docs.example.com/next", true, "Next steps");

    expect([whileLoading, context.titles.filter(t => !Object.isUndefined(t.update.title)).map(t => t.update.title)]).toEqual([0, ["https://docs.example.com/", "Next steps"]]);
  });

  it("names a tab by its refused address, its first one too, and by its page again once that's back, while its record keeps the page's own title", async () => {
    const tab = await openAsync(null, "links");
    const view = viewOf(tab);

    tab.controller.refuseNavigation("http://first.example", "http://first.example/");
    loading(view, "https://docs.example.com/", true);
    loading(view, "https://docs.example.com/", false, "Docs");
    tab.controller.refuseNavigation("http://intranet.example", "http://intranet.example/start");
    loading(view, "https://docs.example.com/", true, "Docs");

    const record = { instance: tab.id, profileKey: "links", url: "https://docs.example.com/" };
    expect(context.titles.filter(t => !Object.isUndefined(t.update.title)).map(t => t.update.title)).toEqual(["http://first.example", "Docs", "http://intranet.example", "Docs"]);
    expect(requestsOf(BrowserMethods.rememberPage)).toEqual([{ ...record, url: "" }, { ...record, url: "" }, record, { ...record, title: "Docs" }]);
  });

  it("marks a new window with the name of the page that asked, also while that page's tab shows a refusal", async () => {
    const tab = await openAsync(null, "workspace-2");
    loading(viewOf(tab), "https://docs.example.com/", false, "Plans and pricing");
    tab.controller.refuseNavigation("http://intranet.example", "http://intranet.example/start");

    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", true, "https://docs.example.com", false, true));

    expect(tab.title).toBe("http://intranet.example");
    expect(context.opened.slice(1).map(t => t.marker)).toEqual([{ glyph: "subdirectory_arrow_right", label: "Opened from Plans and pricing", tone: DocumentMarkerTone.Neutral }]);
  });

  it("names a new tab as one again when the address after its refused first one ends without a page", async () => {
    const tab = await openAsync(null, "links");
    const view = viewOf(tab);

    tab.controller.refuseNavigation("http://first.example", "http://first.example/");
    loading(view, "", true);
    const whileLoading: number = context.titles.filter(t => !Object.isUndefined(t.update.title)).length;
    loading(view, "", false);

    expect([whileLoading, tab.controller.status.state, tab.showsPage]).toEqual([1, PaneState.Empty, false]);
    expect(context.titles.filter(t => !Object.isUndefined(t.update.title)).map(t => t.update.title)).toEqual(["http://first.example", "New tab"]);
  });

  it("names a tab that comes back in the background by the page its record keeps, with an icon or without one", async () => {
    const first: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const other: string = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
    const image: string = "data:image/png;base64,iVBORw0KGgo=";
    context.openDocuments = [first, other];
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.readPage)
        return declared(method, parameters);
      const instance: string = PageRequest.fromJson(parameters).instance;
      return Promise.resolve({ instance, profileKey: "links", url: "https://docs.example.com/", ...(instance === first ? { image, title: "Docs" } : { title: "Pricing" }) });
    };

    await pages.reportOpenAsync();

    expect(context.titles.filter(t => t.instance === first).map(t => t.update)).toEqual([{ imageGlyph: "public" }, { image }, { title: "Docs" }]);
    expect(context.titles.filter(t => t.instance === other).map(t => t.update)).toEqual([{ imageGlyph: "public" }, { title: "Pricing" }]);
  });

  it("opens a restored page in the workspace its record keeps, at the address it last showed", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance, profileKey: "workspace-2", url: "https://status.example.com/" } }) : declared(method, parameters);

    const tab: PaneTab = shownOf(await pages.showAsync(instance));
    place(tab);

    expect([requestsOf(BrowserMethods.claimPage), requestsOf(BrowserMethods.readPage)]).toEqual([[{ instance }], []]);
    expect([tab.id, viewOf(tab).profileKey]).toEqual([instance, "workspace-2"]);
    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://status.example.com/"]));
  });

  it("gives null, and opens no view, for a restored page the module keeps no record of, or once the part deactivated", async () => {
    expect(await pages.showAsync("0f8fad5b-d9cb-469f-a165-70867728950e")).toBeNull();
    const instance: string = pages.open("workspace-1", null);
    pages.close();
    context.answerRequest = () => Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance, profileKey: "workspace-1", url: "" } });

    expect(await pages.showAsync(instance)).toBeNull();
    expect(surface().views).toEqual([]);
  });

  it("rejects when the runtime part's claim, or the record of a page another window claimed, is malformed", async () => {
    context.answerRequest = () => Promise.resolve({ instance: "page" });
    await expect(pages.showAsync("0f8fad5b-d9cb-469f-a165-70867728950e")).rejects.toThrow(PageClaimAnswerMalformedException);

    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null })
      : method === BrowserMethods.readPage ? Promise.resolve({ instance: "page" }) : declared(method, parameters);
    await expect(pages.showAsync("0f8fad5b-d9cb-469f-a165-70867728950e")).rejects.toThrow(PageRecordAnswerMalformedException);
  });

  it("gives an unavailable tab, which goes nowhere, when the host refuses its view, and logs the refusal by its kind", async () => {
    surface().refuseNextOpen(new RangeError("The window has no pane."));

    const tab = await openAsync("https://docs.example.com/");

    expect([tab.view, tab.controller.status, context.logs]).toEqual([null, PaneStatus.unavailable, ["A page's view didn't open, so its tab shows no page: RangeError."]]);
  });

  it("closes a view that opens after the part deactivated, and gives null", async () => {
    const release = surface().holdNextOpen();
    const instance: string = pages.open("workspace-1", null);
    const showing = pages.showAsync(instance);
    await vi.waitFor(() => expect(surface().options).toHaveLength(1));
    pages.close();
    release();

    expect(await showing).toBeNull();
    expect(present(surface().views[0], "view").calls).toEqual(["close"]);
  });

  it("asks the runtime part to stop a page's calls, or to take it over, and logs a stop that fails by its kind alone", async () => {
    const instance: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    pages.stop(instance, false);
    pages.stop(instance, true);
    context.answerRequest = () => Promise.reject(new TypeError("The runtime part went away."));
    pages.stop(instance, true);

    expect(requestsOf(BrowserMethods.stopPage)).toEqual([{ instance, isTakingOver: false }, { instance, isTakingOver: true }, { instance, isTakingOver: true }]);
    await vi.waitFor(() => expect(context.logs).toEqual(["A teammate's call on a page wasn't stopped: TypeError."]));
  });

  it("sends a page's new view to its first address only once the runtime part has given it its workspace's origins", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? ready.promise : declared(method, parameters);
    surface().script("https://docs.example.com/pricing", { kind: "awaited" });
    const tab = await openAsync("https://docs.example.com/pricing");
    await vi.advanceTimersByTimeAsync(0);
    expect(requestsOf(BrowserMethods.readyPage)).toEqual([{ instance: tab.id }]);
    const before: readonly unknown[] = [[...viewOf(tab).calls], tab.startAddress()];

    ready.resolve(null);
    await vi.advanceTimersByTimeAsync(0);

    expect([before, viewOf(tab).calls, tab.startAddress(), context.logs])
      .toEqual([[[], "https://docs.example.com/pricing"], ["navigate https://docs.example.com/pricing"], "https://docs.example.com/pricing", []]);
  });

  it.each([
    ["its page has an address", new ViewStateEvent("https://docs.example.com/plans", "Plans", true, false, false)],
    ["its load ends without one, as a stopped one or a file's does", new ViewStateEvent("about:blank", "about:blank", false, false, false)],
    ["its load fails", new ViewLoadFailureEvent("https://docs.example.com/pricing", -102, "ERR_CONNECTION_REFUSED")]
  ])("keeps a tab's start address while its site is awaited, until %s", async (_when, event) => {
    surface().script("https://docs.example.com/pricing", { kind: "awaited" });
    pages.open("workspace-1", "https://docs.example.com/pricing");
    const tab: PaneTab = shownOf(await pages.showAsync(lastOpened()));
    await vi.waitFor(() => expect(viewOf(tab).calls).toContain("navigate https://docs.example.com/pricing"));
    viewOf(tab).emit(new ViewStateEvent("about:blank", "about:blank", false, false, false));
    const started: string | null = tab.startAddress();
    place(tab);
    await vi.waitFor(() => expect(tab.controller.status.state).toBe(PaneState.Loading));
    const awaited: string | null = tab.startAddress();

    viewOf(tab).emit(event);

    expect([started, awaited, tab.startAddress()]).toEqual(["https://docs.example.com/pricing", "https://docs.example.com/pricing", null]);
  });

  it("lets a tab's start address go once another navigation takes the place of the one whose site is awaited", async () => {
    surface().script("https://docs.example.com/pricing", { kind: "awaited" });
    const tab = await openAsync("https://docs.example.com/pricing");
    await vi.waitFor(() => expect(viewOf(tab).calls).toContain("navigate https://docs.example.com/pricing"));
    const awaited: string | null = tab.startAddress();

    void tab.controller.navigateAsync("https://docs.example.com/plans");

    expect([awaited, tab.startAddress()]).toEqual(["https://docs.example.com/pricing", null]);
  });

  it("logs a failed answer to a new view's origins by the failure's kind alone and sends the view to its first address anyway", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? Promise.reject(new TypeError("The runtime part went away.")) : declared(method, parameters);

    const tab = await openAsync("https://docs.example.com/pricing");
    await vi.advanceTimersByTimeAsync(0);

    expect([viewOf(tab).calls, context.logs]).toEqual([["navigate https://docs.example.com/pricing"], ["A page's view wasn't ready before its first address: TypeError."]]);
  });

  it("logs a new view whose origins don't come within the limit and sends it to its first address anyway, rather than leave its tab blank", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? new Promise<JsonValue>(() => undefined) : declared(method, parameters);
    const tab = await openAsync("https://docs.example.com/pricing");
    await vi.advanceTimersByTimeAsync(0);
    expect(requestsOf(BrowserMethods.readyPage)).toEqual([{ instance: tab.id }]);

    await vi.advanceTimersByTimeAsync(4_999);
    const before: string[] = [...viewOf(tab).calls];
    await vi.advanceTimersByTimeAsync(1);

    expect([before, viewOf(tab).calls, context.logs]).toEqual([[], ["navigate https://docs.example.com/pricing"], ["A page's view wasn't ready within 5 s, so it goes to its first address anyway."]]);
  });

  it.each(["answers late", "doesn't answer in time"])("keeps a tab at the address entered while its first load waited for a runtime part that %s, and sends another tab to its own first address", async kind => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? ready.promise
      : method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Allowed", origin: "https://example.com" }) : declared(method, parameters);
    const tab = await openAsync("https://docs.example.com/pricing");
    const other = await openAsync("https://status.example.com/");
    await vi.advanceTimersByTimeAsync(0);

    const entered: EntryAnswer = await pages.goToAsync(tab, "https://example.com/docs");
    if (kind === "answers late")
      ready.resolve(null);
    await vi.advanceTimersByTimeAsync(5_000);

    expect([entered, viewOf(tab).calls, viewOf(other).calls]).toEqual([EntryAnswer.Gone, ["navigate https://example.com/docs"], ["navigate https://status.example.com/"]]);
    expect([tab.startAddress(), other.startAddress()]).toEqual([null, null]);
  });

  it("goes nowhere and logs nothing for a tab released, or a part deactivated, before the runtime part fails to ready its view", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? ready.promise : declared(method, parameters);
    const released = await openAsync("https://docs.example.com/pricing");
    const kept = await openAsync("https://status.example.com/");
    await vi.advanceTimersByTimeAsync(0);
    expect(requestsOf(BrowserMethods.readyPage)).toEqual([{ instance: released.id }, { instance: kept.id }]);

    pages.release(released);
    pages.close();
    ready.reject(new TypeError("The runtime part went away."));
    await vi.advanceTimersByTimeAsync(5_000);

    expect([viewOf(released).calls, viewOf(kept).calls, context.logs]).toEqual([["close"], [], []]);
  });

  it("goes nowhere and logs nothing for a tab released while the part stays active, and its other tabs still go to their first addresses", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? ready.promise : declared(method, parameters);
    const released = await openAsync("https://docs.example.com/pricing");
    const kept = await openAsync("https://status.example.com/");
    await vi.advanceTimersByTimeAsync(0);

    pages.release(released);
    ready.reject(new TypeError("The runtime part went away."));
    await vi.advanceTimersByTimeAsync(5_000);

    expect([viewOf(released).calls, viewOf(kept).calls, context.logs])
      .toEqual([["close"], ["navigate https://status.example.com/"], ["A page's view wasn't ready before its first address: TypeError."]]);
  });

  it("goes nowhere and logs nothing for a tab another window takes before the runtime part readies its view", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const refused: string[] = [];
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? ready.promise
      : method === BrowserMethods.holdPages ? Promise.resolve({ agents: [], refused }) : declared(method, parameters);
    const taken = await openAsync("https://docs.example.com/pricing");
    const kept = await openAsync("https://status.example.com/");
    refused.push(taken.id);
    context.openDocuments = [taken.id, kept.id];

    await pages.reportOpenAsync();
    ready.reject(new TypeError("The runtime part went away."));
    await vi.advanceTimersByTimeAsync(5_000);

    expect([viewOf(taken).calls, viewOf(kept).calls, context.logs, [...pages.elsewhere()]])
      .toEqual([["close"], ["navigate https://status.example.com/"], ["A page's view wasn't ready before its first address: TypeError."], [taken.id]]);
  });

  // A tab the app kept from before, as the first window with it shows it again.
  function answerRestored(profileKey: string, settling: () => Promise<JsonValue>): void {
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: true, record: { instance: RESTORED, profileKey, url: "https://docs.example.com/" } })
      : method === BrowserMethods.settleRemovals ? settling() : declared(method, parameters);
  }

  function sessionKeys(): readonly (string | undefined)[] {
    return surface().options.map(t => Object.isUndefined(t?.sessionKey) ? undefined : `${t.sessionKey}${t.startsFresh === true ? " afresh" : ""}`);
  }

  it("keeps the pages of the person's own tabs for the next start, never those of a chat's workspace, and brings a restored tab's back at its address", async () => {
    const own: PaneTab = await openAsync("https://docs.example.com/", "links");
    await openAsync("https://docs.example.com/");
    const whenNew: readonly JsonValue[] = requestsOf(BrowserMethods.settleRemovals);
    answerRestored("links", () => Promise.resolve(true));
    const restored: PaneTab = shownOf(await pages.showAsync(RESTORED));
    place(restored);

    await vi.waitFor(() => expect(viewOf(restored).openings).toEqual(["https://docs.example.com/"]));
    expect([sessionKeys(), whenNew, requestsOf(BrowserMethods.settleRemovals), viewOf(own).openings]).toEqual([["page", undefined, "page"], [], [null], []]);
  });

  it("brings back a restored page of a chat's workspace at its address alone, without asking what is kept", async () => {
    answerRestored("workspace-1", () => Promise.resolve(true));
    const tab: PaneTab = shownOf(await pages.showAsync(RESTORED));
    place(tab);

    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://docs.example.com/"]));
    expect([sessionKeys(), viewOf(tab).openings, requestsOf(BrowserMethods.settleRemovals)]).toEqual([[undefined], [], []]);
  });

  it.each([
    ["whose pages can come back, and asks for the kept address only to bring those pages back", "links", ["https://docs.example.com/"]],
    ["of a chat's workspace, and asks for the kept address never", "workspace-1", []]
  ])("goes to the address entered before the first load of a restored tab %s", async (_title, profileKey, openings) => {
    const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    answerRestored(profileKey, () => Promise.resolve(true));
    const restoring: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? ready.promise
      : method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Allowed", origin: "https://example.com" }) : restoring(method, parameters);
    const tab: PaneTab = shownOf(await pages.showAsync(RESTORED));
    place(tab);
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.readyPage)).toEqual([{ instance: RESTORED }]));
    const before: readonly string[] = viewOf(tab).calls.filter(t => t.startsWith("navigate "));

    const entered: EntryAnswer = await pages.goToAsync(tab, "https://example.com/docs");
    ready.resolve(null);
    await ready.promise;
    await vi.waitFor(() => expect(tab.controller.status.url).toBe("https://example.com/docs"));

    const { calls, asked, openings: opened }: FakeWebView = viewOf(tab);
    expect([before, entered, calls.filter(t => t.startsWith("navigate "))]).toEqual([[], EntryAnswer.Gone, [...openings, "https://example.com/docs"].map(t => `navigate ${t}`)]);
    expect([asked, opened, tab.startAddress()]).toEqual([["https://example.com/docs"], openings, null]);
  });

  it("opens a restored tab only once the runtime part says whether what the person removed is gone, and at its address alone when it isn't", async () => {
    const settled: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    answerRestored("links", () => settled.promise);
    const showing: Promise<PaneTab | null> = pages.showAsync(RESTORED);
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.settleRemovals)).toEqual([null]));
    const before: number = surface().views.length;
    settled.resolve(false);
    const tab: PaneTab = shownOf(await showing);
    place(tab);

    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://docs.example.com/"]));
    expect([before, sessionKeys(), viewOf(tab).openings, context.logs]).toEqual([0, ["page afresh"], [], []]);
  });

  it("brings a restored tab back at its address alone when that isn't answered in time or fails, and logs it by the failure's kind alone", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    answerRestored("links", () => new Promise<JsonValue>(() => undefined));
    const showing: Promise<PaneTab | null> = pages.showAsync(RESTORED);
    await vi.advanceTimersByTimeAsync(4_999);
    const before: number = surface().views.length;
    await vi.advanceTimersByTimeAsync(1);
    const tab: PaneTab = shownOf(await showing);
    place(tab);
    await vi.advanceTimersByTimeAsync(0);
    pages.release(tab);
    answerRestored("links", () => Promise.reject(new TypeError("The runtime part went away.")));
    await pages.showAsync(RESTORED);

    expect([before, sessionKeys(), context.logs]).toEqual([0, ["page afresh", "page afresh"], [
      "Whether something the person removed is still kept of a tab wasn't known within 5 s, so the tab comes back with its address alone.",
      "Whether something the person removed is still kept of a tab isn't known, so the tab comes back with its address alone: TypeError."]]);
  });

  it("opens no view for a restored tab once the part closed while that was asked", async () => {
    const settled: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    answerRestored("links", () => settled.promise);
    const showing: Promise<PaneTab | null> = pages.showAsync(RESTORED);
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.settleRemovals)).toEqual([null]));
    pages.close();
    settled.resolve(true);

    expect([await showing, surface().views]).toEqual([null, []]);
  });

  it("asks for no origins for a page that opens without an address", async () => {
    const tab = await openAsync();
    await Promise.resolve();

    expect([requestsOf(BrowserMethods.readyPage), viewOf(tab).calls]).toEqual([[], []]);
  });

  it("logs a first address the bridge fails to go to by the failure's kind alone, without its message or the address", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.spyOn(FakeWebView.prototype, "navigateAsync").mockImplementationOnce(() => Promise.reject(new TypeError("https://docs.example.com/private/report is gone.")));

    await openAsync("https://docs.example.com/private/report");
    await vi.advanceTimersByTimeAsync(0);

    expect(context.logs).toEqual(["A page didn't go to its first address: TypeError."]);
  });

  it("keeps the document's title, its working mark and the record's address in step with the page", async () => {
    const tab = await openAsync();
    const view = viewOf(tab);

    loading(view, "https://docs.example.com/", true);
    loading(view, "https://docs.example.com/", true);
    expect(context.working).toEqual([tab.id]);
    loading(view, "https://docs.example.com/", false, "Plans and pricing");
    loading(view, "https://docs.example.com/", false, "Plans and pricing");

    expect(context.working).toEqual([]);
    expect(context.titles).toEqual([new TitleUpdate(tab.id, { image: null }), new TitleUpdate(tab.id, { title: "Plans and pricing" })]);
    const empty = { instance: tab.id, profileKey: "workspace-1", url: "" };
    expect(requestsOf(BrowserMethods.rememberPage)).toEqual([empty, empty, { ...empty, url: "https://docs.example.com/" }]);
  });

  it("restores each tab's saved icon without loading it and keeps it until the view supplies a live icon", async () => {
    const first: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const ids: string[] = [first, "6ba7b810-9dad-11d1-80b4-00c04fd430c8", "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d"];
    const icons: string[] = ids.map((_, index) => "data:image/png;base64,iVBORw0KGgo" + index);
    context.openDocuments = ids;
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.readPage && method !== BrowserMethods.claimPage)
        return declared(method, parameters);
      const instance: string = PageRequest.fromJson(parameters).instance;
      const record: JsonObject = { instance, profileKey: "workspace-1", url: "https://docs.example.com/", image: icons[ids.indexOf(instance)] ?? "" };
      return Promise.resolve(method === BrowserMethods.readPage ? record : { agentName: null, isClaimed: true, isHere: true, record });
    };
    await pages.reportOpenAsync();
    const images = () => context.titles.filter(t => !Object.isUndefined(t.update.image)).map(t => [t.instance, t.update.image]);
    expect(surface().views).toHaveLength(0);
    expect(images()).toEqual(ids.map((id, index) => [id, icons[index]]));
    const tab = shownOf(await pages.showAsync(first));
    place(tab);
    expect(images().at(-1)).toEqual([tab.id, icons[0]]);
    const live: string = "data:image/png;base64,iVBORw0KGgo=";
    viewOf(tab).emit(new ViewFaviconEvent(live));
    expect(images().at(-1)).toEqual([tab.id, live]);
    expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toEqual({ instance: tab.id, profileKey: "workspace-1", url: "https://docs.example.com/", image: live });
  });

  it("clears saved icons in one workspace across visible, unopened and still restoring tabs", async () => {
    const first = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const other = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
    const late = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const image = "data:image/png;base64,iVBORw0KGgo=";
    const tab = await openAsync("https://docs.example.com/");
    viewOf(tab).emit(new ViewFaviconEvent(image));
    context.openDocuments = [first, other];
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.readPage)
        return declared(method, parameters);
      const instance = PageRequest.fromJson(parameters).instance;
      if (instance === late)
        context.emit(BrowserEvents.iconsCleared, "workspace-1");
      return Promise.resolve({ instance, profileKey: instance === other ? "workspace-2" : "workspace-1", url: "https://docs.example.com/", image });
    };
    await pages.reportOpenAsync();
    context.openDocuments = [late];
    context.emit(BrowserEvents.iconsCleared, null);
    await pages.reportOpenAsync();
    expect(context.titles.filter(t => !Object.isUndefined(t.update.image)).map(t => [t.instance, t.update.image]))
      .toEqual([[tab.id, null], [tab.id, image], [first, image], [other, image], [tab.id, null], [first, null]]);
    loading(viewOf(tab), "https://docs.example.com/next", false);
    expect(requestsOf(BrowserMethods.rememberPage).at(-1)).not.toHaveProperty("image");
  });

  for (const command of [false, true]) {
    it(`discards an icon cleared during a ${command ? "command" : "restored"} tab's claim`, async () => {
      const instance = "0f8fad5b-d9cb-469f-a165-70867728950e";
      const record = { instance, profileKey: "workspace-1", url: "https://docs.example.com/" };
      context.answerRequest = (method, parameters) => {
        if (method !== BrowserMethods.claimPage)
          return declared(method, parameters);
        context.emit(BrowserEvents.iconsCleared, record.profileKey);
        return Promise.resolve({ agentName: null, isClaimed: true, isHere: true, record: { ...record, image: "data:image/png;base64,iVBORw0KGgo=" } });
      };
      if (command)
        await pages.openAsync(record.profileKey, null, instance);
      const tab = shownOf(await pages.showAsync(instance));
      place(tab);
      expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toEqual(record);
      expect(context.titles.filter(t => !Object.isUndefined(t.update.image)).at(-1)?.update.image).toBeNull();
    });

    it(`keeps the saved icon until a ${command ? "command" : "restored"} tab reports no icon`, async () => {
      const instance = "0f8fad5b-d9cb-469f-a165-70867728950e";
      const image = "data:image/png;base64,iVBORw0KGgo=";
      const record = { instance, profileKey: "workspace-1", url: "https://docs.example.com/", image };
      context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
        ? Promise.resolve({ agentName: null, isClaimed: true, isHere: true, record }) : declared(method, parameters);
      if (command)
        await pages.openAsync(record.profileKey, null, instance);
      const tab = shownOf(await pages.showAsync(instance));
      place(tab);
      expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toEqual(record);
      viewOf(tab).emit(new ViewFaviconEvent(null));
      expect(context.titles.filter(t => !Object.isUndefined(t.update.image)).at(-1)?.update.image).toBeNull();
      expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toEqual({ instance, profileKey: record.profileKey, url: record.url });
    });
  }

  it("keeps a restored tab's icon while offline until a successful reload reports no icon", async () => {
    const instance = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const image = "data:image/png;base64,iVBORw0KGgo=";
    const record = { instance, profileKey: "workspace-1", url: "https://docs.example.com/", image };
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: true, record }) : declared(method, parameters);
    const tab = shownOf(await pages.showAsync(instance));
    place(tab);
    const view = viewOf(tab);
    loading(view, record.url, true);
    view.emit(new ViewLoadFailureEvent(record.url, -106, "ERR_INTERNET_DISCONNECTED"));
    view.emit(new ViewFaviconEvent(null));
    loading(view, record.url, false);
    expect(context.titles.filter(t => !Object.isUndefined(t.update.image)).at(-1)?.update.image).toBe(image);
    expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toEqual(record);

    loading(view, record.url, true);
    loading(view, record.url, false);
    view.emit(new ViewFaviconEvent(null));
    expect(context.titles.filter(t => !Object.isUndefined(t.update.image)).at(-1)?.update.image).toBeNull();
    expect(requestsOf(BrowserMethods.rememberPage).at(-1)).not.toHaveProperty("image");
  });

  it("preserves a tab icon on its origin and clears both the image and record on a different origin", async () => {
    const tab = await openAsync("https://docs.example.com/");
    const view = viewOf(tab);
    const image: string = "data:image/png;base64,iVBORw0KGgo=";
    view.emit(new ViewFaviconEvent(image));
    loading(view, "https://docs.example.com/help", false);
    expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toMatchObject({ image });
    loading(view, "https://other.example.com/", false);
    expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toEqual({ instance: tab.id, profileKey: "workspace-1", url: "https://other.example.com/" });
    expect(context.titles.filter(t => !Object.isUndefined(t.update.image)).map(t => t.update.image)).toEqual([null, image, null]);
    view.emit(new ViewFaviconEvent(image));
    expect(context.titles.filter(t => !Object.isUndefined(t.update.image)).at(-1)?.update.image).toBe(image);
    expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toMatchObject({ url: "https://other.example.com/", image });
  });

  it("ignores an old icon read after the window closes or takes the tab for a live page", async () => {
    const first: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const image: string = "data:image/png;base64,iVBORw0KGgo=";
    context.openDocuments = [first];
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.readPage)
        return declared(method, parameters);
      pages.open("workspace-1", "https://other.example.com/", first);
      return Promise.resolve({ instance: first, profileKey: "workspace-1", url: "https://docs.example.com/", image });
    };
    await pages.reportOpenAsync();
    const tab = shownOf(await pages.showAsync(first));
    place(tab);
    const view = viewOf(tab);
    context.closeByPerson(first);
    view.emit(new ViewFaviconEvent(image));
    expect(context.titles.some(t => t.update.image === image)).toBe(false);
    const record = { instance: first, profileKey: "workspace-1", url: "https://other.example.com/" };
    expect(requestsOf(BrowserMethods.rememberPage)).toEqual([record, record]);
    expect(requestsOf(BrowserMethods.forgetPage)).toEqual([{ instance: first, title: "" }]);
  });

  it("ignores a saved image that arrives after the window part deactivates", async () => {
    const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    context.openDocuments = [instance];
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.readPage)
        return declared(method, parameters);
      pages.close();
      return Promise.resolve({ instance, profileKey: "workspace-1", url: "https://docs.example.com/", image: "data:image/png;base64,iVBORw0KGgo=" });
    };
    await pages.reportOpenAsync();
    expect(context.titles.filter(t => !Object.isUndefined(t.update.image))).toEqual([]);
  });

  it("keeps the glyph if an icon read fails or the restored tab closes during the read", async () => {
    const first: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const other: string = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
    context.openDocuments = [first, other];
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.readPage)
        return declared(method, parameters);
      if (PageRequest.fromJson(parameters).instance === first)
        return Promise.reject(new Error());
      context.closeByPerson(other);
      return Promise.resolve({ instance: other, profileKey: "workspace-1", url: "https://docs.example.com/", image: "data:image/png;base64,iVBORw0KGgo=" });
    };
    expect(await pages.reportOpenAsync()).toBe(true);
    expect(context.titles.filter(t => !Object.isUndefined(t.update.image))).toEqual([]);
    expect(context.logs.at(-1)).toContain("saved tab icon");
  });

  it("shows the page's favicon as its tab's image, once each change, and none for a new view until the page names one", async () => {
    const icon: string = "data:image/png;base64,iVBORw0KGgo=";
    const tab = await openAsync();
    const view = viewOf(tab);
    const images = (): (string | null | undefined)[] => context.titles.filter(t => t.instance === tab.id && !Object.isUndefined(t.update.image)).map(t => t.update.image);

    view.emit(new ViewFaviconEvent(icon));
    view.emit(new ViewFaviconEvent(icon));
    view.emit(new ViewFaviconEvent(null));
    view.emit(new ViewFaviconEvent(icon));
    pages.release(tab);
    view.emit(new ViewFaviconEvent(null));

    expect(images()).toEqual([null, icon, null, icon]);
  });

  it("opens each page tab, and gives each tab the window restored, the web's glyph in its image's place", async () => {
    const opener = await openAsync();
    const picked: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    pages.open("workspace-1", null, picked);
    pages.open("workspace-1", null, picked);
    pages.open("workspace-1", "https://docs.example.com/", null, opener);
    pages.open("workspace-1", "https://docs.example.com/", null, opener, true);
    const restored: readonly string[] = ["0f8fad5b-d9cb-469f-a165-70867728950e", "6ba7b810-9dad-11d1-80b4-00c04fd430c8"];
    context.openDocuments = restored;
    await pages.reportOpenAsync();

    expect(context.opened.map(t => t.imageGlyph)).toEqual(["public", "public", "public", "public", "public"]);
    expect(context.titles.filter(t => !Object.isUndefined(t.update.imageGlyph))).toEqual(restored.map(t => new TitleUpdate(t, { imageGlyph: "public" })));
  });

  it("takes the working mark away when a load fails, is refused or is stopped, so a failed or refused page shows its glyph alone", async () => {
    surface().script("https://docs.example.com/slow", { kind: "pending" });
    const tab = await openAsync();
    const view = viewOf(tab);
    const working: (readonly string[])[] = [];

    loading(view, "https://docs.exmaple.com/", true);
    working.push(context.working);
    view.emit(new ViewLoadFailureEvent("https://docs.exmaple.com/", -105, "ERR_NAME_NOT_RESOLVED"));
    working.push(context.working);
    loading(view, "https://docs.example.com/", true);
    working.push(context.working);
    tab.controller.refuseNavigation("https://refused.example");
    working.push(context.working);
    await tab.controller.navigateAsync("https://docs.example.com/slow");
    working.push(context.working);
    await tab.controller.stopAsync();
    working.push(context.working);

    expect(working).toEqual([[tab.id], [], [tab.id], [], [tab.id], []]);
  });

  it("says on its tab that a page can't be reached, in the failure colour, or isn't opened, in the tab's own, once each, and nothing once it stops working or loads again", async () => {
    const tab = await openAsync();
    const view = viewOf(tab);
    const status = (glyph: string, heading: string, tone: DocumentTone): TitleUpdate => new TitleUpdate(tab.id, { status: { glyph, description: heading, tone } });

    loading(view, "https://docs.exmaple.com/", true);
    view.emit(new ViewLoadFailureEvent("https://docs.exmaple.com/", -105, "ERR_NAME_NOT_RESOLVED"));
    view.emit(new ViewLoadFailureEvent("https://docs.exmaple.com/", -105, "ERR_NAME_NOT_RESOLVED"));
    tab.controller.refuseNavigation("https://refused.example");
    view.emit(new ViewCrashEvent());
    view.emit(new ViewCrashEvent());
    loading(view, "https://docs.example.com/", true);
    loading(view, "https://docs.example.com/", false, "Plans and pricing");

    expect(context.titles.filter(t => !Object.isUndefined(t.update.status))).toEqual([
      status("error", "Can't reach docs.exmaple.com", DocumentTone.Failed), status("block", `${WindowContext.appName}'s browser doesn't open https://refused.example`, DocumentTone.Neutral),
      new TitleUpdate(tab.id, { status: null })
    ]);
  });

  it("names the app's browser in an open page's status when the app's name answers after a refusal", async () => {
    let answerName: (name: JsonValue) => void = () => undefined;
    context = new WindowContext();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readAppName ? new Promise<JsonValue>(t => {
      answerName = t;
    }) : declared(method, parameters);
    pages = new Pages(context);
    const tab = await openAsync();
    const status = (heading: string): TitleUpdate => new TitleUpdate(tab.id, { status: { glyph: "block", description: heading, tone: DocumentTone.Neutral } });

    tab.controller.refuseNavigation("https://refused.example");
    answerName(WindowContext.appName);
    await vi.waitFor(() => expect(pages.browserName()).toBe(`${WindowContext.appName}'s browser`));

    expect(context.titles.filter(t => !Object.isUndefined(t.update.status))).toEqual([
      status("This browser doesn't open https://refused.example"), status(`${WindowContext.appName}'s browser doesn't open https://refused.example`)
    ]);
  });

  it("opens each view named as the app's browser for its refused pages, or as this browser while the app's name is unknown", async () => {
    let answerName: (name: JsonValue) => void = () => undefined;
    context = new WindowContext();
    context.answerRequest = (method, parameters) => method === BrowserMethods.readAppName ? new Promise<JsonValue>(t => {
      answerName = t;
    }) : declared(method, parameters);
    pages = new Pages(context);

    await openAsync();
    answerName(WindowContext.appName);
    await vi.waitFor(() => expect(pages.browserName()).toBe(`${WindowContext.appName}'s browser`));
    await openAsync();

    expect(context.views.names).toEqual(["This browser", `${WindowContext.appName}'s browser`]);
  });

  it("names itself by the app's name alone in an app that is a browser itself", async () => {
    context = new WindowContext();
    context.answer("isBrowserApp", true);
    pages = new Pages(context);

    await vi.waitFor(() => expect(pages.browserName()).toBe(WindowContext.appName));
    await openAsync();

    expect(context.views.names).toEqual([WindowContext.appName]);
  });

  it("opens a new tab of the person's own from a window without one in an app that is a browser itself, which logs one that didn't open, and none in another app", async () => {
    const elsewhere: boolean = pages.canOpenBeside(null);
    pages.openBeside(null);
    const none: number = context.opened.length;
    context = new WindowContext();
    context.answer("isBrowserApp", true);
    pages = new Pages(context);

    const canOpen: boolean = pages.canOpenBeside(null);
    pages.openBeside(null);
    const shown = await pages.showAsync(present(context.opened.at(0), "new tab").instance);
    vi.spyOn(context, "openDocument").mockImplementation(() => {
      throw new Error("refused");
    });
    pages.openBeside(null);

    expect([elsewhere, none, canOpen, context.opened.map(t => t.title), Object.isNull(shown) ? null : pages.isOwn(shown)]).toEqual([false, 0, true, ["New tab"], true]);
    expect(context.logs).toEqual(["The new page didn't open: Error."]);
  });

  it("keeps the address the record has while the page shows none yet", async () => {
    const tab = await openAsync("https://docs.example.com/");

    loading(viewOf(tab), "", true);

    const record = { instance: tab.id, profileKey: "workspace-1", url: "https://docs.example.com/" };
    expect(requestsOf(BrowserMethods.rememberPage)).toEqual([record, record]);
  });

  it("logs a record the runtime part fails to keep, by the failure's kind, and the page goes on", async () => {
    context.answerRequest = () => Promise.reject("The database is closed.");

    const tab = await openAsync();

    const failed: string = "A page's record wasn't kept or forgotten, so the window may not restore it: string.";
    await vi.waitFor(() => expect(context.logs).toEqual([failed, "The zoom of the sites the person zoomed wasn't read: string.", failed]));
    expect(tab.controller.status).toBe(PaneStatus.empty);
  });

  it("opens a new window a press of the person's asked for as a page on the same workspace, marked with the page that asked, and blocks any other, offering it in the address bar", async () => {
    const tab = await openAsync(null, "workspace-2");
    loading(viewOf(tab), "https://docs.example.com/", false, "Plans and pricing");

    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", true, "https://docs.example.com", false, true));
    viewOf(tab).emit(new ViewNewWindowEvent("https://ads.example.com/", false, null));

    expect(context.opened.slice(1).map(t => [t.title, t.after, t.marker]))
      .toEqual([["https://status.example.com/", tab.id, { glyph: "subdirectory_arrow_right", label: "Opened from Plans and pricing", tone: DocumentMarkerTone.Neutral }]]);
    expect(tab.controller.status.popup).toStrictEqual(new PopupOffer("https://ads.example.com/", null));
    const opener: PaneTab = shownOf(await pages.showAsync(lastOpened()));
    expect(viewOf(opener).profileKey).toBe("workspace-2");
  });

  it("tells the runtime part which of the person's tabs a new one comes from before it opens, from a press and from the address bar's offer", async () => {
    const tab = await openAsync("https://docs.example.com/", "links");
    const held: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    context.answerRequest = async (method, parameters) => {
      if (method === BrowserMethods.openFromPage)
        await held.promise;
      return declared(method, parameters);
    };

    viewOf(tab).emit(new ViewNewWindowEvent("https://login.example.com/", true, null, true, true));
    pages.openPopup(tab, "https://ads.example.com/");
    const before: number = context.opened.length;
    held.resolve();
    await vi.waitFor(() => expect(context.opened).toHaveLength(3));

    expect([before, context.opened.slice(1).map(t => [t.title, t.after, t.activate])])
      .toEqual([1, [["https://login.example.com/", tab.id, false], ["https://ads.example.com/", context.opened[1]?.instance, undefined]]]);
    expect(requestsOf(BrowserMethods.openFromPage)).toEqual(context.opened.slice(1).map(t => ({ instance: t.instance, opener: tab.id, isByPage: true })));
  });

  it("doesn't call a tab the page's own when the person pressed the link it opens", async () => {
    const tab = await openAsync("https://docs.example.com/", "links");

    viewOf(tab).emit(new ViewNewWindowEvent("https://pressed.example.com/", true, null, true, true, true));
    await vi.waitFor(() => expect(context.opened).toHaveLength(2));

    expect(requestsOf(BrowserMethods.openFromPage)).toEqual([{ instance: context.opened[1]?.instance, opener: tab.id }]);
  });

  it("says a page opened from a tab a teammate acts in was refused for the workspace's sites, one from another tab or to an allowed site for its name, and neither for an address the browser never opens", async () => {
    const tab = await openAsync("https://docs.example.com/", "links");
    const texts: (string | null)[] = [];
    for (const [isHeld, url, isUnreachable] of [[true, "https://login.example.com/", false], [false, "https://login.example.com/", false], [true, "https://login.example.com/", true],
      [true, "https://user@login.example/", false]] as const) {
      surface().script(url, { kind: "refuse", isUnreachable });
      context.answerRequest = (method, parameters) => method === BrowserMethods.openFromPage ? Promise.resolve(isHeld) : declared(method, parameters);
      const before: number = context.opened.length;
      viewOf(tab).emit(new ViewNewWindowEvent(url, true, null, false, true));
      await vi.waitFor(() => expect(context.opened).toHaveLength(before + 1));
      const opened: PaneTab = shownOf(await pages.showAsync(lastOpened()));
      place(opened);
      await vi.waitFor(() => expect(opened.controller.status.state).toBe(PaneState.Refused));
      texts.push(`${String(opened.controller.status.refusedOrigin)} ${opened.controller.status.refusalCause}`);
    }

    expect(texts).toEqual(["https://login.example.com Sites", "https://login.example.com Name", "https://login.example.com Name", "https://login.example Address"]);
  });

  it("says a restored tab an agent acted in was refused for the workspace's sites, and one no agent acted in for its name", async () => {
    const restored: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const other: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    const url: string = "https://shop.example.com/";
    surface().script(url, { kind: "refuse" });
    context.emit(BrowserEvents.listedPages, { held: [restored], opened: [], asking: [] });
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance: PageRequest.fromJson(parameters).instance, profileKey: "links", url } }) : declared(method, parameters);
    const causes: string[] = [];

    for (const instance of [restored, other]) {
      const tab: PaneTab = shownOf(await pages.showAsync(instance));
      place(tab);
      await vi.waitFor(() => expect(tab.controller.status.state).toBe(PaneState.Refused));
      causes.push(tab.controller.status.refusalCause);
    }

    expect(causes).toEqual(["Sites", "Name"]);
  });

  it("says nothing of a listed tab's first page that is refused once the person entered an address, which was refused before it", async () => {
    const url: string = "https://shop.example.com/";
    const late: PromiseWithResolvers<WebViewNavigation> = Promise.withResolvers<WebViewNavigation>();
    context.emit(BrowserEvents.listedPages, { held: [RESTORED], opened: [], asking: [] });
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance: RESTORED, profileKey: "links", url } })
      : method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Allowed", origin: "https://new.example" }) : declared(method, parameters);
    const tab: PaneTab = shownOf(await pages.showAsync(RESTORED));
    const first = vi.spyOn(tab.controller, "navigateAsync");
    const asked: string[] = [];
    viewOf(tab).navigateAsync = address => {
      asked.push(address);
      return address === url ? late.promise : Promise.resolve(WebViewValues.refused("https://new.example"));
    };
    place(tab);
    await vi.waitFor(() => expect(asked).toEqual([url]));

    expect(await pages.goToAsync(tab, "new.example")).toBe(EntryAnswer.Refused);
    late.resolve(WebViewValues.refused("https://shop.example.com"));
    await first.mock.results[0]?.value;

    expect(tab.controller.status.refusedOrigin).toBe("https://new.example");
  });

  it("tells the runtime part before the person reloads a tab an agent acted in or opens a link there in a new tab", async () => {
    const tab: PaneTab = await openAsync("https://docs.example.com/", "links");
    await tab.controller.reloadAsync();
    const before: number = requestsOf(BrowserMethods.resumePage).length;
    context.emit(BrowserEvents.listedPages, { held: [tab.id], opened: [], asking: [] });

    await tab.controller.reloadAsync();
    const reloaded: number = requestsOf(BrowserMethods.resumePage).length;
    viewOf(tab).emit(new ViewNewWindowEvent("https://help.example.com/", true, null, false, true, true));
    await vi.waitFor(() => expect(context.opened).toHaveLength(2));

    const methods: readonly string[] = context.requests.map(t => t.method);
    expect([before, reloaded, requestsOf(BrowserMethods.resumePage)]).toEqual([0, 1, [{ instance: tab.id }, { instance: tab.id }]]);
    expect(methods.lastIndexOf(BrowserMethods.resumePage)).toBeLessThan(methods.lastIndexOf(BrowserMethods.openFromPage));
  });

  it("opens nothing from one of the person's tabs when the runtime part doesn't take where it comes from, and says so in that tab", async () => {
    const tab = await openAsync("https://docs.example.com/", "links");
    context.answerRequest = (method, parameters) => method === BrowserMethods.openFromPage ? Promise.reject(new TypeError("Disconnected.")) : declared(method, parameters);

    viewOf(tab).emit(new ViewNewWindowEvent("https://login.example.com/", true, null, false, true));

    await vi.waitFor(() => expect(tab.controller.status.refusedRequest).toBe(RefusedRequest.NewWindow));
    expect([context.opened.length, context.logs.length]).toEqual([1, 1]);
  });

  it("opens one page for each press however many windows the page asks for, and blocks the rest, the person's recent input or not, keeping the latest in the address bar", async () => {
    const tab = await openAsync(null, "workspace-2");
    const other = await openAsync(null, "workspace-2");
    const ask = (view: FakeWebView, address: string, isFromPress: boolean): void => view.emit(new ViewNewWindowEvent(address, true, null, false, isFromPress));

    ask(viewOf(tab), "https://ads.example.com/1", true);
    for (let count = 2; count <= 50; count++)
      ask(viewOf(tab), `https://ads.example.com/${count}`, false);
    ask(viewOf(other), "https://status.example.com/", true);
    viewOf(tab).emit(new ViewNewWindowEvent("https://ads.example.com/late", false, null));

    expect(context.opened.slice(2).map(t => t.title)).toEqual(["https://ads.example.com/1", "https://status.example.com/"]);
    expect([tab.controller.status.popup, other.controller.status.popup]).toStrictEqual([new PopupOffer("https://ads.example.com/late", null), null]);
    ask(viewOf(tab), "https://docs.example.com/next", true);
    expect(context.opened.slice(4).map(t => t.title)).toEqual(["https://docs.example.com/next"]);
  });

  it("opens a tab behind the page at once for each of the person's middle or Ctrl clicks on a link, and blocks the same click's second request and a page's request with no press", async () => {
    const tab = await openAsync(null, "workspace-2");

    viewOf(tab).emit(new ViewNewWindowEvent("https://docs.example.com/a", true, null, true, true));
    viewOf(tab).emit(new ViewNewWindowEvent("https://docs.example.com/b", true, null, true, true));
    viewOf(tab).emit(new ViewNewWindowEvent("https://ads.example.com/second", true, null, true, false));
    const second: PopupOffer | null = tab.controller.status.popup;
    viewOf(tab).emit(new ViewNewWindowEvent("https://ads.example.com/", true, null));

    expect(context.opened.map(t => [t.title, t.activate])).toEqual([["New tab", undefined], ["https://docs.example.com/a", false], ["https://docs.example.com/b", false]]);
    expect([second, tab.controller.status.popup]).toStrictEqual([new PopupOffer("https://ads.example.com/second", null), new PopupOffer("https://ads.example.com/", null)]);
    expect(requestsOf(BrowserMethods.allowTypedAddress), "A press's background tab asked to allow its site.").toEqual([]);
  });

  it("opens every new window a page on a site allowed pop-ups asks for, its subdomains' too, with no press, and blocks a page's on another site", async () => {
    context.settings.set("browser.popupSites", "docs.example.com, *.wiki.example");
    const tab = await openAsync(null, "workspace-2");
    const other = await openAsync(null, "workspace-2");
    loading(viewOf(tab), "https://help.docs.example.com/start", false);
    loading(viewOf(other), "https://example.com/", false);

    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", false, null));
    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/history", false, null, true));
    viewOf(other).emit(new ViewNewWindowEvent("https://ads.example.com/", false, null));

    expect(context.opened.slice(2).map(t => [t.title, t.activate])).toEqual([["https://status.example.com/", undefined], ["https://status.example.com/history", false]]);
    expect([tab.controller.status.popup, other.controller.status.popup]).toStrictEqual([null, new PopupOffer("https://ads.example.com/", null)]);
  });

  it("logs the entries of the sites allowed pop-ups that aren't hosts once for each text, and still allows the rest", async () => {
    context.settings.set("browser.popupSites", "docs example, docs.example.com");
    const tab = await openAsync(null, "workspace-2");
    loading(viewOf(tab), "https://docs.example.com/", false);

    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", false, null));
    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/history", false, null));

    expect([context.opened.slice(1).map(t => t.title), context.logs])
      .toEqual([["https://status.example.com/", "https://status.example.com/history"], ["The sites allowed to open pop-ups ignore the entries that aren't hosts, at 1 in the list."]]);
  });

  it("adds the page's site to the sites allowed pop-ups and opens the blocked pop-up, keeping the sites already there, so the site's next request opens with no press", async () => {
    context.settings.set("browser.popupSites", "wiki.example");
    const tab = await openAsync(null, "workspace-2");
    loading(viewOf(tab), "https://docs.example.com./pricing", false);
    viewOf(tab).emit(new ViewNewWindowEvent("https://ads.example.com/", false, null));

    pages.allowPopups(tab, "https://ads.example.com/");
    await vi.waitFor(() => expect(context.settings.get("browser.popupSites")).toBe("wiki.example, docs.example.com"));
    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", false, null));

    expect([context.opened.slice(1).map(t => t.title), tab.controller.status.popup]).toEqual([["https://ads.example.com/", "https://status.example.com/"], null]);
  });

  it("asks for its own site alone to be allowed pop-ups, so that a list another window changed meanwhile loses nothing", async () => {
    const tab = await openAsync(null, "workspace-2");
    loading(viewOf(tab), "https://docs.example.com/pricing", false);

    pages.allowPopups(tab, "https://ads.example.com/");
    await pages.turnBlockingAsync(tab, false);
    await pages.turnTrackingAsync(tab, true);

    expect(requestsOf(BrowserMethods.listSite)).toEqual([
      { setting: "browser.popupSites", host: "docs.example.com", isListed: true }, { setting: "browser.unblockedSites", host: "docs.example.com", isListed: true },
      { setting: "browser.trackingSites", host: "docs.example.com", isListed: false }
    ]);
  });

  it("opens the blocked pop-up when the site can't be added, logging a refused write and saying so in the tab's notice, and adds nothing for a page that isn't a web page's", async () => {
    const tab = await openAsync(null, "workspace-2");
    const blank = await openAsync(null, "workspace-2");
    loading(viewOf(tab), "https://docs.example.com/", false);
    tab.controller.offerPopup("https://ads.example.com/", null);
    blank.controller.offerPopup("https://more-ads.example.com/", null);
    context.settingFailure = new RangeError("The value is too long.");

    pages.allowPopups(tab, "https://ads.example.com/");
    await vi.waitFor(() => expect(context.logs).toEqual(["The site wasn't added to the sites allowed to open pop-ups: RangeError."]));
    context.settingFailure = null;
    pages.allowPopups(blank, "https://more-ads.example.com/");
    await Promise.resolve();

    expect([context.opened.slice(2).map(t => t.title), context.settings.has("browser.popupSites"), tab.controller.status.popup, blank.controller.status.popup])
      .toEqual([["https://ads.example.com/", "https://more-ads.example.com/"], false, null, null]);
    expect([tab.controller.status.refusedRequest, blank.controller.status.refusedRequest]).toEqual([RefusedRequest.PopupSites, null]);
  });

  it("opens a new window as a page of its own, with its own view, controller and history, and leaves the page that asked as it was, even once that page closes", async () => {
    const tab = await openAsync("https://docs.example.com/", "workspace-2");
    await vi.waitFor(() => expect(tab.controller.status.url).toBe("https://docs.example.com/"));
    const asked: string[] = [...viewOf(tab).calls];

    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", true, "https://docs.example.com", false, true));
    const opened: PaneTab = shownOf(await pages.showAsync(lastOpened()));
    place(opened);
    await vi.waitFor(() => expect(opened.controller.status.url).toBe("https://status.example.com/"));

    expect([opened.id === tab.id, opened.controller === tab.controller, viewOf(opened) === viewOf(tab), viewOf(opened).profileKey])
      .toEqual([false, false, false, "workspace-2"]);
    expect([viewOf(opened).calls, opened.controller.status.canGoBack]).toEqual([["navigate https://status.example.com/"], false]);
    expect([viewOf(tab).calls, tab.controller.status.url, tab.controller.status.canGoBack]).toEqual([asked, "https://docs.example.com/", false]);

    pages.release(tab);

    viewOf(opened).emit(new ViewNewWindowEvent("https://status.example.com/history", true, "https://status.example.com", false, true));

    expect([viewOf(tab).isClosed, viewOf(opened).isClosed, opened.controller.status.url]).toEqual([true, false, "https://status.example.com/"]);
    expect(context.opened.slice(1).map(t => t.title)).toEqual(["https://status.example.com/", "https://status.example.com/history"]);
  });

  it("logs a new window Noldova Desktop refused to open, says so in the tab's notice, and lets the next one a press asks for open", async () => {
    const tab = await openAsync(null, "workspace-2");
    const refusal = vi.spyOn(context, "openDocument").mockImplementationOnce(() => {
      throw new RangeError("The title is too long.");
    });

    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", true, null, false, true));
    expect([tab.controller.status.refusedRequest, tab.controller.status.refusedTarget, tab.controller.status.popup]).toEqual([RefusedRequest.NewWindow, "https://status.example.com/", null]);
    viewOf(tab).emit(new ViewNewWindowEvent("https://docs.example.com/next", true, null, false, true));

    expect([refusal.mock.calls.length, context.logs]).toEqual([2, ["A page's new window didn't open as a page: RangeError."]]);
    expect([context.opened.slice(1).map(t => t.title), tab.controller.status.popup]).toEqual([["https://docs.example.com/next"], null]);
  });

  it("opens an offered pop-up as a page on the tab's workspace and takes the offer away, and nothing for a tab it let go of", async () => {
    const tab = await openAsync(null, "workspace-2");
    tab.controller.offerPopup("https://ads.example.com/", null);

    pages.openPopup(tab, "https://ads.example.com/");
    expect(tab.controller.status.popup).toBeNull();
    pages.release(tab);
    pages.openPopup(tab, "https://other.example.com/");

    expect(context.opened.slice(1).map(t => t.title)).toEqual(["https://ads.example.com/"]);
  });

  it("opens a page that another page asked for after it, after the person's click or from the address bar's offer", async () => {
    const tab = await openAsync("https://docs.example.com/", "workspace-2");
    tab.controller.offerPopup("https://ads.example.com/", null);

    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", true, "https://docs.example.com", false, true));
    pages.openPopup(tab, "https://ads.example.com/");

    expect(context.opened.map(t => [t.title, t.after])).toEqual([
      ["https://docs.example.com/", null], ["https://status.example.com/", tab.id], ["https://ads.example.com/", present(context.opened[1], "second page document").instance]
    ]);
  });

  it("keeps the pages one page asks for in a row in their order, and opens the next right after the asking page once the last has closed", async () => {
    const tab = await openAsync("https://docs.example.com/", "workspace-2");

    pages.openPopup(tab, "https://a.example.com/");
    pages.openPopup(tab, "https://b.example.com/");
    const inRow = context.row;
    const last: PaneTab = shownOf(await pages.showAsync(lastOpened()));
    pages.release(last);
    pages.openPopup(tab, "https://c.example.com/");

    expect([inRow, context.row]).toEqual([
      ["https://docs.example.com/", "https://a.example.com/", "https://b.example.com/"],
      ["https://docs.example.com/", "https://c.example.com/", "https://a.example.com/", "https://b.example.com/"]
    ]);
  });

  it("opens an empty page on a tab's workspace at the end of the row, logs one Noldova Desktop refused to open, and opens none for a tab it let go of", async () => {
    const tab = await openAsync("https://docs.example.com/", "workspace-2");
    await vi.waitFor(() => expect(tab.controller.status.url).toBe("https://docs.example.com/"));
    pages.openPopup(tab, "https://ads.example.com/");

    pages.openNew(tab);
    vi.spyOn(context, "openDocument").mockImplementationOnce(() => {
      throw new RangeError("The title is too long.");
    });
    pages.openNew(tab);
    pages.release(tab);
    pages.openNew(tab);
    const shown: PaneTab = shownOf(await pages.showAsync(lastOpened()));

    expect([context.opened.map(t => [t.title, t.after]), context.logs, viewOf(shown).profileKey]).toEqual([
      [["https://docs.example.com/", null], ["https://ads.example.com/", tab.id], ["New tab", null]], ["The new page didn't open: RangeError."], "workspace-2"
    ]);
  });

  it("clears for the tab's workspace or the person's own tabs, and for no tab it let go of", async () => {
    const tab = await openAsync(null, "workspace-2");
    const own = await openAsync(null, "links");
    const kinds: readonly (boolean | undefined)[] = [pages.clearingFor(tab)?.isOwn, pages.clearingFor(own)?.isOwn];
    await pages.clearingFor(tab)?.clearAsync([ClearingChoice.SiteData], HistoryRange.All);
    pages.release(tab);

    expect([kinds, pages.clearingFor(tab)]).toEqual([[false, true], null]);
    expect(requestsOf(BrowserMethods.clearBrowsingData)).toEqual([{ profileKey: "workspace-2", part: "SiteData", since: null }]);
  });

  it("closes a released tab's view and stops following it, and forgets its record once, as the person's close says", async () => {
    const tab = await openAsync();
    const other = await openAsync(null, "workspace-2");
    loading(viewOf(tab), "https://docs.example.com/", true, "Docs");

    pages.release(tab);
    pages.release(tab);
    loading(viewOf(tab), "https://docs.example.com/", false, "Plans and pricing");
    context.closeByPerson(tab.id);
    expect(pages.clearingFor(other)).not.toBeNull();

    expect([viewOf(tab).calls, context.working, context.titles.filter(t => Object.isUndefined(t.update.image)).length]).toEqual([["close"], [], 1]);
    expect(requestsOf(BrowserMethods.forgetPage)).toEqual([{ instance: tab.id, title: "" }]);
  });

  it("keeps the record of a tab released as the part deactivates, so the window restores it", async () => {
    const tab = await openAsync();
    const other = await openAsync(null, "workspace-2");

    pages.release(tab);
    pages.close();
    expect(pages.clearingFor(other)).not.toBeNull();

    expect(requestsOf(BrowserMethods.forgetPage)).toEqual([]);
  });

  describe("allowSiteAsync", () => {
    const origin: string = "https://sso.company.example";
    let answer: Promise<JsonValue>;

    beforeEach(() => {
      answer = Promise.resolve({ kind: "Allowed", origin });
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? answer : declared(method, parameters);
    });

    it("allows the site in the tab's workspace, as a typed address, takes the notice away and leaves the tab where it is", async () => {
      const tab = await openAsync(null, "workspace-2");
      tab.controller.refuseRequest(RefusedRequest.PopupSite, origin);
      const calls = [...viewOf(tab).calls];

      await pages.allowSiteAsync(tab, origin);

      expect(requestsOf(BrowserMethods.allowTypedAddress)).toEqual([{ profileKey: "workspace-2", url: origin }]);
      expect([tab.controller.status.refusedRequest, tab.controller.status.refusedAddress, viewOf(tab).calls]).toEqual([null, null, calls]);
    });

    it("keeps the notice until the site is allowed", async () => {
      const tab = await openAsync();
      const waiting = Promise.withResolvers<JsonValue>();
      answer = waiting.promise;
      tab.controller.refuseRequest(RefusedRequest.PopupSite, origin);

      const allowing = pages.allowSiteAsync(tab, origin);
      const before = tab.controller.status.refusedRequest;
      waiting.resolve({ kind: "Allowed", origin });
      await allowing;

      expect([before, tab.controller.status.refusedRequest]).toEqual([RefusedRequest.PopupSite, null]);
    });

    it("leaves a notice alone that came meanwhile, one of the same site too, whether the site was allowed, refused or neither", async () => {
      const failure: Error = new Error("The runtime part is gone.");
      const seen: (string | null)[][] = [];
      const expected: (string | null)[][] = [];
      for (const [next, back] of [["https://other.example", null], ["https://other.example", origin], [null, origin]] as const)
        for (const end of [{ kind: "Allowed", origin }, { kind: "Refused", reason: "NeverAllowed" }, failure]) {
          const tab = await openAsync();
          const waiting = Promise.withResolvers<JsonValue>();
          answer = waiting.promise;
          tab.controller.refuseRequest(RefusedRequest.PopupSite, origin);
          const allowing = pages.allowSiteAsync(tab, origin).catch((error: unknown) => expect(error).toBe(failure));
          if (Object.isNull(next))
            tab.controller.dismissRequest();
          else
            tab.controller.refuseRequest(RefusedRequest.PopupSite, next);
          if (!Object.isNull(back))
            tab.controller.refuseRequest(RefusedRequest.PopupSite, back);
          if (end instanceof Error)
            waiting.reject(end);
          else
            waiting.resolve(end);
          await allowing;
          seen.push([tab.controller.status.refusedRequest, tab.controller.status.refusedTarget, tab.controller.status.refusedAddress]);
          expected.push([RefusedRequest.PopupSite, back ?? next, null]);
        }

      expect(seen).toEqual(expected);
    });

    it("takes the pressed notice away though the page's title changed meanwhile", async () => {
      const tab = await openAsync();
      const waiting = Promise.withResolvers<JsonValue>();
      answer = waiting.promise;
      const { url } = tab.controller.status;
      tab.controller.refuseRequest(RefusedRequest.PopupSite, origin);

      const allowing = pages.allowSiteAsync(tab, origin);
      viewOf(tab).emit(new ViewStateEvent(url, "Another title", false, false, false));
      const before = [tab.controller.status.title, tab.controller.status.refusedRequest];
      waiting.resolve({ kind: "Allowed", origin });
      await allowing;

      expect([before, tab.controller.status.refusedRequest]).toEqual([["Another title", RefusedRequest.PopupSite], null]);
    });

    it("says in the tab's notice why the runtime part refused the site", async () => {
      const tab = await openAsync();
      tab.controller.refuseRequest(RefusedRequest.PopupSite, origin);
      answer = Promise.resolve({ kind: "Refused", reason: "NeverAllowed" });

      await pages.allowSiteAsync(tab, origin);

      expect(tab.controller.status.refusedAddress).toBe(AddressRefusal.NeverAllowed);
    });

    it("says in the tab's notice that the site wasn't allowed when the runtime part fails, and passes the failure on", async () => {
      const tab = await openAsync();
      tab.controller.refuseRequest(RefusedRequest.PopupSite, origin);
      const failure: Error = new Error("The runtime part is gone.");
      answer = Promise.reject(failure);

      await expect(pages.allowSiteAsync(tab, origin)).rejects.toBe(failure);

      expect(tab.controller.status.refusedAddress).toBe(AddressRefusal.Failed);
    });

    it("asks for nothing for a tab that is gone", async () => {
      const tab = await openAsync();
      pages.release(tab);

      await pages.allowSiteAsync(tab, origin);

      expect(requestsOf(BrowserMethods.allowTypedAddress)).toEqual([]);
    });
  });

  describe("goToAsync", () => {
    let answer: JsonValue;

    beforeEach(() => {
      answer = { kind: "Allowed", origin: "https://example.com" };
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress || method === BrowserMethods.passTypedRedirect ? Promise.resolve(answer) : declared(method, parameters);
    });

    function typedAddresses(): JsonValue[] {
      return requestsOf(BrowserMethods.allowTypedAddress);
    }

    function passed(): string[] {
      return requestsOf(BrowserMethods.passTypedRedirect).map(redirectUrlOf);
    }

    function joinsAndEnds(): string[] {
      return context.requests.filter(t => t.method === BrowserMethods.allowTypedAddress || t.method === BrowserMethods.endTypedRedirects)
        .map(t => t.method === BrowserMethods.endTypedRedirects ? "end" : typedUrlOf(t.parameters));
    }

    it("allows the typed address in the page's workspace, then goes there in that tab", async () => {
      const first = await openAsync();
      const second = await openAsync();

      expect(await pages.goToAsync(first, "  example.com/docs ")).toBe(EntryAnswer.Gone);
      expect(typedAddresses()).toEqual([{ profileKey: "workspace-1", url: "https://example.com/docs", instance: first.id }]);
      expect([viewOf(first).calls, viewOf(second).calls]).toEqual([["navigate https://example.com/docs"], []]);
      expect(first.controller.status.url).toBe("https://example.com/docs");
    });

    it("reads a typed address without a scheme with the scheme of the single site the setting Sites on this computer or network names there", async () => {
      context.settings.set("browser.localSites", "https://192.168.1.5:8006, http://127.0.0.1:4173");
      const tab = await openAsync();

      await pages.goToAsync(tab, "192.168.1.5:8006");

      expect(typedAddresses()).toEqual([{ profileKey: "workspace-1", url: "https://192.168.1.5:8006/", instance: tab.id }]);
    });

    it("answers that Noldova Desktop refused when it refuses the typed address's navigation, which the pane shows as refused", async () => {
      surface().script("https://example.com/docs", { kind: "refuse" });
      const tab = await openAsync();

      expect(await pages.goToAsync(tab, "example.com/docs")).toBe(EntryAnswer.Refused);
      expect([viewOf(tab).calls, tab.controller.status.state, tab.controller.status.refusedOrigin]).toEqual([["navigate https://example.com/docs"], PaneState.Refused, "https://example.com"]);
    });

    it("follows the typed address's redirects for that load only, judging each one's address as a typed one, and only the page it lands on joins", async () => {
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      surface().script("https://www.example.com/", { kind: "redirect", to: "https://consent.example.net/", title: "", isRefused: true });
      surface().script("https://consent.example.net/", { kind: "load", title: "Consent" });
      const tab = await openAsync();

      expect(await pages.goToAsync(tab, "example.com")).toBe(EntryAnswer.Gone);
      await vi.waitFor(() => expect(joinsAndEnds()).toEqual(["https://example.com/", "https://consent.example.net/", "end"]));

      expect(requestsOf(BrowserMethods.passTypedRedirect)).toEqual(["https://www.example.com/", "https://consent.example.net/"].map(url => ({ instance: tab.id, profileKey: "workspace-1", url })));
      expect([typedAddresses().at(-1), requestsOf(BrowserMethods.endTypedRedirects)]).toEqual([{ profileKey: "workspace-1", url: "https://consent.example.net/" }, [{ instance: tab.id }]]);
      expect(viewOf(tab).calls).toEqual(["navigate https://example.com/", "navigate https://www.example.com/", "navigate https://consent.example.net/"]);
      expect([tab.controller.status.state, tab.controller.status.title, tab.controller.status.refusedOrigin, tab.controller.status.failureReason]).toEqual([PaneState.Loaded, "Consent", null, null]);
    });

    it("keeps the tab's working mark while the runtime part judges a redirect, also where the page before still loaded, and takes it once the person stops", async () => {
      const judged = Promise.withResolvers<JsonValue>();
      context.answerRequest = (method, parameters) => method === BrowserMethods.passTypedRedirect ? judged.promise : method === BrowserMethods.allowTypedAddress ? Promise.resolve(answer) : declared(method, parameters);
      surface().script("https://example.com/", { kind: "unheard" });
      const tab = await openAsync();
      const tell = (isLoading: boolean): void => viewOf(tab).emit(new ViewStateEvent("https://docs.example.com/", "", isLoading, false, false));
      tell(true);

      await pages.goToAsync(tab, "example.com");
      viewOf(tab).emit(new ViewRefusalEvent("https://www.example.com/", "https://www.example.com", true));
      tell(false);
      const waiting: readonly unknown[] = [context.working, tab.controller.isGoingOn];
      await tab.controller.stopAsync();

      expect([waiting, context.working, tab.controller.isGoingOn]).toEqual([[[tab.id], true], [], false]);
    });

    it("doesn't leave a new tab empty while it follows its first address's redirect", async () => {
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      const tab = await openAsync();
      const states: PaneState[] = [];
      tab.controller.onChange(t => states.push(t.state));

      await pages.goToAsync(tab, "example.com");
      await vi.waitFor(() => expect(tab.controller.status.url).toBe("https://www.example.com/"));

      expect(states).not.toContain(PaneState.Empty);
      expect(states.filter(t => t === PaneState.Loading).length).toBeGreaterThan(0);
    });

    it.each([["before", false], ["after", true]])("follows the typed address's redirect where each navigation is answered before the view tells of its load, and the first load ends %s the next one starts", async (_when, isLate) => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const first: string = "https://example.com/";
      const second: string = "https://www.example.com/";
      for (const url of [first, second])
        surface().script(url, { kind: "unheard" });
      const tab = await openAsync("https://docs.example.com/");
      await vi.advanceTimersByTimeAsync(0);
      const tell = (address: string, isLoading: boolean): void => viewOf(tab).emit(new ViewStateEvent(address, "", isLoading, false, false));

      await pages.goToAsync(tab, "example.com");
      tell("https://docs.example.com/", true);
      viewOf(tab).emit(new ViewRefusalEvent(second, new URL(second).origin, true));
      if (!isLate)
        tell("https://docs.example.com/", false);
      await vi.advanceTimersByTimeAsync(0);
      if (isLate)
        tell("https://docs.example.com/", false);
      const waiting: readonly unknown[] = [viewOf(tab).calls.at(-1), joinsAndEnds(), tab.controller.status.refusedOrigin, tab.controller.loadingAddress];
      tell("https://docs.example.com/", true);
      tell(second, true);
      tell(second, false);

      await vi.advanceTimersByTimeAsync(0);

      expect([waiting, joinsAndEnds(), tab.controller.loadingAddress]).toEqual([[`navigate ${second}`, [first], null, first], [first, second, "end"], null]);
    });

    it("shows the not-allowed page for a redirect the runtime part refuses, never the cancelled request's failure, and the hop it followed joins nothing", async () => {
      context.answerRequest = (method, parameters) => method !== BrowserMethods.allowTypedAddress && method !== BrowserMethods.passTypedRedirect ? declared(method, parameters)
        : Promise.resolve((method === BrowserMethods.allowTypedAddress ? typedUrlOf(parameters) : redirectUrlOf(parameters)) === "http://192.168.1.1/" ? { kind: "Refused", reason: "Local" } : answer);
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      surface().script("https://www.example.com/", { kind: "redirect", to: "http://192.168.1.1/", title: "", isRefused: true });
      const tab = await openAsync();

      await pages.goToAsync(tab, "example.com");
      await vi.waitFor(() => expect(joinsAndEnds()).toEqual(["https://example.com/", "end"]));

      expect([passed(), viewOf(tab).calls]).toEqual([["https://www.example.com/", "http://192.168.1.1/"], ["navigate https://example.com/", "navigate https://www.example.com/"]]);
      expect([tab.controller.status.state, tab.controller.status.refusedOrigin, tab.controller.status.failureReason]).toEqual([PaneState.Refused, "http://192.168.1.1", null]);
    });

    it("shows the not-allowed page, logs the failure's kind and ends the view's redirects when judging a redirect fails", async () => {
      context.answerRequest = (method, parameters) => method === BrowserMethods.passTypedRedirect ? Promise.reject(new RangeError("The runtime part is gone."))
        : method === BrowserMethods.allowTypedAddress ? Promise.resolve(answer) : declared(method, parameters);
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      const tab = await openAsync();

      await pages.goToAsync(tab, "example.com");
      await vi.waitFor(() => expect([context.logs, joinsAndEnds()]).toEqual([["A typed address's redirect to another site wasn't followed: RangeError."], ["https://example.com/", "end"]]));

      expect([viewOf(tab).calls, tab.controller.status.state, tab.controller.status.refusedOrigin]).toEqual([["navigate https://example.com/"], PaneState.Refused, "https://www.example.com"]);
    });

    it("logs the failure's kind when the landed page can't join or the view's redirects can't end", async () => {
      context.answerRequest = (method, parameters) => method === BrowserMethods.endTypedRedirects || (method === BrowserMethods.allowTypedAddress && typedUrlOf(parameters) === "https://www.example.com/")
        ? Promise.reject(new RangeError("The runtime part is gone."))
        : method === BrowserMethods.allowTypedAddress || method === BrowserMethods.passTypedRedirect ? Promise.resolve(answer) : declared(method, parameters);
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      const tab = await openAsync();

      await pages.goToAsync(tab, "example.com");
      await vi.waitFor(() => expect(context.logs).toEqual(["A typed address's redirects weren't ended: RangeError.", "A typed address's redirects weren't ended: RangeError."]));

      expect([joinsAndEnds(), tab.controller.status.url]).toEqual([["https://example.com/", "https://www.example.com/", "end"], "https://www.example.com/"]);
    });

    it("follows ten redirects to other origins at most, and the next one's refusal stands, with none of them joining", async () => {
      for (let i = 0; i <= 10; i++)
        surface().script(`https://r${String(i)}.example/`, { kind: "redirect", to: `https://r${String(i + 1)}.example/`, title: "", isRefused: true });
      const tab = await openAsync();

      await pages.goToAsync(tab, "r0.example");
      await vi.waitFor(() => expect(joinsAndEnds()).toEqual(["https://r0.example/", "end"]));

      expect([passed().length, viewOf(tab).calls.length, tab.controller.status.state, tab.controller.status.refusedOrigin]).toEqual([10, 11, PaneState.Refused, "https://r11.example"]);
    });

    it("leaves the refusal of a redirect that isn't the typed address's own: the page's later loads, and a page a teammate acts on", async () => {
      surface().script("https://old.example/", { kind: "redirect", to: "https://new.example/", title: "", isRefused: true });
      const tab = await openAsync();
      await pages.goToAsync(tab, "example.com");

      await viewOf(tab).navigateAsync("https://old.example/");
      expect([typedAddresses().map(typedUrlOf), tab.controller.status.refusedOrigin]).toEqual([["https://example.com/"], "https://new.example"]);
      context.emit(BrowserEvents.pageActivity, { instance: tab.id, activity: "call-1", agentName: "Builder", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      await pages.goToAsync(tab, "example.com");

      expect([typedAddresses().map(typedUrlOf), passed(), viewOf(tab).calls.at(-1), tab.controller.status.refusedOrigin])
        .toEqual([["https://example.com/", "https://example.com/"], [], "navigate https://example.com/", "https://www.example.com"]);
    });

    it("shows a typed address while it loads, and none a link the person pressed leads to", async () => {
      for (const url of ["https://example.com/", "https://other.example/docs"])
        surface().script(url, { kind: "awaited" });
      const [typed, pressed] = [await openAsync(), await openAsync()];

      await pages.goToAsync(typed, "example.com");
      viewOf(pressed).emit(new ViewRefusalEvent("https://other.example/docs", "https://other.example", false, true));
      await vi.waitFor(() => expect(viewOf(pressed).calls).toEqual(["navigate https://other.example/docs"]));

      expect([typed.controller.loadingAddress, pressed.controller.loadingAddress]).toEqual(["https://example.com/", null]);
    });

    it("goes to the address of a refused navigation the person's own click on a link started as a typed one, so its site joins, and shows a script's refusal", async () => {
      const tab = await openAsync();

      viewOf(tab).emit(new ViewRefusalEvent("https://other.example/docs", "https://other.example", false, true));
      await vi.waitFor(() => expect([viewOf(tab).calls, tab.controller.status.url]).toEqual([["navigate https://other.example/docs"], "https://other.example/docs"]));
      viewOf(tab).emit(new ViewRefusalEvent("https://ads.example/", "https://ads.example", false));

      expect([typedAddresses(), viewOf(tab).calls.length, tab.controller.status.state, tab.controller.status.refusedOrigin])
        .toEqual([[{ profileKey: "workspace-1", url: "https://other.example/docs", instance: tab.id, isPressed: true }], 1, PaneState.Refused, "https://ads.example"]);
    });

    it("logs the failure's kind when the person's click on a link to a site not allowed can't be followed, and goes nowhere", async () => {
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.reject("The database is closed.") : declared(method, parameters);
      const tab = await openAsync();

      viewOf(tab).emit(new ViewRefusalEvent("https://other.example/docs", "https://other.example", false, true));

      await vi.waitFor(() => expect(context.logs).toEqual(["The person's click on a link to another site wasn't followed: string."]));
      expect(viewOf(tab).calls).toEqual([]);
    });

    it("allows the address of each of the person's middle or Ctrl clicks on a link in the page's workspace, then opens its tab behind the page, in the order of the clicks", async () => {
      let release: () => void = () => undefined;
      const held: Promise<void> = new Promise<void>(resolve => {
        release = resolve;
      });
      context.answerRequest = async (method, parameters) => {
        if (method !== BrowserMethods.allowTypedAddress)
          return declared(method, parameters);
        if (typedUrlOf(parameters) === "https://one.example/")
          await held;
        return answer;
      };
      const tab = await openAsync(null, "workspace-2");

      viewOf(tab).emit(new ViewNewWindowEvent("https://one.example/", true, null, true, true, true));
      viewOf(tab).emit(new ViewNewWindowEvent("https://two.example/", true, null, true, true, true));
      await vi.waitFor(() => expect(typedAddresses().map(typedUrlOf)).toEqual(["https://one.example/"]));
      const before: number = context.opened.length;
      release();

      await vi.waitFor(() => expect(context.opened.slice(1).map(t => [t.title, t.activate])).toEqual([["https://one.example/", false], ["https://two.example/", false]]));
      expect([before, typedAddresses().map(t => TypedAddressRequest.fromJson(t).profileKey)]).toEqual([1, ["workspace-2", "workspace-2"]]);
    });

    it("logs the failure's kind when the site of a link the person opened in a new tab can't join, and opens its tab all the same", async () => {
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.reject("The database is closed.") : declared(method, parameters);
      const tab = await openAsync();

      viewOf(tab).emit(new ViewNewWindowEvent("https://one.example/", true, null, false, true, true));

      await vi.waitFor(() => expect(context.opened.slice(1).map(t => t.title)).toEqual(["https://one.example/"]));
      expect(context.logs).toEqual(["The site of a link the person opened in a new tab didn't join the workspace: string."]);
    });

    it("joins no page a teammate acts on by the time the typed load lands, and ends the redirects its view followed", async () => {
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      surface().script("https://www.example.com/", { kind: "pending" });
      const tab = await openAsync();

      await pages.goToAsync(tab, "example.com");
      await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://example.com/", "navigate https://www.example.com/"]));
      context.emit(BrowserEvents.pageActivity, { instance: tab.id, activity: "call-1", agentName: "Builder", action: "Reading", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false });
      await viewOf(tab).stopAsync();
      await vi.waitFor(() => expect(joinsAndEnds()).toEqual(["https://example.com/", "end"]));

      expect([tab.controller.status.state, tab.controller.status.url]).toEqual([PaneState.Loaded, "https://www.example.com/"]);
    });

    it("joins the page a teammate only keeps control of between its calls, once the typed load lands, and ends the redirects its view followed", async () => {
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      surface().script("https://www.example.com/", { kind: "pending" });
      const tab = await openAsync();

      await pages.goToAsync(tab, "example.com");
      await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://example.com/", "navigate https://www.example.com/"]));
      context.emit(BrowserEvents.pageActivity, { instance: tab.id, activity: "control-1", agentName: "Builder", action: "Reading", state: "Idle", box: null, point: null, refusal: null, isHandedOver: false });
      await viewOf(tab).stopAsync();
      await vi.waitFor(() => expect(joinsAndEnds()).toEqual(["https://example.com/", "https://www.example.com/", "end"]));

      expect([present(pages.activities().get(tab.id), "activity of the page").state, tab.controller.status.url]).toEqual(["Idle", "https://www.example.com/"]);
    });

    it("follows the redirects of a load typed on a page a teammate keeps control of between its calls, and joins the page once the load lands", async () => {
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      surface().script("https://www.example.com/", { kind: "pending" });
      const tab = await openAsync();
      context.emit(BrowserEvents.pageActivity, { instance: tab.id, activity: "control-1", agentName: "Builder", action: "Reading", state: "Idle", box: null, point: null, refusal: null, isHandedOver: false });

      await pages.goToAsync(tab, "example.com");
      await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://example.com/", "navigate https://www.example.com/"]));
      await viewOf(tab).stopAsync();
      await vi.waitFor(() => expect(joinsAndEnds()).toEqual(["https://example.com/", "https://www.example.com/", "end"]));

      expect([passed(), present(pages.activities().get(tab.id), "activity of the page").state, tab.controller.status.url])
        .toEqual([["https://www.example.com/"], "Idle", "https://www.example.com/"]);
    });

    it("follows no redirect and joins nothing once a teammate's call starts on the page during its typed load, even after the call ended", async () => {
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      surface().script("https://www.example.com/", { kind: "pending" });
      surface().script("https://login.example.org/", { kind: "load", title: "Signed in" });
      const tab = await openAsync();
      const activity: JsonObject = { instance: tab.id, activity: "call-1", agentName: "Builder", action: "Clicking", box: null, point: null, refusal: null, isHandedOver: false };

      await pages.goToAsync(tab, "example.com");
      await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://example.com/", "navigate https://www.example.com/"]));
      context.emit(BrowserEvents.pageActivity, { ...activity, state: "Acting" });
      context.emit(BrowserEvents.pageActivity, { ...activity, state: "Ended" });
      expect([pages.activities().has(tab.id), joinsAndEnds()]).toEqual([false, ["https://example.com/"]]);
      surface().script("https://www.example.com/", { kind: "redirect", to: "https://login.example.org/", title: "", isRefused: true });
      await viewOf(tab).navigateAsync("https://www.example.com/");
      await vi.waitFor(() => expect(joinsAndEnds()).toEqual(["https://example.com/", "end"]));

      expect([passed(), viewOf(tab).calls.at(-1), tab.controller.status.state, tab.controller.status.refusedOrigin])
        .toEqual([["https://www.example.com/"], "navigate https://www.example.com/", PaneState.Refused, "https://login.example.org"]);
    });

    it("follows no redirect whose address the runtime part judges after the person entered another one, and ends it once that load ended", async () => {
      const judged = Promise.withResolvers<JsonValue>();
      context.answerRequest = (method, parameters) => method === BrowserMethods.passTypedRedirect && redirectUrlOf(parameters) === "https://www.example.com/" ? judged.promise
        : method === BrowserMethods.allowTypedAddress ? Promise.resolve(answer) : declared(method, parameters);
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      const tab = await openAsync();

      await pages.goToAsync(tab, "example.com");
      await pages.goToAsync(tab, "example.org");
      judged.resolve(answer);
      await vi.waitFor(() => expect(joinsAndEnds()).toEqual(["https://example.com/", "https://example.org/", "https://example.org/", "end"]));

      expect([viewOf(tab).calls, tab.controller.status.url]).toEqual([["navigate https://example.com/", "navigate https://example.org/"], "https://example.org/"]);
    });

    describe("a redirect the runtime part still judges", () => {
      const page: string = "https://docs.example.com/";
      const second: string = "https://www.example.com/";
      let judged: PromiseWithResolvers<JsonValue>;
      let allowed: PromiseWithResolvers<JsonValue>;

      beforeEach(() => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        judged = Promise.withResolvers<JsonValue>();
        allowed = Promise.withResolvers<JsonValue>();
        context.answerRequest = (method, parameters) => method === BrowserMethods.passTypedRedirect ? judged.promise
          : method !== BrowserMethods.allowTypedAddress ? declared(method, parameters)
            : typedUrlOf(parameters) === "https://example.org/" ? allowed.promise : Promise.resolve(answer);
        surface().script("https://example.com/", { kind: "awaited" });
      });

      async function leadAsync(): Promise<PaneTab> {
        const tab: PaneTab = await openAsync(page);
        await vi.advanceTimersByTimeAsync(0);
        await pages.goToAsync(tab, "example.com");
        viewOf(tab).emit(new ViewRefusalEvent(second, new URL(second).origin, true));
        await vi.advanceTimersByTimeAsync(0);
        expect([passed(), tab.controller.status.state, tab.controller.loadingAddress]).toEqual([[second], PaneState.Loading, "https://example.com/"]);
        return tab;
      }

      const answers: readonly [string, () => void][] = [
        ["allows", () => judged.resolve(answer)],
        ["refuses", () => judged.resolve({ kind: "Refused", reason: "Local" })],
        ["fails to judge", () => judged.reject(new RangeError("The runtime part is gone."))]
      ];

      it.each(answers)("goes nowhere and refuses nothing once the person pressed Stop, when the runtime part %s it", async (_name, settle) => {
        const tab: PaneTab = await leadAsync();

        pages.leaveEntry(tab);
        await tab.controller.stopAsync();
        settle();
        await vi.advanceTimersByTimeAsync(0);

        expect([viewOf(tab).calls.at(-1), tab.controller.status.state, tab.controller.status.url, tab.controller.status.refusedOrigin, tab.controller.loadingAddress])
          .toEqual(["stop", PaneState.Loaded, page, null, null]);
        expect(joinsAndEnds()).toEqual(["https://example.com/", "end"]);
      });

      it.each(answers)("goes nowhere and refuses nothing once another navigation began, when the runtime part %s it", async (_name, settle) => {
        const tab: PaneTab = await leadAsync();

        await tab.controller.reloadAsync();
        settle();
        await vi.advanceTimersByTimeAsync(0);

        expect([viewOf(tab).calls.at(-1), tab.controller.status.url, tab.controller.status.refusedOrigin, tab.controller.loadingAddress]).toEqual(["reload", page, null, null]);
        expect(joinsAndEnds()).toEqual(["https://example.com/", "end"]);
      });

      it.each(answers)("keeps the page of a link the person pressed meanwhile and refuses nothing, when the runtime part %s it", async (_name, settle) => {
        const tab: PaneTab = await leadAsync();
        const view: FakeWebView = viewOf(tab);
        const link: string = "https://link.example/";

        view.emitOther(WebViewEventKind.LinkPressed, { address: link });
        const atPress: string | null = tab.controller.loadingAddress;
        loading(view, link, true);
        loading(view, link, false);
        settle();
        await vi.advanceTimersByTimeAsync(0);

        expect([atPress, view.calls.at(-1), tab.controller.status.state, tab.controller.status.url, tab.controller.status.refusedOrigin, tab.controller.loadingAddress])
          .toEqual([null, "navigate https://example.com/", PaneState.Loaded, link, null, null]);
        expect(joinsAndEnds()).toEqual(["https://example.com/", "end"]);
      });

      it.each(answers)("leaves a newer entry that waits for its own answer as it is, when the runtime part %s it", async (_name, settle) => {
        const tab: PaneTab = await leadAsync();

        const going: Promise<EntryAnswer> = pages.goToAsync(tab, "example.org");
        settle();
        await vi.advanceTimersByTimeAsync(0);
        const waiting: readonly unknown[] = [viewOf(tab).calls.at(-1), tab.controller.status.refusedOrigin, tab.controller.loadingAddress];
        allowed.resolve(answer);

        expect([await going, waiting]).toEqual([EntryAnswer.Gone, ["navigate https://example.com/", null, null]]);
        expect([viewOf(tab).calls.at(-1), tab.controller.status.url]).toEqual(["navigate https://example.org/", "https://example.org/"]);
      });

      it.each(answers)("says the page's own address again once a teammate's read begins, when the runtime part %s it", async (_name, settle) => {
        const tab: PaneTab = await leadAsync();

        context.emit(BrowserEvents.pageActivity, { instance: tab.id, activity: "call-1", agentName: "Builder", action: "Reading", box: null, point: null, refusal: null, isHandedOver: false, state: "Acting" });
        const atRead: string | null = tab.controller.loadingAddress;
        viewOf(tab).emit(new ViewStateEvent(page, "", false, false, false));
        settle();
        await vi.advanceTimersByTimeAsync(0);

        expect([atRead, tab.controller.loadingAddress, tab.controller.status.state, tab.controller.status.url, viewOf(tab).calls.at(-1)])
          .toEqual([null, null, PaneState.Loaded, page, "navigate https://example.com/"]);
      });
    });

    it("logs a redirect whose judging fails after the person entered another address, and leaves that address's page as it is", async () => {
      const judged = Promise.withResolvers<JsonValue>();
      context.answerRequest = (method, parameters) => method === BrowserMethods.passTypedRedirect && redirectUrlOf(parameters) === "https://www.example.com/" ? judged.promise
        : method === BrowserMethods.allowTypedAddress ? Promise.resolve(answer) : declared(method, parameters);
      surface().script("https://example.com/", { kind: "redirect", to: "https://www.example.com/", title: "", isRefused: true });
      const tab = await openAsync();

      await pages.goToAsync(tab, "example.com");
      await pages.goToAsync(tab, "example.org");
      judged.reject(new RangeError("The runtime part is gone."));
      await vi.waitFor(() => expect([context.logs, joinsAndEnds()])
        .toEqual([["A typed address's redirect to another site wasn't followed: RangeError."], ["https://example.com/", "https://example.org/", "https://example.org/", "end"]]));

      expect([tab.controller.status.state, tab.controller.status.url]).toEqual([PaneState.Loaded, "https://example.org/"]);
    });

    it("ends the typed address's redirects once a load still going when the bridge answered ends", async () => {
      surface().script("https://example.com/", { kind: "pending" });
      surface().script("https://old.example/", { kind: "redirect", to: "https://new.example/", title: "", isRefused: true });
      const tab = await openAsync();

      await pages.goToAsync(tab, "example.com");
      expect(tab.controller.status.state).toBe(PaneState.Loading);
      await viewOf(tab).stopAsync();
      await viewOf(tab).navigateAsync("https://old.example/");

      expect([typedAddresses().map(typedUrlOf), passed(), tab.controller.status.state, tab.controller.status.refusedOrigin]).toEqual([["https://example.com/"], [], PaneState.Refused, "https://new.example"]);
    });

    it("loads nothing and asks nothing for text that isn't a web address, and the tab says why", async () => {
      const tab = await openAsync();

      await pages.goToAsync(tab, "release notes");
      expect(tab.controller.status.refusedAddress).toBe("NotAnAddress");
      await pages.goToAsync(tab, "file:///etc/hosts");

      expect([typedAddresses(), viewOf(tab).calls, tab.controller.status.refusedAddress]).toEqual([[], [], "NotWeb"]);
    });

    it("loads nothing when the runtime part refuses the address, and the tab says why", async () => {
      const tab = await openAsync();
      answer = { kind: "Refused", reason: "Local" };

      expect(await pages.goToAsync(tab, "localhost:3000")).toBe(EntryAnswer.Stayed);
      expect(typedAddresses()).toEqual([{ profileKey: "workspace-1", url: "http://localhost:3000/", instance: tab.id }]);
      expect([viewOf(tab).calls, tab.controller.status.state, tab.controller.status.refusedAddress]).toEqual([[], PaneState.Empty, "Local"]);
    });

    it("shows the runtime part's refusal of a typed address in place of a failed load's state, and keeps that state for text that isn't an address", async () => {
      surface().script("https://down.example/", { kind: "fail", code: -105, description: "ERR_NAME_NOT_RESOLVED" });
      const tab = await openAsync();
      await pages.goToAsync(tab, "down.example");
      await pages.goToAsync(tab, "release notes");
      expect([tab.controller.status.state, tab.controller.status.refusedAddress]).toEqual([PaneState.Failed, "NotAnAddress"]);
      answer = { kind: "Refused", reason: "Local" };

      expect(await pages.goToAsync(tab, "http://192.168.1.1:8080/admin")).toBe(EntryAnswer.Stayed);
      expect([tab.controller.status.state, tab.controller.status.refusedOrigin, tab.controller.status.refusedAddress, tab.controller.status.failureReason, tab.controller.status.url])
        .toEqual([PaneState.Refused, "http://192.168.1.1:8080", "Local", null, "https://down.example/"]);
    });

    it("says so and rejects when the runtime part's answer isn't one, and loads nothing", async () => {
      const tab = await openAsync();
      answer = { kind: "Refused", reason: "unknown" };

      await expect(pages.goToAsync(tab, "example.com")).rejects.toThrow(TypedAddressAnswerMalformedException);

      expect([viewOf(tab).calls, tab.controller.status.refusedAddress]).toEqual([[], AddressRefusal.Failed]);
    });

    it("does nothing for a tab it let go of or one without a view", async () => {
      const tab = await openAsync();
      pages.release(tab);
      surface().refuseNextOpen(new Error("The window has no pane."));
      const unavailable = await openAsync();

      await pages.goToAsync(tab, "example.com");
      await pages.goToAsync(unavailable, "example.com");

      expect([typedAddresses(), viewOf(tab).calls, unavailable.controller.status]).toEqual([[], ["close"], PaneStatus.unavailable]);
    });

    it("goes nowhere when the tab goes while the runtime part answers", async () => {
      const { promise, resolve } = Promise.withResolvers<JsonValue>();
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? promise : declared(method, parameters);
      const tab = await openAsync();

      const going = pages.goToAsync(tab, "example.com");
      pages.release(tab);
      resolve({ kind: "Allowed", origin: "https://example.com" });

      expect(await going).toBe(EntryAnswer.Stayed);
      expect(viewOf(tab).calls).toEqual(["close"]);
    });

    it("acts only on a tab's latest entry, so an earlier answer that comes later changes nothing", async () => {
      const answers: Map<string, (answer: JsonValue) => void> = new Map();
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress
        ? new Promise<JsonValue>(resolve => answers.set(typedUrlOf(parameters), resolve))
        : declared(method, parameters);
      const tab = await openAsync();

      const first = pages.goToAsync(tab, "new.example");
      const second = pages.goToAsync(tab, "kept.example");
      present(answers.get("https://kept.example/"), "answer for https://kept.example/")({ kind: "Allowed", origin: "https://kept.example" });
      expect(await second).toBe(EntryAnswer.Gone);
      present(answers.get("https://new.example/"), "answer for https://new.example/")({ kind: "Refused", reason: "Local" });

      expect([await first, viewOf(tab).calls, tab.controller.status.refusedAddress]).toEqual([EntryAnswer.Stayed, ["navigate https://kept.example/"], null]);
    });

    describe("an entry left while its address waits for its answer", () => {
      let allow: (answer: JsonValue) => void;

      beforeEach(() => {
        allow = () => undefined;
        context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress
          ? new Promise<JsonValue>(resolve => allow = resolve)
          : declared(method, parameters);
      });

      it("answers at once that the person left it, and goes nowhere once it is allowed", async () => {
        const tab = await openAsync();

        const going = pages.goToAsync(tab, "new.example");
        pages.leaveEntry(tab);

        expect(await going).toBe(EntryAnswer.Left);
        allow({ kind: "Allowed", origin: "https://new.example" });
        await vi.waitFor(() => expect(context.requests.some(t => t.method === BrowserMethods.allowTypedAddress)).toBe(true));
        expect([viewOf(tab).calls, tab.controller.status.refusedAddress]).toEqual([[], null]);
      });

      it("is left by each navigation the pane's controller starts, as Back, Forward and Reload, but not by its own typed load", async () => {
        const tab = await openAsync();
        const seen: EntryAnswer[] = [];
        for (const start of [() => tab.controller.goBackAsync(), () => tab.controller.goForwardAsync(), () => tab.controller.reloadAsync()]) {
          const going = pages.goToAsync(tab, "new.example");
          await start();
          seen.push(await going);
          allow({ kind: "Allowed", origin: "https://new.example" });
        }
        const kept = pages.goToAsync(tab, "kept.example");
        await vi.waitFor(() => expect(context.requests.filter(t => t.method === BrowserMethods.allowTypedAddress)).toHaveLength(4));
        allow({ kind: "Allowed", origin: "https://kept.example" });

        expect([seen, await kept, viewOf(tab).calls.filter(t => t.startsWith("navigate"))])
          .toEqual([[EntryAnswer.Left, EntryAnswer.Left, EntryAnswer.Left], EntryAnswer.Gone, ["navigate https://kept.example/"]]);
      });

      it("is left by a link the person presses before its answer, and not by its own load once allowed", async () => {
        surface().script("https://kept.example/", { kind: "pending" });
        const tab = await openAsync();
        const view: FakeWebView = viewOf(tab);

        const left = pages.goToAsync(tab, "new.example");
        view.emitOther(WebViewEventKind.LinkPressed, { address: "https://link.example/" });
        loading(view, "https://link.example/", true);
        expect(await left).toBe(EntryAnswer.Left);
        allow({ kind: "Allowed", origin: "https://new.example" });
        loading(view, "https://link.example/", false);

        const gone = pages.goToAsync(tab, "kept.example");
        await vi.waitFor(() => expect(context.requests.filter(t => t.method === BrowserMethods.allowTypedAddress)).toHaveLength(2));
        allow({ kind: "Allowed", origin: "https://kept.example" });

        expect([await gone, view.calls.filter(t => t.startsWith("navigate"))]).toEqual([EntryAnswer.Gone, ["navigate https://kept.example/"]]);
      });

      it("isn't left by a link the person pressed before it, whose load starts only after it", async () => {
        const tab = await openAsync();
        const view: FakeWebView = viewOf(tab);
        view.emitOther(WebViewEventKind.LinkPressed, { address: "https://link.example/" });

        const going = pages.goToAsync(tab, "new.example");
        loading(view, "https://link.example/", true);
        await vi.waitFor(() => expect(typedAddresses()).toHaveLength(1));
        allow({ kind: "Allowed", origin: "https://new.example" });

        expect([await going, view.calls.filter(t => t.startsWith("navigate"))]).toEqual([EntryAnswer.Gone, ["navigate https://new.example/"]]);
      });

      describe.each(["an address entered before it", "a Reload", "a step back", "a step forward"])("after %s that didn't start yet", asked => {
        const first: string = "https://first.example/";
        const page: string = "https://docs.example.com/";
        let tab: PaneTab;
        let view: FakeWebView;
        let move: PromiseWithResolvers<WebViewNavigation>;
        let going: Promise<EntryAnswer>;

        const enterAsync = async (address: string): Promise<void> => {
          const before: number = typedAddresses().length;
          going = pages.goToAsync(tab, address);
          await vi.waitFor(() => expect(typedAddresses()).toHaveLength(before + 1));
        };

        const askAsync = async (): Promise<Promise<unknown>[]> => {
          if (asked === "a Reload")
            return [tab.controller.reloadAsync()];
          if (asked !== "an address entered before it")
            return [asked === "a step back" ? tab.controller.goBackAsync() : tab.controller.goForwardAsync()];
          const navigate = vi.spyOn(view, "navigateAsync").mockReturnValueOnce(move.promise);
          await enterAsync(first);
          allow({ kind: "Allowed", origin: "https://first.example" });
          await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
          return [going];
        };

        beforeEach(async () => {
          tab = await openAsync(page);
          view = viewOf(tab);
          await vi.waitFor(() => expect(tab.controller.status.url).toBe(page));
          move = Promise.withResolvers<WebViewNavigation>();
          for (const method of ["reloadAsync", "goBackAsync", "goForwardAsync"] as const)
            vi.spyOn(view, method).mockReturnValue(move.promise);
        });

        it.each([
          ["its late start", false, false],
          ["its late start, once the page before it came to its end at another address", true, false],
          ["its late start, once the page before it came to its end and only then its own answer came", true, true]
        ])("isn't left by %s", async (_title, isPageLoading, isAnsweredLate) => {
          if (isPageLoading)
            loading(view, page, true);
          const asking: Promise<unknown>[] = await askAsync();
          if (!isAnsweredLate) {
            move.resolve(WebViewValues.started);
            await Promise.all(asking);
          }
          if (isPageLoading) {
            loading(view, "https://docs.example.com/next", true);
            loading(view, "https://docs.example.com/next", false);
          }
          move.resolve(WebViewValues.started);
          await Promise.all(asking);

          await enterAsync("newer.example");
          loading(view, tab.controller.status.url, true);
          allow({ kind: "Allowed", origin: "https://newer.example" });

          expect([await going, view.calls.at(-1)]).toEqual([EntryAnswer.Gone, "navigate https://newer.example/"]);
        });

        it.each([
          ["as the first load to start", false],
          ["once it took the place of a loading page without a start of its own", true]
        ])("is left by a link the person presses, %s", async (_title, isTakenOver) => {
          if (isTakenOver)
            loading(view, page, true);
          const asking: Promise<unknown>[] = await askAsync();
          if (isTakenOver) {
            move.resolve(WebViewValues.started);
            await Promise.all(asking);
            loading(view, page, false);
          }

          await enterAsync("left.example");
          view.emitOther(WebViewEventKind.LinkPressed, { address: "https://link.example/" });
          loading(view, "https://link.example/", true);
          allow({ kind: "Allowed", origin: "https://left.example" });
          move.resolve(WebViewValues.started);

          const left: EntryAnswer = await going;
          await enterAsync("next.example");
          allow({ kind: "Allowed", origin: "https://next.example" });

          expect([left, await going, view.calls.at(-1), view.calls.includes("navigate https://left.example/")])
            .toEqual([EntryAnswer.Left, EntryAnswer.Gone, "navigate https://next.example/", false]);
        });
      });

      describe.each([
        ["Back", "back", (t: PaneTab) => t.controller.goBackAsync()],
        ["Forward", "forward", (t: PaneTab) => t.controller.goForwardAsync()],
        ["Reload", "reload", (t: PaneTab) => t.controller.reloadAsync()]
      ] as const)("in a tab an agent acted in, whose %s waits for the runtime part", (_title, call, ask) => {
        let tab: PaneTab;
        let resumed: PromiseWithResolvers<JsonValue>;

        beforeEach(async () => {
          resumed = Promise.withResolvers<JsonValue>();
          const answer: typeof context.answerRequest = context.answerRequest;
          context.answerRequest = (method, parameters) => method === BrowserMethods.resumePage ? resumed.promise : answer(method, parameters);
          tab = await openAsync("https://docs.example.com/", "links");
          await vi.waitFor(() => expect(tab.controller.status.url).toBe("https://docs.example.com/"));
          context.emit(BrowserEvents.listedPages, { held: [tab.id], opened: [], asking: [] });
        });

        it.each(["before", "after"])("goes to an address entered after it, when the wait ends %s the address's own answer", async order => {
          const asking: Promise<WebViewNavigation> = ask(tab);
          const going: Promise<EntryAnswer> = pages.goToAsync(tab, "https://newer.example/");
          await vi.waitFor(() => expect(typedAddresses()).toHaveLength(1));
          if (order === "before") {
            resumed.resolve(null);
            await asking;
          }
          allow({ kind: "Allowed", origin: "https://newer.example" });
          const gone: EntryAnswer = await going;
          resumed.resolve(null);

          expect([(await asking).kind, gone, viewOf(tab).calls])
            .toEqual([WebViewValues.noHistory.kind, EntryAnswer.Gone, ["navigate https://docs.example.com/", "navigate https://newer.example/"]]);
        });

        it("starts nothing once the person pressed a link meanwhile", async () => {
          const asking: Promise<WebViewNavigation> = ask(tab);
          viewOf(tab).emitOther(WebViewEventKind.LinkPressed, { address: "https://link.example/" });
          resumed.resolve(null);

          expect([(await asking).kind, viewOf(tab).calls]).toEqual([WebViewValues.noHistory.kind, ["navigate https://docs.example.com/"]]);
        });

        it("starts nothing once the person pressed Stop meanwhile", async () => {
          const asking: Promise<WebViewNavigation> = ask(tab);
          await tab.controller.stopAsync();
          resumed.resolve(null);

          expect([(await asking).kind, viewOf(tab).calls]).toEqual([WebViewValues.noHistory.kind, ["navigate https://docs.example.com/", "stop"]]);
        });

        it("leaves an address entered before it at once, and starts once the wait ends", async () => {
          const going: Promise<EntryAnswer> = pages.goToAsync(tab, "https://older.example/");
          await vi.waitFor(() => expect(typedAddresses()).toHaveLength(1));
          const asking: Promise<WebViewNavigation> = ask(tab);
          const left: EntryAnswer = await going;
          allow({ kind: "Allowed", origin: "https://older.example" });
          resumed.resolve(null);
          await asking;

          expect([left, viewOf(tab).calls]).toEqual([EntryAnswer.Left, ["navigate https://docs.example.com/", call]]);
        });
      });

      it.each(["before", "after"])("goes on when a Reload asked for before it finds no page to load again %s its own answer", async order => {
        const tab = await openAsync("https://docs.example.com/");
        await vi.waitFor(() => expect(tab.controller.status.url).toBe("https://docs.example.com/"));
        const reload: PromiseWithResolvers<WebViewNavigation> = Promise.withResolvers<WebViewNavigation>();
        vi.spyOn(viewOf(tab), "reloadAsync").mockReturnValue(reload.promise);
        const reloading: Promise<WebViewNavigation> = tab.controller.reloadAsync();
        const going: Promise<EntryAnswer> = pages.goToAsync(tab, "https://newer.example/");
        await vi.waitFor(() => expect(typedAddresses()).toHaveLength(1));
        if (order === "before") {
          reload.resolve(WebViewValues.noHistory);
          await reloading;
        }
        allow({ kind: "Allowed", origin: "https://newer.example" });
        const gone: EntryAnswer = await going;
        reload.resolve(WebViewValues.noHistory);
        await reloading;

        expect([gone, viewOf(tab).calls]).toEqual([EntryAnswer.Gone, ["navigate https://docs.example.com/", "navigate https://newer.example/"]]);
      });

      it.each([
        ["goes on when it is allowed", { kind: "Allowed", origin: "https://newer.example" }, EntryAnswer.Gone, ["navigate https://newer.example/"]],
        ["leaves the tab at that page when it is refused", { kind: "Refused", reason: "NeverAllowed" }, EntryAnswer.Stayed, []]
      ])("entered while the tab's first page waits for the runtime part, which readies that page first, %s", async (_title, answer, end, calls) => {
        const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
        const answerBefore: typeof context.answerRequest = context.answerRequest;
        context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? ready.promise : answerBefore(method, parameters);
        const tab = await openAsync("https://docs.example.com/");
        const going: Promise<EntryAnswer> = pages.goToAsync(tab, "https://newer.example/");
        await vi.waitFor(() => expect(typedAddresses()).toHaveLength(1));
        ready.resolve(null);
        await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://docs.example.com/"]));
        allow(answer);

        expect([await going, viewOf(tab).calls]).toEqual([end, ["navigate https://docs.example.com/", ...calls]]);
      });

      it("isn't left by a loading page's news, even its own redirect to another address, so it goes once allowed", async () => {
        const tab = await openAsync();
        const view: FakeWebView = viewOf(tab);
        loading(view, "https://slow.example/", true);

        const going = pages.goToAsync(tab, "new.example");
        loading(view, "https://slow.example/", true, "Slow");
        loading(view, "https://slow.example/next", true, "Slow");
        await vi.waitFor(() => expect(typedAddresses()).toHaveLength(1));
        allow({ kind: "Allowed", origin: "https://new.example" });

        expect([await going, view.calls.filter(t => t.startsWith("navigate"))]).toEqual([EntryAnswer.Gone, ["navigate https://new.example/"]]);
      });

      it("answers at once that the person left it when the runtime part's answer says an agent's call started on the page, and goes nowhere", async () => {
        const tab = await openAsync();

        const going = pages.goToAsync(tab, "new.example");
        await vi.waitFor(() => expect(typedAddresses()).toHaveLength(1));
        allow({ kind: "Left" });

        expect([await going, typedAddresses(), viewOf(tab).calls, tab.controller.status.refusedAddress])
          .toEqual([EntryAnswer.Left, [{ profileKey: "workspace-1", url: "https://new.example/", instance: tab.id }], [], null]);
      });

      it("logs a failure of its request that comes after the person left it, while one that came before goes to its caller alone", async () => {
        const failures: ((error: Error) => void)[] = [];
        context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress
          ? new Promise<JsonValue>((_resolve, reject) => failures.push(reject))
          : declared(method, parameters);
        const tab = await openAsync();

        const failed = pages.goToAsync(tab, "first.example");
        await vi.waitFor(() => expect(failures).toHaveLength(1));
        present(failures[0], "first request's failure")(new Error("The runtime part stopped."));
        const caught: unknown = await failed.catch((error: unknown) => error);
        pages.leaveEntry(tab);
        const left = pages.goToAsync(tab, "second.example");
        await vi.waitFor(() => expect(failures).toHaveLength(2));
        pages.leaveEntry(tab);
        const answer: EntryAnswer = await left;
        present(failures[1], "second request's failure")(new TypeError("The runtime part stopped."));

        await vi.waitFor(() => expect(context.logs).toHaveLength(1));
        expect([caught, answer, context.logs]).toEqual([new Error("The runtime part stopped."), EntryAnswer.Left, ["A typed address the person left failed after it: TypeError."]]);
      });
    });

    it("answers that the page stayed for an earlier entry whose navigation Noldova Desktop refuses after a later entry went", async () => {
      surface().script("https://new.example/", { kind: "refuse" });
      const tab = await openAsync();
      const view: FakeWebView = viewOf(tab);
      const navigate: (url: string) => Promise<WebViewNavigation> = view.navigateAsync.bind(view);
      const held: (() => void)[] = [];
      view.navigateAsync = (url: string) => url !== "https://new.example/" ? navigate(url)
        : new Promise<WebViewNavigation>(resolve => held.push(() => resolve(navigate(url))));

      const first = pages.goToAsync(tab, "new.example");
      await vi.waitFor(() => expect(held).toHaveLength(1));
      expect(await pages.goToAsync(tab, "kept.example")).toBe(EntryAnswer.Gone);
      held.forEach(t => t());

      expect([await first, view.calls]).toEqual([EntryAnswer.Stayed, ["stop", "navigate https://kept.example/", "navigate https://new.example/"]]);
    });

    describe("two entries whose answers come late", () => {
      const answers: Map<string, PromiseWithResolvers<WebViewNavigation>> = new Map<string, PromiseWithResolvers<WebViewNavigation>>();
      const OLD: string = "https://old.example/";
      const NEW: string = "https://new.example/";

      async function enterBothAsync(first: string, isSearch: boolean): Promise<{ readonly tab: PaneTab; readonly entries: readonly Promise<EntryAnswer>[] }> {
        answers.clear();
        context.answerRequest = (method, parameters) => method === BrowserMethods.openSearch ? Promise.resolve({ url: OLD, opensTab: false })
          : method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Allowed", origin: new URL(typedUrlOf(parameters)).origin }) : declared(method, parameters);
        const tab: PaneTab = await openAsync("https://page.example/", "links");
        await vi.waitFor(() => expect(tab.controller.status.state).toBe(PaneState.Loaded));
        viewOf(tab).navigateAsync = url => {
          const answer: PromiseWithResolvers<WebViewNavigation> = Promise.withResolvers<WebViewNavigation>();
          answers.set(url, answer);
          return answer.promise;
        };
        const older: Promise<EntryAnswer> = isSearch ? pages.searchAsync(tab, first) : pages.goToAsync(tab, first);
        await vi.waitFor(() => expect(answers.has(OLD)).toBe(true));
        const newer: Promise<EntryAnswer> = pages.goToAsync(tab, "new.example");
        await vi.waitFor(() => expect(answers.has(NEW)).toBe(true));
        return { tab, entries: [older, newer] };
      }

      async function answerAsync(url: string, answer: WebViewNavigation, entry: Promise<EntryAnswer> | undefined): Promise<void> {
        answers.get(url)?.resolve(answer);
        await entry;
      }

      it.each([
        { what: "an address", isSearch: false, isNewerFirst: true }, { what: "an address", isSearch: false, isNewerFirst: false },
        { what: "a search", isSearch: true, isNewerFirst: true }, { what: "a search", isSearch: true, isNewerFirst: false }
      ])("names only the address entered last as refused after $what, when the newer one is answered first: $isNewerFirst", async ({ isSearch, isNewerFirst }) => {
        const { tab, entries } = await enterBothAsync(isSearch ? "words" : "old.example", isSearch);
        const opened: number = context.opened.length;
        const steps: readonly (() => Promise<void>)[] = [
          () => answerAsync(OLD, WebViewValues.refused("https://old.example"), entries[0]), () => answerAsync(NEW, WebViewValues.refused("https://new.example"), entries[1])
        ];
        for (const step of isNewerFirst ? steps.toReversed() : steps)
          await step();

        const { state, refusedName } = tab.controller.status;
        expect([state, refusedName, await Promise.all(entries), context.opened.length - opened]).toEqual([PaneState.Refused, "https://new.example", [EntryAnswer.Stayed, EntryAnswer.Refused], 0]);
      });

      it.each([false, true])("says nothing of a search or an address that started once something newer was entered (search: %s)", async isSearch => {
        const { tab, entries } = await enterBothAsync(isSearch ? "words" : "old.example", isSearch);

        await answerAsync(NEW, WebViewValues.refused("https://new.example"), entries[1]);
        await answerAsync(OLD, WebViewValues.started, entries[0]);

        expect([tab.controller.status.refusedName, await Promise.all(entries)]).toEqual(["https://new.example", [EntryAnswer.Stayed, EntryAnswer.Refused]]);
      });

      it("gives the field back to the page when the person pressed a link before the address was refused", async () => {
        const { tab, entries } = await enterBothAsync("old.example", false);
        viewOf(tab).emitOther(WebViewEventKind.LinkPressed, { address: "https://link.example/" });
        viewOf(tab).emit(new ViewStateEvent("https://link.example/", "Link", false, true, false));

        await answerAsync(NEW, WebViewValues.refused("https://new.example"), entries[1]);

        const { state, url, refusedOrigin } = tab.controller.status;
        expect([await entries[1], state, url, refusedOrigin]).toEqual([EntryAnswer.Left, PaneState.Loaded, "https://link.example/", null]);
      });

      it("stops an address that waits for its answer as another is entered, also when that one is refused before it goes anywhere", async () => {
        const { tab, entries } = await enterBothAsync("old.example", false);
        const stops = (): number => viewOf(tab).calls.filter(t => t === "stop").length;
        const before: number = stops();

        expect([before, await pages.goToAsync(tab, "ftp://files.example/"), stops()]).toEqual([1, EntryAnswer.Stayed, 2]);
        await answerAsync(OLD, WebViewValues.started, entries[0]);
        await answerAsync(NEW, WebViewValues.started, entries[1]);
        const refused: AddressRefusal | null = tab.controller.status.refusedAddress;
        await pages.goToAsync(tab, "ftp://files.example/");

        expect([await Promise.all(entries), Object.isNull(refused), tab.controller.status.url, stops()]).toEqual([[EntryAnswer.Stayed, EntryAnswer.Stayed], false, "https://page.example/", 2]);
      });
    });

    it("says so and rejects with the failure when the runtime part's request fails, and loads nothing", async () => {
      const failure: Error = new Error("The store is closed.");
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.reject(failure) : declared(method, parameters);
      const tab = await openAsync();

      await expect(pages.goToAsync(tab, "example.com")).rejects.toBe(failure);

      expect([viewOf(tab).calls, tab.controller.status.refusedAddress]).toEqual([[], AddressRefusal.Failed]);
    });

    it("marks nothing when an earlier entry's request fails after a later one", async () => {
      let fail: () => void = () => undefined;
      context.answerRequest = (method, parameters) => {
        if (method !== BrowserMethods.allowTypedAddress)
          return declared(method, parameters);
        return typedUrlOf(parameters) === "https://new.example/"
          ? new Promise<JsonValue>((_, reject) => fail = () => reject(new Error("The store is closed.")))
          : Promise.resolve({ kind: "Allowed", origin: "https://kept.example" });
      };
      const tab = await openAsync();

      const first = pages.goToAsync(tab, "new.example");
      expect(await pages.goToAsync(tab, "kept.example")).toBe(EntryAnswer.Gone);
      fail();

      await expect(first).rejects.toThrow("The store is closed.");
      expect([viewOf(tab).calls, tab.controller.status.refusedAddress]).toEqual([["navigate https://kept.example/"], null]);
    });
  });

  describe("an address on this computer or its network, in an app that is a browser", () => {
    const ROUTER: string = "http://192.168.1.20/status";
    const SIGNED: string = "http://admin:secret@192.168.1.20/status";

    beforeEach(() => {
      context.answer("isBrowserApp", true);
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Allowed", origin: "http://192.168.1.20" }) : declared(method, parameters);
    });

    it("opens once the person types it, chooses a bookmark, a visit or a site, and tells both the runtime part and Noldova Desktop", async () => {
      const typed: PaneTab = await openAsync(null, "links");
      await pages.goToAsync(typed, ROUTER);
      await pages.openLinkAsync(ROUTER, true, true);
      const chosen: PaneTab = shownOf(await pages.showAsync(lastOpened()));
      place(chosen);
      await vi.waitFor(() => expect(viewOf(chosen).openedLocal).toEqual([ROUTER]));

      expect(viewOf(typed).openedLocal).toEqual([ROUTER]);
      expect(requestsOf(BrowserMethods.allowTypedAddress)).toEqual([{ profileKey: "links", url: ROUTER, instance: typed.id, opensLocal: true }, { profileKey: "links", url: ROUTER, opensLocal: true }]);
    });

    it("opens as any other address when Settings names its site, in a workspace's tab, for a public site, and in an app that is no browser", async () => {
      const own: PaneTab = await openAsync(null, "links");
      const chat: PaneTab = await openAsync(null);
      await pages.goToAsync(chat, ROUTER);
      await pages.goToAsync(own, "https://example.com/");
      context.settings.set("browser.localSites", "http://192.168.1.20");
      await pages.goToAsync(own, ROUTER);
      context.settings.set("browser.localSites", "");
      context.answer("isBrowserApp", false);
      await pages.goToAsync(own, ROUTER);

      expect([viewOf(own).openedLocal, viewOf(chat).openedLocal, JSON.stringify(requestsOf(BrowserMethods.allowTypedAddress)).includes("opensLocal")]).toEqual([[], [], false]);
    });

    it("opens for another part's link too, as an address the person didn't choose here", async () => {
      await pages.openLinkAsync(ROUTER);
      const tab: PaneTab = shownOf(await pages.showAsync(lastOpened()));
      place(tab);
      await vi.waitFor(() => expect(viewOf(tab).calls).toEqual([`navigate ${ROUTER}`]));

      expect([requestsOf(BrowserMethods.allowTypedAddress), viewOf(tab).openedLocal, viewOf(tab).led]).toEqual([[{ profileKey: "links", url: ROUTER, opensLocal: true }], [], [[ROUTER, null, null]]]);
    });

    it("says that the app itself uses the port of a link the person pressed, by the site alone, and goes nowhere", async () => {
      const tab: PaneTab = await openAsync(null, "links");
      const before: number = context.opened.length;
      viewOf(tab).emit(new ViewRefusalEvent("http://127.0.0.1:4100/a", "http://127.0.0.1:4100", false, true, false, true));
      await vi.waitFor(() => expect(tab.controller.status.refusedAddress).toBe(AddressRefusal.AppPort));

      expect([tab.controller.status.refusedTarget, viewOf(tab).calls, context.opened.length - before]).toEqual(["http://127.0.0.1:4100", [], 0]);
    });

    it("says that the app itself uses the port a typed address's redirect leads to, and asks the runtime part nothing", async () => {
      const tab: PaneTab = await openAsync(null, "links");
      await pages.goToAsync(tab, "https://example.com/");
      viewOf(tab).emit(new ViewRefusalEvent("http://127.0.0.1:4100/a", "http://127.0.0.1:4100", true, false, false, true));

      expect([tab.controller.status.refusalCause, requestsOf(BrowserMethods.passTypedRedirect)]).toEqual([RefusalCause.AppPort, []]);
    });

    it.each([
      ["typed", async () => {
        const tab: PaneTab = await openAsync(null, "links");
        await pages.goToAsync(tab, SIGNED);
        return tab;
      }],
      ["chosen for a new tab", async () => {
        await pages.openLinkAsync(SIGNED, false, true);
        const tab: PaneTab = shownOf(await pages.showAsync(lastOpened()));
        place(tab);
        return tab;
      }],
      ["given by another app", async () => {
        await pages.openBrowserLinkAsync(SIGNED);
        const tab: PaneTab = shownOf(await pages.showAsync(lastOpened()));
        place(tab);
        return tab;
      }]
    ] as const)("gives the user name and the password of an address to the view alone: %s", async (_name, openSignedAsync) => {
      const tab: PaneTab = await openSignedAsync();
      await vi.waitFor(() => expect(viewOf(tab).calls).toContain(`navigate ${SIGNED}`));

      expect(JSON.stringify([context.requests, context.opened, context.logs, tab.controller.status])).not.toContain("secret");
    });

    it("refuses an address with a password in an app that is no browser, and gives it to no view", async () => {
      context.answer("isBrowserApp", false);
      const allow: WindowContext["answerRequest"] = context.answerRequest;
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Refused", reason: "Credentials" }) : allow(method, parameters);
      const tab: PaneTab = await openAsync(null, "links");
      await pages.goToAsync(tab, SIGNED);

      expect([tab.controller.status.refusedAddress, viewOf(tab).calls]).toEqual([AddressRefusal.Credentials, []]);
    });

    it("opens in the new tab a page asks for, which Noldova Desktop hears was the page's choice, with the form it sends", async () => {
      const led: unknown[] = [];
      const events: readonly ViewNewWindowEvent[] = [
        new ViewNewWindowEvent(ROUTER, true, "https://one.example", true, true, true),
        new ViewNewWindowEvent(ROUTER, false, null, false, true, false, "form-1")
      ];
      for (const event of events) {
        const tab: PaneTab = await openAsync(null, "links");
        const before: number = context.opened.length;
        viewOf(tab).emit(event);
        await vi.waitFor(() => expect(context.opened).toHaveLength(before + 1));
        const opened: PaneTab = shownOf(await pages.showAsync(lastOpened()));
        place(opened);
        await vi.waitFor(() => expect(viewOf(opened).led).toHaveLength(1));
        led.push([...viewOf(opened).led, viewOf(opened).openedLocal, tab.controller.status.refusedAddress]);
      }

      expect(led).toEqual([[[ROUTER, "https://one.example", null], [], null], [[ROUTER, null, "form-1"], [], null]]);
    });

    it("opens in the tab of a pop-up the person lets open, with the page that asked and its form", async () => {
      const tab: PaneTab = await openAsync(null, "links");
      const before: number = context.opened.length;
      viewOf(tab).emit(new ViewNewWindowEvent(ROUTER, false, "https://one.example", false, false, false, "form-2"));
      await vi.waitFor(() => expect(tab.controller.status.popup?.address).toBe(ROUTER));
      pages.openPopup(tab, ROUTER);
      await vi.waitFor(() => expect(context.opened).toHaveLength(before + 1));
      const opened: PaneTab = shownOf(await pages.showAsync(lastOpened()));
      place(opened);

      await vi.waitFor(() => expect(viewOf(opened).led).toEqual([[ROUTER, "https://one.example", "form-2"]]));
    });

    it("opens in the tab of a picture from the page's menu as the page's choice, also when the page has no address of its own", async () => {
      const led: unknown[] = [];
      for (const url of ["", "https://one.example/page"]) {
        const tab: PaneTab = await openAsync(null, "links");
        if (url !== "")
          viewOf(tab).emit(new ViewStateEvent(url, "One", false, false, false));
        const before: number = context.opened.length;
        pages.openPicture(tab, ROUTER);
        await vi.waitFor(() => expect(context.opened).toHaveLength(before + 1));
        const opened: PaneTab = shownOf(await pages.showAsync(lastOpened()));
        place(opened);
        await vi.waitFor(() => expect(viewOf(opened).led).toHaveLength(1));
        led.push(...viewOf(opened).led);
      }

      expect(led).toEqual([[ROUTER, null, null], [ROUTER, "https://one.example", null]]);
    });

    it("comes back after a crash as a page's choice where a page led the tab there, and only in an app that is a browser", async () => {
      const led: unknown[] = [];
      for (const profileKey of ["links", "workspace-1"]) {
        const tab: PaneTab = await openAsync(null, profileKey);
        viewOf(tab).emit(new ViewStateEvent(ROUTER, "Router", false, false, false));
        viewOf(tab).crash();
        await tab.controller.reloadAsync();
        led.push([viewOf(tab).calls.at(-1), viewOf(tab).led, viewOf(tab).openedLocal]);
      }

      expect(led).toEqual([[`navigate ${ROUTER}`, [[ROUTER, null, null]], []], [`navigate ${ROUTER}`, [], []]]);
    });

    it("comes back in every way as the person's or as a page's choice, whichever it was before", async () => {
      const answers: Record<string, unknown> = {};
      const last = (from: WindowContext): PageRecord => PageRecord.fromJson(from.requests.filter(t => t.method === BrowserMethods.rememberPage).at(-1)?.parameters);
      const claimed = (into: WindowContext, record: PageRecord, isHere: boolean): void => {
        const answer: WindowContext["answerRequest"] = into.answerRequest;
        into.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
          ? Promise.resolve({ agentName: null, isClaimed: true, isHere, record: record.toJson() }) : answer(method, parameters);
      };
      const ways: Readonly<Record<string, (next: Pages, into: WindowContext, record: PageRecord) => Promise<string>>> = {
        "after a restart": async (_next, into, record) => {
          claimed(into, record, true);
          return record.instance;
        },
        "in another window": async (_next, into, record) => {
          claimed(into, record, false);
          return record.instance;
        },
        "from the closed tabs": async (next, into, { url, isLed }) => {
          const answer: WindowContext["answerRequest"] = into.answerRequest;
          into.answerRequest = (method, parameters) => method === BrowserMethods.reopenClosedPage
            ? Promise.resolve(new ClosedPage(REOPENED.instance, url, "Router", null, isLed).toJson()) : answer(method, parameters);
          await next.reopenAsync(null);
          return REOPENED.instance;
        }
      };
      for (const isLed of [false, true]) {
        const tab: PaneTab = await openAsync(null, "links");
        if (isLed)
          viewOf(tab).emit(new ViewStateEvent(ROUTER, "Router", false, false, false));
        else
          await pages.goToAsync(tab, ROUTER);
        await vi.waitFor(() => expect(last(context).url).toBe(ROUTER));
        for (const [name, bringAsync] of Object.entries(ways)) {
          const into: WindowContext = new WindowContext();
          into.answer("isBrowserApp", true);
          const next: Pages = new Pages(into);
          const back: PaneTab = shownOf(await next.showAsync(await bringAsync(next, into, last(context))));
          const view: FakeWebView = present(into.views.views.find(t => t === back.view), "view of the tab that came back");
          view.mount(document.createElement("div"));
          await vi.waitFor(() => expect(last(into).url).toBe(ROUTER));
          await vi.waitFor(() => expect(back.controller.status.url).toBe(ROUTER));
          answers[`${isLed ? "led" : "typed"}, ${name}`] = [view.openedLocal, view.led, last(into).isLed === true];
        }
      }

      const persons: unknown = [[ROUTER], [], false];
      const led: unknown = [[], [[ROUTER, null, null]], true];
      expect(answers).toEqual({
        "typed, after a restart": persons,
        "typed, in another window": persons,
        "typed, from the closed tabs": persons,
        "led, after a restart": led,
        "led, in another window": led,
        "led, from the closed tabs": led
      });
    });

    it("keeps that a page chose the address before a tab opened behind shows, and that the person did once they enter it over the same page", async () => {
      const tab: PaneTab = await openAsync(null, "links");
      viewOf(tab).emit(new ViewNewWindowEvent(ROUTER, true, "https://one.example", true, true, true));
      await vi.waitFor(() => expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toMatchObject({ url: ROUTER, isLed: true }));
      const opened: PaneTab = shownOf(await pages.showAsync(lastOpened()));
      place(opened);
      await vi.waitFor(() => expect(opened.controller.status.url).toBe(ROUTER));
      const led: boolean = opened.controller.isLed;

      await pages.goToAsync(opened, ROUTER);

      await vi.waitFor(() => expect(requestsOf(BrowserMethods.rememberPage).at(-1)).toEqual({ instance: opened.id, profileKey: "links", url: ROUTER }));
      expect([led, opened.controller.isLed]).toEqual([true, false]);
    });

    it.each([
      ["a page's choice", "the person's", true, [[ROUTER], []]],
      ["the person's", "a page's choice", false, [[], [[ROUTER, null, null]]]]
    ])("opens as its record says in a tab another window took before its first load, as %s, and this one shows again, as %s", async (_before, _after, isLed, opened) => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      const allow: WindowContext["answerRequest"] = context.answerRequest;
      const answer = (isPageLed: boolean, isReady: boolean): WindowContext["answerRequest"] => (method, parameters) => method === BrowserMethods.claimPage
        ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: new PageRecord(RESTORED, "links", ROUTER, undefined, undefined, isPageLed).toJson() })
        : method === BrowserMethods.readyPage && !isReady ? ready.promise
          : method === BrowserMethods.holdPages ? Promise.resolve({ agents: [], refused: [RESTORED] }) : allow(method, parameters);
      context.answerRequest = answer(isLed, false);
      const taken: PaneTab = shownOf(await pages.showAsync(RESTORED));
      place(taken);
      const first = vi.spyOn(taken.controller, "navigateAsync");
      await vi.waitFor(() => expect(requestsOf(BrowserMethods.readyPage)).toEqual([{ instance: RESTORED }]));
      context.openDocuments = [RESTORED];
      await pages.reportOpenAsync();
      const elsewhere: readonly string[] = [...pages.elsewhere()];

      context.answerRequest = answer(!isLed, true);
      const back: PaneTab = shownOf(await pages.showAsync(RESTORED));
      place(back);
      await vi.waitFor(() => expect(viewOf(back).calls).toContain(`navigate ${ROUTER}`));
      ready.resolve(null);
      await vi.advanceTimersByTimeAsync(5_000);

      expect([elsewhere, first.mock.calls, context.logs]).toEqual([[RESTORED], [], []]);
      expect([viewOf(back).openedLocal, viewOf(back).led]).toEqual(opened);
    });

    it("opens at once in a tab that comes back, restored or reopened", async () => {
      const instance: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
      const allow: WindowContext["answerRequest"] = context.answerRequest;
      context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
        ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance, profileKey: "links", url: ROUTER, title: "Router" } }) : allow(method, parameters);
      const restored: PaneTab = shownOf(await pages.showAsync(instance));
      place(restored);
      answerReopening(new ClosedPage(REOPENED.instance, ROUTER, "Router", null));
      await pages.reopenAsync(null);
      const reopened: PaneTab = shownOf(await pages.showAsync(lastOpened()));
      place(reopened);

      await vi.waitFor(() => expect([restored, reopened].map(t => [viewOf(t).calls, viewOf(t).openedLocal])).toEqual(new Array(2).fill([[`navigate ${ROUTER}`], [ROUTER]])));
    });

    describe("a tab whose first load gave way to another address before it started, once it slept and shows again", () => {
      const NEXT: string = "http://192.168.1.30/";
      const openers: Readonly<Record<string, () => Promise<unknown>>> = {
        "chosen": () => pages.openLinkAsync(ROUTER, false, true),
        "chosen, with a user name and a password": () => pages.openLinkAsync(SIGNED, false, true),
        "another part's link": () => pages.openLinkAsync(ROUTER),
        "another app's link": () => pages.openBrowserLinkAsync(SIGNED),
        "another app's link that was refused": () => {
          const answer: WindowContext["answerRequest"] = context.answerRequest;
          context.answerRequest = (method, parameters) => method === BrowserMethods.prepareBrowserLink
            ? Promise.resolve({ kind: "Refused", reason: "Local" }) : answer(method, parameters);
          return pages.openBrowserLinkAsync(SIGNED);
        },
        "a link the person pressed": async () => {
          const opener: PaneTab = await openAsync(null, "links");
          const before: number = context.opened.length;
          viewOf(opener).emit(new ViewNewWindowEvent(ROUTER, true, "https://one.example", true, true, true));
          await vi.waitFor(() => expect(context.opened).toHaveLength(before + 1));
        }
      };

      it.each(Object.keys(openers).flatMap(name => [[name, "typed"], [name, "led"]] as const))(
        "opens the page it slept with, as what that one was, and keeps nothing of the first address: %s, then %s", async (name, way) => {
          const answer: WindowContext["answerRequest"] = context.answerRequest;
          context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? new Promise<JsonValue>(() => undefined) : answer(method, parameters);
          await openers[name]?.();
          const tab: PaneTab = shownOf(await pages.showAsync(lastOpened()));
          place(tab);
          await pages.goToAsync(tab, way === "typed" ? NEXT : "https://example.com/");
          viewOf(tab).emit(new ViewStateEvent(NEXT, "Next", false, false, false));
          context.answerRequest = answer;
          const first: FakeWebView = viewOf(tab);
          await pages.sleeping.sleepAsync(tab.id);
          const asleep: boolean = pages.sleeping.instances().has(tab.id);

          const woken: PaneTab = shownOf(await pages.showAsync(tab.id));
          place(woken);
          await vi.waitFor(() => expect(viewOf(woken).calls.some(t => t.startsWith("navigate "))).toBe(true));

          const { calls, openedLocal, led, asked, keptAsking }: FakeWebView = viewOf(woken);
          expect([asleep, first === viewOf(woken), first.calls.filter(t => t.includes("192.168.1.20"))]).toEqual([true, false, []]);
          expect([calls, openedLocal, led, asked, keptAsking]).toEqual([[`navigate ${NEXT}`], ...way === "typed" ? [[NEXT], []] : [[], [[NEXT, null, null]]], [], []]);
        });
    });

    describe("a site's setting that is saved after a newer address was entered", () => {
      const TYPED: string = "https://example.com/docs";
      const NEWS: string = "https://news.example.com/";
      let saved: PromiseWithResolvers<boolean>;
      let entered: PromiseWithResolvers<JsonValue>;

      beforeEach(() => {
        saved = Promise.withResolvers<boolean>();
        entered = Promise.withResolvers<JsonValue>();
        context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? entered.promise : declared(method, parameters);
      });

      async function placeAsync(url: string): Promise<PaneTab> {
        answerReopening(new ClosedPage(REOPENED.instance, ROUTER, "Router", null));
        if (url === ROUTER)
          await pages.reopenAsync(null);
        const tab: PaneTab = url === ROUTER ? shownOf(await pages.showAsync(lastOpened())) : await openAsync(url, "links");
        place(tab);
        if (url !== ROUTER) {
          await vi.waitFor(() => expect(viewOf(tab).calls).toContain(`navigate ${url}`));
          viewOf(tab).emit(new ViewStateEvent(url, "News", false, false, false));
        }
        return tab;
      }

      function holdSettings(): void {
        const answer: WindowContext["answerRequest"] = context.answerRequest;
        context.answerRequest = (method, parameters) => method === BrowserMethods.listSite ? saved.promise.then(() => null) : answer(method, parameters);
      }

      const changes: readonly (readonly [string, (tab: PaneTab) => Promise<void>])[] = [
        ["a permission", tab => {
          context.webViews.answer("setPermissionAsync", () => saved.promise);
          return pages.choosePermissionAsync(tab, new SiteDetail(new URL(tab.controller.status.url).origin, WebViewPermission.Camera, WebViewPermissionSetting.Block));
        }],
        ["blocking", tab => {
          holdSettings();
          return pages.turnBlockingAsync(tab, false);
        }],
        ["tracking", tab => {
          holdSettings();
          return pages.turnTrackingAsync(tab, false);
        }],
        ["tracking, saved but not yet in the view", tab => {
          const answer: WindowContext["answerRequest"] = context.answerRequest;
          context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? saved.promise.then(() => null) : answer(method, parameters);
          return pages.turnTrackingAsync(tab, false);
        }]
      ];

      it.each([ROUTER, NEWS].flatMap(url => changes.flatMap(([name, change]) => ["checked", "opened", "shown"].map(moment => [name, url, moment, change] as const))))(
        "loads nothing again: %s on %s, saved before that address is %s", async (_name, url, moment, change) => {
          const tab: PaneTab = await placeAsync(url);
          const changing: Promise<void> = change(tab);
          const entering: Promise<EntryAnswer> = pages.goToAsync(tab, TYPED);
          const enterAsync = async (): Promise<void> => {
            entered.resolve({ kind: "Allowed", origin: "https://example.com" });
            await entering;
          };
          if (moment !== "checked")
            await enterAsync();
          if (moment === "shown")
            viewOf(tab).emit(new ViewStateEvent(TYPED, "Docs", false, false, false));
          saved.resolve(true);
          await changing;
          await enterAsync();

          expect([await entering, viewOf(tab).calls.filter(t => t !== "mount"), viewOf(tab).openedLocal])
            .toEqual([EntryAnswer.Gone, [`navigate ${url}`, `navigate ${TYPED}`], url === ROUTER ? [ROUTER] : []]);
        });

      it.each(changes)("doesn't load again in place of a link of the same site the person pressed meanwhile, while that loads: %s", async (_name, change) => {
        const tab: PaneTab = await placeAsync(NEWS);
        const changing: Promise<void> = change(tab);
        viewOf(tab).emitOther(WebViewEventKind.LinkPressed, { address: `${NEWS}two` });
        loading(viewOf(tab), `${NEWS}two`, true);
        saved.resolve(true);
        await changing;

        expect(viewOf(tab).calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`]);
      });

      it.each(changes)("doesn't load again in place of a step back the person asked for meanwhile, while that waits for the runtime part: %s", async (_name, change) => {
        const resumed: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
        const answer: typeof context.answerRequest = context.answerRequest;
        context.answerRequest = (method, parameters) => method === BrowserMethods.resumePage ? resumed.promise : answer(method, parameters);
        const tab: PaneTab = await placeAsync(NEWS);
        context.emit(BrowserEvents.listedPages, { held: [tab.id], opened: [], asking: [] });
        const changing: Promise<void> = change(tab);
        const stepping: Promise<WebViewNavigation> = tab.controller.goBackAsync();
        saved.resolve(true);
        await changing;
        resumed.resolve(null);
        await stepping;

        expect(viewOf(tab).calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`, "back"]);
      });

      const moves: readonly (readonly [string, (tab: PaneTab, view: FakeWebView, move: Promise<WebViewNavigation>) => readonly [() => boolean, Promise<unknown>]])[] = [
        ["a step back", (tab, view, move) => {
          const step = vi.spyOn(view, "goBackAsync").mockReturnValueOnce(move);
          const asking: Promise<WebViewNavigation> = tab.controller.goBackAsync();
          return [() => step.mock.calls.length === 1, asking];
        }],
        ["a step forward", (tab, view, move) => {
          const step = vi.spyOn(view, "goForwardAsync").mockReturnValueOnce(move);
          const asking: Promise<WebViewNavigation> = tab.controller.goForwardAsync();
          return [() => step.mock.calls.length === 1, asking];
        }],
        ["a Reload", (tab, view, move) => {
          const reload = vi.spyOn(view, "reloadAsync").mockReturnValueOnce(move);
          const asking: Promise<WebViewNavigation> = tab.controller.reloadAsync();
          return [() => reload.mock.calls.length === 1, asking];
        }],
        ["a link", (_tab, view) => {
          view.emitOther(WebViewEventKind.LinkPressed, { address: `${NEWS}two` });
          return [() => true, Promise.resolve()];
        }]
      ];

      it.each(changes.flatMap(([name, change]) => moves.flatMap(([asked, ask]) => [false, true].map(isListed =>
        [name, asked, isListed ? "in a tab an agent acted in" : "in an ordinary tab", change, ask, isListed] as const))))(
        "doesn't load again on top of what the person asked for meanwhile and Noldova Desktop hasn't told of yet: %s, %s %s", async (_name, _asked, _where, change, ask, isListed) => {
          const tab: PaneTab = await placeAsync(NEWS);
          const view: FakeWebView = viewOf(tab);
          if (isListed)
            context.emit(BrowserEvents.listedPages, { held: [tab.id], opened: [], asking: [] });
          const move: PromiseWithResolvers<WebViewNavigation> = Promise.withResolvers<WebViewNavigation>();
          const changing: Promise<void> = change(tab);
          const [isSent, asking] = ask(tab, view, move.promise);
          try {
            await vi.waitFor(() => expect(isSent()).toBe(true));
            saved.resolve(true);
            await changing;

            expect([tab.controller.status.state, view.calls.filter(t => t !== "mount"), isSent()]).toEqual([PaneState.Loaded, [`navigate ${NEWS}`], true]);
          }
          finally {
            move.resolve(WebViewValues.started);
            await asking;
          }
        });

      function use(tab: PaneTab, permission: WebViewPermission): void {
        viewOf(tab).emitOther(WebViewEventKind.PermissionUsed, { origin: new URL(NEWS).origin, permissions: [permission] });
      }

      const devices: readonly WebViewPermission[] = [WebViewPermission.Camera, WebViewPermission.Microphone];
      const settings: readonly WebViewPermissionSetting[] = [WebViewPermissionSetting.Ask, WebViewPermissionSetting.Block, WebViewPermissionSetting.Allow];

      // The device the page may use, the one the choice is for, and the choice: only one that takes back what the page may use loads it again.
      it.each(moves.flatMap(([asked, ask]) => devices.flatMap(used => devices.flatMap(chosen => settings.flatMap(setting => [false, true].map(isListed =>
        [asked, used, chosen, setting, isListed ? "in a tab an agent acted in" : "in an ordinary tab", ask, isListed] as const))))))(
        "loads again on top of what the person asked for meanwhile only to take back a device the page may use: %s, it uses %s, %s is set to %s %s",
        async (_asked, used, chosen, setting, _where, ask, isListed) => {
          const tab: PaneTab = await placeAsync(NEWS);
          const view: FakeWebView = viewOf(tab);
          use(tab, used);
          if (isListed)
            context.emit(BrowserEvents.listedPages, { held: [tab.id], opened: [], asking: [] });
          context.webViews.answer("setPermissionAsync", () => saved.promise);
          const move: PromiseWithResolvers<WebViewNavigation> = Promise.withResolvers<WebViewNavigation>();
          const changing: Promise<void> = pages.choosePermissionAsync(tab, new SiteDetail(new URL(NEWS).origin, chosen, setting));
          const [isSent, asking] = ask(tab, view, move.promise);
          try {
            await vi.waitFor(() => expect(isSent()).toBe(true));
            saved.resolve(true);
            await changing;

            const isTakenBack: boolean = used === chosen && setting !== WebViewPermissionSetting.Allow;
            expect(view.calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`, ...isTakenBack ? ["reload"] : []]);
          }
          finally {
            move.resolve(WebViewValues.started);
            await asking;
          }
        });

      it.each(changes.flatMap(([name, change]) => [[false, NEWS, 1], [false, TYPED, 0], [true, NEWS, name === "a permission" ? 1 : 0], [true, TYPED, 0]]
        .map(([isPressed, address, reloads]) => [name, isPressed ? "pressed link" : "script", String(address), change, isPressed === true, Number(reloads)] as const)))(
        "goes on after the wait only on the site, and over a link only to end a device: %s, a %s to %s", async (_name, _by, address, change, isPressed, reloads) => {
          const resumed: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
          const answer: typeof context.answerRequest = context.answerRequest;
          let resumes: number = 0;
          context.answerRequest = (method, parameters) => {
            if (method !== BrowserMethods.resumePage)
              return answer(method, parameters);
            resumes += 1;
            return resumed.promise;
          };
          const tab: PaneTab = await placeAsync(NEWS);
          const view: FakeWebView = viewOf(tab);
          use(tab, WebViewPermission.Camera);
          context.emit(BrowserEvents.listedPages, { held: [tab.id], opened: [], asking: [] });
          const changing: Promise<void> = change(tab);
          try {
            saved.resolve(true);
            await vi.waitFor(() => expect(resumes).toBe(1));
            if (isPressed)
              view.emitOther(WebViewEventKind.LinkPressed, { address });
            view.emit(new ViewStateEvent(address, "News", false, false, false));
          }
          finally {
            resumed.resolve(null);
            await changing;
          }

          expect(view.calls.filter(t => t === "reload")).toHaveLength(reloads);
        });

      const steps: readonly (readonly [string, "goBackAsync" | "goForwardAsync" | "reloadAsync", string])[] = [
        ["a step back", "goBackAsync", "back"], ["a step forward", "goForwardAsync", "forward"], ["a Reload", "reloadAsync", "reload"]
      ];

      it.each(changes.flatMap(([name, change]) => steps.map(([asked, method, call]) => [name, asked, change, method, call] as const)))(
        "doesn't load again on top of what the person asked for meanwhile, though a script loads a page first: %s, %s", async (_name, _asked, change, method, call) => {
          const resumed: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
          const answer: typeof context.answerRequest = context.answerRequest;
          let resumes: number = 0;
          // Only the person's own step is held, so that a reload on top of it would go through.
          context.answerRequest = (name, parameters) => name === BrowserMethods.resumePage && resumes++ === 0 ? resumed.promise : answer(name, parameters);
          const tab: PaneTab = await placeAsync(NEWS);
          context.emit(BrowserEvents.listedPages, { held: [tab.id], opened: [], asking: [] });
          const changing: Promise<void> = change(tab);
          const asking: Promise<WebViewNavigation> = tab.controller[method]();
          viewOf(tab).emit(new ViewStateEvent(`${NEWS}script`, "", true, false, false));
          viewOf(tab).emit(new ViewStateEvent(`${NEWS}script`, "", false, false, false));
          try {
            saved.resolve(true);
            await changing;

            expect(viewOf(tab).calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`]);
          }
          finally {
            resumed.resolve(null);
            await asking;
          }
          expect(viewOf(tab).calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`, call]);
        });

      it.each(changes.flatMap(([name, change]) => moves.map(([asked, ask]) => [name, asked, change, ask] as const)))(
        "leaves a page the person asked for since the change to get it at its next load, though it has loaded: %s, %s", async (_name, _asked, change, ask) => {
          const tab: PaneTab = await placeAsync(NEWS);
          const view: FakeWebView = viewOf(tab);
          const changing: Promise<void> = change(tab);
          const [isSent, asking] = ask(tab, view, Promise.resolve(WebViewValues.started));
          await asking;
          expect(isSent()).toBe(true);
          view.emit(new ViewStateEvent(`${NEWS}two`, "", true, false, false));
          view.emit(new ViewStateEvent(`${NEWS}two`, "", false, false, false));
          saved.resolve(true);
          await changing;

          expect(view.calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`]);
        });

      const settled: typeof changes = changes.slice(0, 3);
      const between: readonly (readonly [string, (typeof moves)[number][1] | null])[] = [["nothing", null], ...moves];

      it.each(settled.flatMap(first => settled.filter(t => t !== first).flatMap(second => between.map(([asked, ask]) => [first[0], second[0], asked, first[1], second[1], ask] as const))))(
        "loads again for each of two settings changed together, unless the person asked for a page between their saves: %s, then %s, with %s between", async (_first, _second, _asked, changeFirst, changeSecond, ask) => {
          const tab: PaneTab = await placeAsync(NEWS);
          const view: FakeWebView = viewOf(tab);
          const first: PromiseWithResolvers<boolean> = saved;
          let isHeld: boolean = false;
          saved = { resolve: first.resolve, reject: first.reject, get promise(): Promise<boolean> { isHeld = true; return first.promise; } };
          const changingFirst: Promise<void> = changeFirst(tab);
          await vi.waitFor(() => expect(isHeld).toBe(true));
          saved = Promise.withResolvers<boolean>();
          const changingSecond: Promise<void> = changeSecond(tab);
          first.resolve(true);
          await changingFirst;
          view.emit(new ViewStateEvent(NEWS, "News", false, false, false));
          expect(view.calls.filter(t => t === "reload")).toHaveLength(1);
          await ask?.(tab, view, Promise.resolve(WebViewValues.started))[1];
          saved.resolve(true);
          await changingSecond;

          expect(view.calls.filter(t => t === "reload")).toHaveLength(Object.isNull(ask) ? 2 : 1);
        });

      it.each(changes)("leaves an address of the same site entered after the change to get it at its next load: %s", async (_name, change) => {
        const tab: PaneTab = await placeAsync(NEWS);
        const changing: Promise<void> = change(tab);
        const entering: Promise<EntryAnswer> = pages.goToAsync(tab, `${NEWS}two`);
        entered.resolve({ kind: "Allowed", origin: new URL(NEWS).origin });
        await entering;
        viewOf(tab).emit(new ViewStateEvent(`${NEWS}two`, "", false, false, false));
        saved.resolve(true);
        await changing;

        expect(viewOf(tab).calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`, `navigate ${NEWS}two`]);
      });

      it.each(changes)("loads the page again after an address of the same site that was entered before the change: %s", async (_name, change) => {
        const tab: PaneTab = await placeAsync(NEWS);
        const entering: Promise<EntryAnswer> = pages.goToAsync(tab, `${NEWS}two`);
        const changing: Promise<void> = change(tab);
        entered.resolve({ kind: "Allowed", origin: new URL(NEWS).origin });
        await entering;
        saved.resolve(true);
        await changing;

        expect(viewOf(tab).calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`, `navigate ${NEWS}two`, "reload"]);
      });

      it.each(changes)("loads another page of the same site again once it is saved, since that may have loaded without it: %s", async (_name, change) => {
        const tab: PaneTab = await placeAsync(NEWS);
        const changing: Promise<void> = change(tab);
        viewOf(tab).emit(new ViewStateEvent(`${NEWS}two`, "Two", false, false, false));
        saved.resolve(true);
        await changing;

        expect(viewOf(tab).calls.filter(t => t !== "mount")).toEqual([`navigate ${NEWS}`, "reload"]);
      });
    });
  });

  describe("openLinkAsync", () => {
    let answer: JsonValue;

    beforeEach(() => {
      answer = { kind: "Allowed", origin: "https://example.com" };
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.resolve(answer) : declared(method, parameters);
    });

    it("allows the link's address on the links workspace, then opens it there in a new tab, which goes to it once it shows", async () => {
      await pages.openAsync("workspace-1", null, null);

      await pages.openLinkAsync("https://example.com/docs");
      const tab: PaneTab = shownOf(await pages.showAsync(lastOpened()));
      await vi.waitFor(() => expect(viewOf(tab).calls).toEqual(["navigate https://example.com/docs"]));

      expect(requestsOf(BrowserMethods.allowTypedAddress)).toEqual([{ profileKey: "links", url: "https://example.com/docs" }]);
      expect(context.opened.map(t => [t.title, t.after])).toEqual([["New tab", null], ["https://example.com/docs", null]]);
      expect(present(surface().views.at(-1), "view").profileKey).toBe("links");
    });

    it("opens a link behind the tab the person is on, and says which tabs are the person's own", async () => {
      await pages.openLinkAsync("https://example.com/behind", true);
      const own: PaneTab = shownOf(await pages.showAsync(lastOpened()));
      const chat: PaneTab = shownOf(await pages.showAsync(await pages.openAsync("workspace-1", null, null)));
      const known: readonly boolean[] = [pages.isOwn(own), pages.isOwn(chat)];
      pages.release(own);

      expect(context.opened.map(t => t.activate)).toEqual([false, undefined]);
      expect(known).toEqual([true, false]);
    });

    it("rejects, opening nothing, when the runtime part refuses the address, so Noldova Desktop opens it in the system's browser", async () => {
      answer = { kind: "Refused", reason: "Local" };

      const opening: Promise<void> = pages.openLinkAsync("http://localhost:3000/");

      await expect(opening).rejects.toBeInstanceOf(LinkRefusedException);
      await expect(opening).rejects.toMatchObject({ name: "LinkRefusedException", reason: "Local" });
      expect(context.opened).toEqual([]);
    });

    it("rejects, opening nothing, when the runtime part's answer isn't one or its request fails", async () => {
      answer = { kind: "maybe" };
      await expect(pages.openLinkAsync("https://example.com/")).rejects.toThrow(TypedAddressAnswerMalformedException);
      context.answerRequest = () => Promise.reject(new Error("The store is closed."));

      await expect(pages.openLinkAsync("https://example.com/")).rejects.toThrow("The store is closed.");
      expect(context.opened).toEqual([]);
    });

    it("rejects, opening nothing, when the part deactivates while the runtime part answers", async () => {
      const { promise, resolve } = Promise.withResolvers<JsonValue>();
      context.answerRequest = () => promise;
      const opening: Promise<void> = pages.openLinkAsync("https://example.com/");
      pages.close();
      resolve(answer);

      await expect(opening).rejects.toThrow(PagesInactiveException);
      expect(context.opened).toEqual([]);
    });
  });
});
