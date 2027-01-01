/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods } from "@noldova/browser.protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PaneState } from "../../../src/app/enums/pane-state.ts";
import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { PopupOffer } from "../../../src/app/models/popup-offer.ts";
import { ViewLoadFailureEvent } from "../../../src/app/models/view-load-failure-event.ts";
import { ViewNewWindowEvent } from "../../../src/app/models/view-new-window-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import type { FakeWebView } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("Pages, with tabs opened behind", () => {
  const LIMIT: number = 10_000;
  let context: WindowContext;
  let pages: Pages;

  function addressOf(index: number): string {
    return `https://example.com/${index}`;
  }

  function openBehind(count: number): readonly string[] {
    return Array.from({ length: count }, (_t, i) => pages.open("workspace-2", addressOf(i), null, null, true));
  }

  // Opens the tab's page, as Noldova Desktop does once it shows the document, out of sight or in the window.
  async function openPageAsync(instance: string): Promise<PaneTab> {
    const tab: PaneTab | null = await pages.showAsync(instance);
    if (Object.isNull(tab))
      throw new MissingPartError("page of the tab");
    return tab;
  }

  function viewOf(tab: PaneTab): FakeWebView {
    const view: FakeWebView | undefined = context.views.views.find(t => t === tab.view);
    if (Object.isUndefined(view))
      throw new MissingPartError("fake view on the tab");
    return view;
  }

  function load(tab: PaneTab, url: string, isLoading: boolean): void {
    viewOf(tab).emit(new ViewStateEvent(url, "", isLoading, false, false));
  }

  beforeEach(() => {
    vi.useFakeTimers();
    context = new WindowContext();
    pages = new Pages(context);
  });

  afterEach(() => {
    pages.close();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("has a tab opened behind load at once, and none that opens in front", () => {
    pages.open("workspace-2", "https://example.com/front");
    const [behind] = openBehind(1);

    expect(context.prepared).toEqual([behind]);
  });

  it("loads three at a time in the order they opened, the next once one has loaded, can't load or was a file", async () => {
    const instances: readonly string[] = openBehind(7);
    const first: readonly string[] = [...context.prepared];
    const tabs: readonly PaneTab[] = await Promise.all(first.map(t => openPageAsync(t)));
    for (const [i, tab] of tabs.entries())
      load(tab, addressOf(i), true);
    const whileLoading: readonly string[] = [...context.prepared];
    const counts: number[] = [];

    for (const [i, tab] of tabs.entries()) {
      if (i === 0)
        load(tab, addressOf(i), false);
      else if (i === 1)
        viewOf(tab).emit(new ViewLoadFailureEvent(addressOf(i), -105, "ERR_NAME_NOT_RESOLVED"));
      else
        load(tab, "", false);
      counts.push(context.prepared.length);
    }

    expect([first, whileLoading]).toEqual([instances.slice(0, 3), instances.slice(0, 3)]);
    expect(tabs.map(t => t.controller.status.state)).toEqual([PaneState.Loaded, PaneState.Failed, PaneState.Empty]);
    expect(counts).toEqual([4, 5, 6]);
    expect(context.prepared).toEqual(instances.slice(0, 6));
  });

  it("gives a place on after ten seconds while its page loads on, and gives it on only once", async () => {
    const instances: readonly string[] = openBehind(6);
    const [first, second] = instances;
    const slow: PaneTab = await openPageAsync(String(first));
    const other: PaneTab = await openPageAsync(String(second));
    load(slow, addressOf(0), true);
    load(other, addressOf(1), true);
    load(other, addressOf(1), false);

    vi.advanceTimersByTime(LIMIT - 1);
    const before: number = context.prepared.length;
    vi.advanceTimersByTime(1);
    const after: number = context.prepared.length;
    load(slow, addressOf(0), false);

    expect([before, after, context.prepared.length]).toEqual([4, 6, 6]);
    expect(slow.controller.status.state).toBe(PaneState.Loaded);
  });

  it("opens the page of a waiting tab the person goes to at once, and never prepares it afterwards", async () => {
    const instances: readonly string[] = openBehind(5);
    const tab: PaneTab = await openPageAsync(String(instances[3]));
    await vi.waitFor(() => expect(viewOf(tab).calls).toEqual([`navigate ${addressOf(3)}`]));

    vi.advanceTimersByTime(LIMIT);

    expect(context.prepared).toEqual([...instances.slice(0, 3), instances[4]]);
  });

  it("gives the place of a tab that closes on, and drops one that closes while it waits", () => {
    const instances: readonly string[] = openBehind(6);

    context.closeByPerson(String(instances[3]));
    const whileWaiting: number = context.prepared.length;
    context.closeByPerson(String(instances[0]));

    expect([whileWaiting, context.prepared]).toEqual([3, [...instances.slice(0, 3), instances[4]]]);
  });

  it("gives the place of a tab that opens no page on", async () => {
    const instances: readonly string[] = openBehind(4);
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.claimPage
      ? Promise.resolve({ agentName: null, isClaimed: false, isHere: false, record: null }) : answer(method, parameters);
    const opening: Promise<PaneTab> = openPageAsync(String(instances[0]));

    // The tab's page opens already, so another request for it finds none to open.
    const none: PaneTab | null = await pages.showAsync(String(instances[0]));
    await opening;

    expect(none).toBeNull();
    expect(context.prepared).toEqual(instances);
  });

  it("prepares no more tabs once the window's part ends", () => {
    openBehind(5);
    pages.close();

    vi.advanceTimersByTime(LIMIT);

    expect(context.prepared).toHaveLength(3);
  });

  it("leaves the tabs from last time until the person goes to them", async () => {
    context.openDocuments = ["0f8fad5b-d9cb-469f-a165-70867728950e", "7c9e6679-7425-40de-944b-e07fc1f90ae7"];

    await pages.reportOpenAsync();

    expect(context.prepared).toEqual([]);
  });

  it("blocks a window that a page nobody has looked at opens by itself, also on a site allowed pop-ups, until its tab was in view", async () => {
    context.settings.set("browser.popupSites", "example.com");
    const [instance] = openBehind(1);
    const tab: PaneTab = await openPageAsync(String(instance));
    load(tab, addressOf(0), false);
    pages.noteView(tab.id, false);

    viewOf(tab).emit(new ViewNewWindowEvent("https://ads.example.com/", false, null));
    const blocked: PopupOffer | null = tab.controller.status.popup;
    const openedBefore: number = context.opened.length;
    pages.noteView(tab.id, true);
    pages.noteView(tab.id, false);
    viewOf(tab).emit(new ViewNewWindowEvent("https://status.example.com/", false, null));

    expect([blocked, openedBefore]).toStrictEqual([new PopupOffer("https://ads.example.com/", null), 1]);
    expect(context.opened.map(t => t.title)).toEqual([addressOf(0), "https://status.example.com/"]);
  });
});
