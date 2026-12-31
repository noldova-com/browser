/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods, PageRequest } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FieldEdit } from "../../../src/app/models/field-edit.ts";
import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import type { EntrySuggester } from "../../../src/app/services/entry-suggester.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import type { FakeWebView } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const DOCS: string = "https://docs.example.com/";

describe("Pages' tabs that move to another window", () => {
  let context: WindowContext;
  let pages: Pages;

  function shownOf(tab: PaneTab | null): PaneTab {
    if (Object.isNull(tab))
      throw new MissingPartError("shown page");
    return tab;
  }

  function viewOf(tab: PaneTab): FakeWebView {
    const view: FakeWebView | undefined = context.views.views.find(t => t === tab.view);
    if (Object.isUndefined(view))
      throw new MissingPartError("fake view on the tab");
    return view;
  }

  async function openAsync(url: string, profileKey: string = "links"): Promise<PaneTab> {
    const tab: PaneTab = shownOf(await pages.showAsync(pages.open(profileKey, url)));
    viewOf(tab).mount(document.createElement("div"));
    viewOf(tab).emit(new ViewStateEvent(url, "Docs", false, false, false));
    return tab;
  }

  function requestsOf(method: string): readonly JsonValue[] {
    return context.requests.filter(t => t.method === method).map(t => t.parameters);
  }

  // The tabs of this window that the address field offers for the word.
  function offered(typing: PaneTab): readonly string[] {
    const suggester: EntrySuggester = pages.suggesterFor(typing);
    suggester.type(new FieldEdit("docs", "insertText", "docs", false, true));
    return suggester.rows().map(t => t.value);
  }

  // The tab goes as its component does, once the other window has it.
  function takeAway(tab: PaneTab): void {
    context.takeAway(tab.id);
    pages.release(tab);
    pages.releaseAsleep(tab.id);
  }

  beforeEach(() => {
    context = new WindowContext();
    pages = new Pages(context);
  });

  afterEach(() => {
    pages.close();
    vi.restoreAllMocks();
  });

  it("tells the runtime part of a tab about to move, with the page it was to open, and as a new tab of the person's own when it knows none", async () => {
    const chat: PaneTab = await openAsync(DOCS, "workspace-1");

    await context.leaveAsync(chat.id);
    await context.leaveAsync("restored");

    expect(requestsOf(BrowserMethods.leavePage)).toEqual([{ instance: chat.id, profileKey: "workspace-1", url: DOCS }, { instance: "restored", profileKey: "links", url: "" }]);
  });

  it("lets no tab go that the runtime part wasn't told of, and listens no more once the part closes", async () => {
    const tab: PaneTab = await openAsync(DOCS);
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.leavePage ? Promise.reject(new TypeError("The runtime part went away.")) : declared(method, parameters);

    await expect(context.leaveAsync(tab.id)).rejects.toThrow(TypeError);
    pages.close();

    expect(context.activeCallsOf("onDocumentLeaving")).toEqual([]);
  });

  it("keeps nothing of a tab that moved away, and leaves its record to the other window", async () => {
    const tab: PaneTab = await openAsync(DOCS);
    const behind: string = pages.open("links", "https://docs.example.org/");
    const typing: PaneTab = await openAsync("https://news.example.net/");
    const before: readonly string[] = offered(typing);
    const remembered: number = requestsOf(BrowserMethods.rememberPage).length;

    await Promise.all([tab.id, behind].map(t => context.leaveAsync(t)));
    const leaving: readonly string[] = offered(typing);
    context.takeAway(behind);
    const partly: readonly string[] = offered(typing);
    takeAway(tab);

    expect([before, leaving, partly, offered(typing)].map(t => [tab.id, behind].filter(u => t.includes(u)))).toEqual([[tab.id, behind], [tab.id, behind], [tab.id], []]);
    expect([pages.isWaiting(behind), requestsOf(BrowserMethods.forgetPage), requestsOf(BrowserMethods.rememberPage).length - remembered, context.closed]).toEqual([false, [], 0, []]);
  });

  it("keeps a tab that stayed after all as it was", async () => {
    const tab: PaneTab = await openAsync(DOCS);
    const behind: string = pages.open("links", "https://docs.example.org/");

    await Promise.all([tab.id, behind].map(t => context.leaveAsync(t)));
    pages.releaseAsleep("other");

    expect([pages.isShown(tab), viewOf(tab).isClosed, pages.isWaiting(behind)]).toEqual([true, false, true]);
  });

  it("takes in every tab of a group that moved here once one of them shows: the address field offers it, its icon comes and goes with the browsing data, and its agent counts", async () => {
    const image: string = "data:image/png;base64,iVBORw0KGgo=";
    const agentPages = (): string => context.statusBarItems.map(t => t.state().text).join();
    await pages.start.startAsync();
    const typing: PaneTab = await openAsync("https://news.example.net/");
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: { instance: "front", profileKey: "links", url: "https://front.example.com/" } })
      : method === BrowserMethods.readPage ? Promise.resolve({ instance: "behind", profileKey: "links", url: DOCS, image, title: "Docs" })
        : method === BrowserMethods.holdPages ? Promise.resolve({ agents: [{ agentName: "Helper", instance: "behind" }], refused: [] }) : declared(method, parameters);
    context.openDocuments = [typing.id, "front", "behind"];
    const reported: number = requestsOf(BrowserMethods.holdPages).length;

    const shown: PaneTab = shownOf(await pages.showAsync("front"));

    await vi.waitFor(() => expect(offered(typing)).toContain("behind"));
    expect(requestsOf(BrowserMethods.holdPages).slice(reported)).toEqual([{ instances: ["behind"] }]);
    const images = (): readonly unknown[] => context.titles.filter(t => t.instance === "behind" && !Object.isUndefined(t.update.image)).map(t => t.update.image);
    const before: readonly unknown[] = images();
    context.emit(BrowserEvents.iconsCleared, "links");
    expect([before, images()]).toEqual([[image], [image, null]]);
    expect(agentPages()).toContain("Helper");
    expect(pages.isShown(shown)).toBe(true);
  });

  it("asks nothing more for a tab that moved here alone, or while the open tabs aren't known, and logs it when they can't be read", async () => {
    await pages.start.startAsync();
    const reported: number = requestsOf(BrowserMethods.holdPages).length;
    context.openDocuments = ["one"];
    await pages.showAsync("one");
    context.openDocuments = null;
    await pages.showAsync("two");
    context.openDocuments = new TypeError("The window went away.");
    await pages.showAsync("three");

    await vi.waitFor(() => expect(context.logs).toHaveLength(1));
    expect(requestsOf(BrowserMethods.holdPages)).toHaveLength(reported);
  });

  it("opens the page of a tab that moved here again from what the runtime part keeps, and of one that stayed without being seen", async () => {
    const back: PaneTab = await openAsync(DOCS);
    const unseen: string = pages.open("workspace-1", "https://docs.example.org/");
    const records: ReadonlyMap<string, JsonValue> = new Map<string, JsonValue>([
      [back.id, { instance: back.id, profileKey: "links", url: "https://docs.example.com/later" }], [unseen, { instance: unseen, profileKey: "workspace-1", url: "https://docs.example.org/" }]
    ]);
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: true, isHere: false, record: records.get(PageRequest.fromJson(parameters).instance) ?? null }) : declared(method, parameters);
    await context.leaveAsync(back.id);
    await context.leaveAsync(unseen);
    takeAway(back);
    context.bringBack(back.id);
    await context.leaveAsync(back.id);

    const again: PaneTab = shownOf(await pages.showAsync(back.id));
    const seen: PaneTab = shownOf(await pages.showAsync(unseen));
    for (const view of [viewOf(again), viewOf(seen)])
      view.mount(document.createElement("div"));

    await vi.waitFor(() => expect([again, seen].map(t => viewOf(t).calls.filter(u => u.startsWith("navigate ")))).toEqual([["navigate https://docs.example.com/later"], ["navigate https://docs.example.org/"]]));
    expect(requestsOf(BrowserMethods.claimPage)).toEqual([{ instance: back.id }, { instance: unseen }]);
  });
});
