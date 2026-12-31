/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, ClosedPage, KeptTabGroup, PageRequest } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PaneState } from "../../../src/app/enums/pane-state.ts";
import { PagesInactiveException } from "../../../src/app/exceptions/pages-inactive.exception.ts";
import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import type { FakeWebView } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("Pages' copies of tabs", () => {
  const URL_SHOWN: string = "https://docs.example/a";
  const ROUTER: string = "http://192.168.1.20/setup";
  const RESTORED: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
  let context: WindowContext;
  let pages: Pages;
  let declared: WindowContext["answerRequest"];

  function shownOf(tab: PaneTab | null): PaneTab {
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

  function argumentsOf(instance: string): JsonValue {
    return { tab: `document/browser.page/${instance}` };
  }

  async function openAsync(url: string, profileKey: string = "links"): Promise<PaneTab> {
    const tab: PaneTab = shownOf(await pages.showAsync(pages.open(profileKey, url)));
    await vi.waitFor(() => expect(viewOf(tab).calls).toContain(`navigate ${url}`));
    viewOf(tab).emit(new ViewStateEvent(url, "Docs", false, true, false));
    return tab;
  }

  async function duplicateAsync(instance: string): Promise<PaneTab> {
    await pages.duplicateAsync(argumentsOf(instance));
    return shownOf(await pages.showAsync(context.opened.at(-1)?.instance ?? ""));
  }

  function answerRecord(url: string): void {
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage
      ? Promise.resolve({ instance: PageRequest.fromJson(parameters).instance, profileKey: "links", url, title: "Docs" }) : declared(method, parameters);
  }

  function openings(): JsonValue[] {
    return context.requests.filter(t => t.method === BrowserMethods.openFromPage).map(t => t.parameters);
  }

  beforeEach(() => {
    context = new WindowContext();
    declared = context.answerRequest;
    pages = new Pages(context);
  });

  it("opens a copy right beside the tab, with its history and the focus in its page, and leaves the first tab as it is", async () => {
    const tab: PaneTab = await openAsync(URL_SHOWN);
    const calls: readonly string[] = [...viewOf(tab).calls];

    const copy: PaneTab = await duplicateAsync(tab.id);
    await vi.waitFor(() => expect(viewOf(copy).openings).toEqual([URL_SHOWN]));

    expect(context.opened.slice(1).map(t => [t.title, t.after, t.marker, t.activate])).toEqual([[URL_SHOWN, tab.id, null, undefined]]);
    expect(context.views.options.map(t => [t?.historyOf, t?.keepsFormText])).toEqual([[undefined, true], [viewOf(tab).id, true]]);
    expect([pages.takeFocus(copy.id), viewOf(copy).keptAsking, viewOf(copy).openedLocal, viewOf(tab).calls]).toEqual([true, [], [], calls]);
    expect(copy.id).not.toBe(tab.id);
  });

  it.each([
    ["a closed group", BrowserMethods.reopenTabGroup, (page: ClosedPage) => new KeptTabGroup("1", "Garden", "Green", [page], 5).toJson(), (tab: PaneTab) => pages.reopenGroupAsync("1", tab)],
    ["a closed tab", BrowserMethods.reopenClosedPage, (page: ClosedPage) => page.toJson(), (tab: PaneTab) => pages.reopenAsync(null, tab)],
    ["one tab of a closed group", BrowserMethods.openTabGroupPage, (page: ClosedPage) => page.toJson(), (tab: PaneTab) => pages.openKeptPageAsync(RESTORED, tab)]
  ] as const)("keeps a copy whose first load ended empty, and opens %s right beside it", async (_, method, answer, openAgainAsync) => {
    const tab: PaneTab = await openAsync(URL_SHOWN);
    const copy: PaneTab = await duplicateAsync(tab.id);
    await vi.waitFor(() => expect(viewOf(copy).openings).toEqual([URL_SHOWN]));
    viewOf(copy).emit(new ViewStateEvent("", "", true, false, false));
    viewOf(copy).emit(new ViewStateEvent("", "", false, false, false));
    await vi.waitFor(() => expect(copy.startAddress()).toBeNull());
    const state: PaneState = copy.controller.status.state;
    const page: JsonValue = answer(new ClosedPage(RESTORED, "https://example.com/pricing", "Pricing", null));
    context.answerRequest = (asked, parameters) => asked === method ? Promise.resolve(page) : declared(asked, parameters);

    await openAgainAsync(copy);

    expect([state, context.closed, context.opened.find(t => t.instance === RESTORED)?.after]).toEqual([PaneState.Empty, [], copy.id]);
  });

  it("keeps the copy's pages for the next start under its own tab, never the first one's, and none of a copy in a chat's workspace", async () => {
    const tab: PaneTab = await openAsync(URL_SHOWN);
    const chat: PaneTab = await openAsync(URL_SHOWN, "workspace-1");

    const copy: PaneTab = await duplicateAsync(tab.id);
    const chatCopy: PaneTab = await duplicateAsync(chat.id);

    expect([tab, chat, copy, chatCopy].map(t => viewOf(t).pane.instance)).toEqual([tab.id, chat.id, copy.id, chatCopy.id]);
    expect(context.views.options.map(t => [t?.sessionKey, t?.startsFresh])).toEqual([["page", false], [undefined, undefined], ["page", false], [undefined, undefined]]);
  });

  it("brings back the pages of a copy that waited for the person as they reload it, and loads its address anew once it showed", async () => {
    answerRecord(ROUTER);
    context.answer("isBrowserApp", true);
    const waiting: PaneTab = await duplicateAsync(RESTORED);
    viewOf(waiting).mount(document.createElement("div"));
    await waiting.controller.reloadAsync();
    answerRecord(URL_SHOWN);
    const copy: PaneTab = await duplicateAsync(RESTORED);
    viewOf(copy).mount(document.createElement("div"));
    await vi.waitFor(() => expect(copy.controller.status.state).toBe(PaneState.Loaded));
    await copy.controller.navigateAsync(URL_SHOWN, true);

    expect([viewOf(waiting).openings, viewOf(waiting).openedLocal, viewOf(copy).openings, viewOf(copy).asked]).toEqual([[ROUTER], [ROUTER], [URL_SHOWN], [URL_SHOWN]]);
  });

  it("opens a copy of a tab a page led to an address on this computer or its network as a page's choice, waiting or not, and of one the person opened as theirs", async () => {
    context.answer("isBrowserApp", true);
    const answers: unknown[] = [];
    for (const isLed of [false, true]) {
      const tab: PaneTab = shownOf(await pages.showAsync(pages.open("links", null)));
      viewOf(tab).mount(document.createElement("div"));
      if (isLed)
        viewOf(tab).emit(new ViewStateEvent(ROUTER, "Router", false, true, false));
      else
        await tab.controller.navigateAsync(ROUTER, true, true);
      const copy: PaneTab = await duplicateAsync(tab.id);
      viewOf(copy).mount(document.createElement("div"));
      await vi.waitFor(() => expect(copy.controller.status.url).toBe(ROUTER));

      context.answerRequest = (method, parameters) => method === BrowserMethods.readPage
        ? Promise.resolve({ instance: PageRequest.fromJson(parameters).instance, profileKey: "links", url: ROUTER, title: "Router", isLed }) : declared(method, parameters);
      const waiting: PaneTab = await duplicateAsync(RESTORED);
      viewOf(waiting).mount(document.createElement("div"));
      const waits: boolean = waiting.controller.status.isWaiting;
      await waiting.controller.reloadAsync();
      context.answerRequest = declared;
      answers.push([viewOf(copy).openedLocal, viewOf(copy).led, waits, viewOf(waiting).openedLocal, viewOf(waiting).led]);
    }

    const led: unknown = [[ROUTER, null, null]];
    expect(answers).toEqual([[[ROUTER], [], true, [ROUTER], []], [[], led, true, [], led]]);
  });

  it("tries the pages of a copy that was refused once more before the next address, so they are behind it", async () => {
    const next: string = "https://next.example/";
    answerRecord(URL_SHOWN);
    context.views.script(URL_SHOWN, { kind: "refuse" });
    const copy: PaneTab = await duplicateAsync(RESTORED);
    viewOf(copy).mount(document.createElement("div"));
    await vi.waitFor(() => expect(copy.controller.status.state).toBe(PaneState.Refused));

    await copy.controller.navigateAsync(next, true);

    expect([viewOf(copy).openings, viewOf(copy).asked]).toEqual([[URL_SHOWN, URL_SHOWN], [next]]);
  });

  it("tells the runtime part which tab the copy is of before it opens and again once it has the history, so an agent's tab has an agent's copy", async () => {
    const tab: PaneTab = await openAsync(URL_SHOWN);

    const copy: PaneTab = await duplicateAsync(tab.id);

    expect(openings()).toEqual([{ instance: copy.id, opener: tab.id }, { instance: copy.id, opener: tab.id }]);
  });

  it("asks again for what a page may use in the copy of a tab that asks again, also where the person typed the address, and in a chat's page", async () => {
    const tab: PaneTab = await openAsync(URL_SHOWN);
    context.emit(BrowserEvents.listedPages, { held: [], opened: [], asking: [tab.id] });
    const chat: PaneTab = await openAsync(URL_SHOWN, "workspace-1");

    const copies: readonly PaneTab[] = [await duplicateAsync(tab.id), await duplicateAsync(chat.id)];

    await vi.waitFor(() => expect(copies.map(t => viewOf(t).keptAsking)).toEqual([[URL_SHOWN], [URL_SHOWN]]));
    expect(copies.map(t => viewOf(t).profileKey)).toEqual(["links", "workspace-1"]);
  });

  it("opens the kept page of a tab the window hasn't shown yet, without a history, and nothing when none is kept", async () => {
    answerRecord(URL_SHOWN);
    const copy: PaneTab = await duplicateAsync(RESTORED);
    await vi.waitFor(() => expect(viewOf(copy).openings).toEqual([URL_SHOWN]));
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage ? Promise.resolve(null) : declared(method, parameters);
    await pages.duplicateAsync(argumentsOf(RESTORED));
    answerRecord("");
    await pages.duplicateAsync(argumentsOf(RESTORED));

    expect([context.opened.map(t => t.after), context.views.options.map(t => t?.historyOf), openings()])
      .toEqual([[RESTORED], [undefined], [{ instance: copy.id, opener: RESTORED }]]);
  });

  it("opens an address on the network in the copy as in the tab: at once where the page shows, and only on Reload where it still waits", async () => {
    context.answer("isBrowserApp", true);
    const tab: PaneTab = await openAsync(ROUTER);
    viewOf(tab).mount(document.createElement("div"));
    await tab.controller.navigateAsync(ROUTER, true, true);
    const copy: PaneTab = await duplicateAsync(tab.id);
    await vi.waitFor(() => expect(viewOf(copy).openings).toEqual([ROUTER]));
    answerRecord(ROUTER);
    const waiting: PaneTab = await duplicateAsync(RESTORED);
    const next: PaneTab = await duplicateAsync(waiting.id);

    expect([viewOf(copy).openedLocal, copy.controller.status.isWaiting]).toEqual([[ROUTER], false]);
    expect([waiting, next].map(t => [t.controller.status.isWaiting, t.controller.status.title, viewOf(t).calls])).toEqual([[true, "Docs", []], [true, "Docs", []]]);
  });

  it("opens nothing when the runtime part doesn't take where the copy comes from, nor once the part closed", async () => {
    const tab: PaneTab = await openAsync(URL_SHOWN);
    const refusal: TypeError = new TypeError("Disconnected.");
    context.answerRequest = (method, parameters) => method === BrowserMethods.openFromPage ? Promise.reject(refusal) : declared(method, parameters);
    await expect(pages.duplicateAsync(argumentsOf(tab.id))).rejects.toBe(refusal);
    context.answerRequest = declared;
    const closing: Promise<void> = pages.duplicateAsync(argumentsOf(tab.id));
    pages.close();

    await expect(closing).rejects.toThrow(PagesInactiveException);
    expect(context.opened).toHaveLength(1);
  });

  it("shows no page in the copy when the runtime part doesn't take it once it has the history, and closes its view", async () => {
    const tab: PaneTab = await openAsync(URL_SHOWN);
    await pages.duplicateAsync(argumentsOf(tab.id));
    context.answerRequest = (method, parameters) => method === BrowserMethods.openFromPage ? Promise.reject(new TypeError("Disconnected.")) : declared(method, parameters);

    const copy: PaneTab = shownOf(await pages.showAsync(context.opened.at(-1)?.instance ?? ""));

    expect([copy.view, context.views.views.map(t => t.isClosed), context.logs.length]).toEqual([null, [false, true], 1]);
  });

  it("copies the page with the focus from a key, and the only page that shows from the command list", async () => {
    const [first, second]: readonly PaneTab[] = [await openAsync(URL_SHOWN), await openAsync("https://docs.example/b")];
    const elements: readonly HTMLElement[] = [first, second].map(t => {
      const element: HTMLElement = document.createElement("div");
      element.className = "nol-browser-page";
      element.dataset["instance"] = t?.id ?? "";
      element.tabIndex = 0;
      element.textContent = "Page";
      document.body.append(element);
      return element;
    });
    try {
      const whenBothShow: boolean = pages.canDuplicate(null);
      elements[1]?.focus();
      await pages.duplicateAsync(null);
      elements[1]?.blur();
      elements[1]?.style.setProperty("visibility", "hidden");
      await pages.duplicateAsync(null);

      expect([whenBothShow, pages.canDuplicate(null), context.opened.slice(2).map(t => t.after)]).toEqual([false, true, [second?.id, first?.id]]);
    }
    finally {
      for (const element of elements)
        element.remove();
    }
  });

  it("says so when Noldova Desktop doesn't open the copy, and keeps nothing of it", async () => {
    const tab: PaneTab = await openAsync(URL_SHOWN);
    const refusal: Error = new Error("The title is blank.");
    vi.spyOn(context, "openDocument").mockImplementation(() => {
      throw refusal;
    });

    await expect(pages.duplicateAsync(argumentsOf(tab.id))).rejects.toBe(refusal);

    expect(context.views.views).toHaveLength(1);
  });

  it.each([[URL_SHOWN, true], ["", false]])("can copy a tab from last time that hasn't shown yet only when it has a page: %s", async (url, canCopy) => {
    answerRecord(url);
    context.openDocuments = [RESTORED];
    const before: boolean = pages.canDuplicate(argumentsOf(RESTORED));
    await pages.reportOpenAsync();
    const reported: boolean = pages.canDuplicate(argumentsOf(RESTORED));
    const kept: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: true, record: { instance: RESTORED, profileKey: "links", url } }) : kept(method, parameters);
    const tab: PaneTab = shownOf(await pages.showAsync(RESTORED));
    if (canCopy)
      viewOf(tab).emit(new ViewStateEvent(url, "Docs", false, false, false));
    const shown: boolean = pages.canDuplicate(argumentsOf(RESTORED));
    pages.release(tab);
    const released: boolean = pages.canDuplicate(argumentsOf(RESTORED));
    context.closeByPerson(RESTORED);

    expect([before, reported, shown, released, pages.canDuplicate(argumentsOf(RESTORED))]).toEqual([false, canCopy, canCopy, canCopy, false]);
  });

  it("can copy a tab with a page, and none that is empty, has no view, shows in another window, isn't known or isn't a page", async () => {
    const shown: PaneTab = await openAsync(URL_SHOWN);
    const empty: PaneTab = shownOf(await pages.showAsync(pages.open("links", null)));
    context.views.refuseNextOpen(new Error("No views here."));
    const viewless: PaneTab = shownOf(await pages.showAsync(pages.open("links", URL_SHOWN)));
    const elsewhere: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    answerRecord(URL_SHOWN);
    const kept: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null }) : kept(method, parameters);
    await pages.showAsync(elsewhere);

    expect([shown.id, RESTORED, empty.id, viewless.id, elsewhere].map(t => pages.canDuplicate(argumentsOf(t)))).toEqual([true, false, false, false, false]);
    expect([null, { tab: "document/browser.history" }].map(t => pages.canDuplicate(t))).toEqual([false, false]);
    await pages.duplicateAsync(null);
    expect(context.opened).toHaveLength(3);
  });
});
