/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, computed } from "@angular/core";
import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { WebViewDownloadState, WebViewEventKind, WebViewSleepAnswer } from "@noldova/desktop.protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FieldEdit } from "../../../src/app/models/field-edit.ts";
import type { PaneTab } from "../../../src/app/models/pane-tab.ts";
import { ViewFaviconEvent } from "../../../src/app/models/view-favicon-event.ts";
import { ViewLoadFailureEvent } from "../../../src/app/models/view-load-failure-event.ts";
import { ViewStateEvent } from "../../../src/app/models/view-state-event.ts";
import { ViewZoomEvent } from "../../../src/app/models/view-zoom-event.ts";
import type { EntrySuggester } from "../../../src/app/services/entry-suggester.ts";
import { Pages } from "../../../src/app/services/pages.ts";
import { DownloadValues } from "../../fixtures/download-values.fixture.ts";
import { FakeWebView } from "../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

const DOCS: string = "https://docs.example.com/";
const ICON: string = "data:image/png;base64,iVBORw0KGgo=";
const MINUTE: number = 60_000;
const HOUR: number = 60 * MINUTE;

describe("SleepingTabs", () => {
  let context: WindowContext;
  let pages: Pages;

  function viewOf(tab: PaneTab): FakeWebView {
    const view: FakeWebView | undefined = context.views.views.find(t => t === tab.view);
    if (Object.isUndefined(view))
      throw new MissingPartError("fake view on the tab");
    return view;
  }

  async function showAsync(instance: string): Promise<PaneTab> {
    const tab: PaneTab | null = await pages.showAsync(instance);
    if (Object.isNull(tab))
      throw new MissingPartError("shown page");
    viewOf(tab).mount(document.createElement("div"));
    await vi.waitFor(() => expect(viewOf(tab).calls.some(t => t.startsWith("navigate "))).toBe(true));
    return tab;
  }

  async function openAsync(url: string = DOCS, profileKey: string = "links"): Promise<PaneTab> {
    pages.open(profileKey, url);
    const tab: PaneTab = await showAsync(context.opened.at(-1)?.instance ?? "");
    viewOf(tab).emit(new ViewStateEvent(url, "Docs", false, false, false));
    return tab;
  }

  async function passAsync(milliseconds: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(milliseconds);
  }

  function asleep(): readonly string[] {
    return [...pages.sleeping.instances()];
  }

  function dimmed(): readonly unknown[] {
    return context.titles.filter(t => !Object.isUndefined(t.update.dimmed)).map(t => [t.instance, t.update.dimmed]);
  }

  // What the row of the tab's menu shows once the page has answered.
  async function maySleepAsync(tab: PaneTab): Promise<readonly boolean[]> {
    const atFirst: boolean = pages.sleeping.canSleep(tab.id);
    await passAsync(0);
    return [atFirst, pages.sleeping.canSleep(tab.id)];
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    context = new WindowContext();
    pages = new Pages(context);
  });

  afterEach(() => {
    pages.close();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("puts a tab nobody has looked at for an hour to sleep, and opens its page again with its icon, title and zoom as it shows", async () => {
    context.settings.set("browser.saveHistory", false);
    const tab: PaneTab = await openAsync();
    viewOf(tab).emit(new ViewFaviconEvent(ICON));
    viewOf(tab).emit(new ViewZoomEvent(1.5));
    await passAsync(HOUR - MINUTE);
    const before: readonly unknown[] = [asleep(), viewOf(tab).isClosed];
    await passAsync(MINUTE);
    const during: readonly unknown[] = [asleep(), viewOf(tab).isClosed, dimmed(), pages.isWaiting(tab.id)];
    const claims = (): readonly JsonValue[] => context.requests.filter(t => t.method === BrowserMethods.claimPage).map(t => t.parameters);
    const claimed: readonly JsonValue[] = claims();
    const next: PaneTab = await showAsync(tab.id);
    viewOf(next).emit(new ViewStateEvent(DOCS, "Docs", false, false, false));

    expect([before, during]).toEqual([[[], false], [[tab.id], true, [[tab.id, "asleep"]], true]]);
    expect([asleep(), dimmed(), viewOf(next).openings, context.views.options.map(t => t?.sessionKey)]).toEqual([[], [[tab.id, "asleep"], [tab.id, null]], [DOCS], ["page", "page"]]);
    expect([claimed, claims()]).toEqual([[], [{ instance: tab.id }]]);
    expect(viewOf(next).calls).toContain("setZoom 1.5");
    expect(context.requests.filter(t => t.method === BrowserMethods.rememberPage).at(-1)?.parameters).toEqual({ instance: tab.id, profileKey: "links", url: DOCS, image: ICON, title: "Docs" });
    expect(context.requests.some(t => t.method === BrowserMethods.forgetPage)).toBe(false);
  });

  it("leaves a sleeping tab asleep as the person duplicates it, and opens its address in the copy without a history", async () => {
    const tab: PaneTab = await openAsync();
    await passAsync(HOUR);
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readPage
      ? Promise.resolve({ instance: tab.id, profileKey: "links", url: DOCS, title: "Docs" }) : declared(method, parameters);
    const which: JsonValue = { tab: `document/browser.page/${tab.id}` };

    const canCopy: boolean = pages.canDuplicate(which);
    await pages.duplicateAsync(which);
    const copy: PaneTab = await showAsync(context.opened.at(-1)?.instance ?? "");

    expect([canCopy, asleep(), context.opened.at(-1)?.after]).toEqual([true, [tab.id], tab.id]);
    expect([viewOf(copy).openings, context.views.options.at(-1)?.historyOf]).toEqual([[DOCS], undefined]);
  });

  it("opens a page again at the zoom its site has by then, while the zooms of sites are remembered", async () => {
    const tab: PaneTab = await openAsync();
    viewOf(tab).emit(new ViewZoomEvent(1.5));
    await passAsync(HOUR);
    const other: PaneTab = await openAsync();
    viewOf(other).emit(new ViewZoomEvent(1.25));
    const next: PaneTab = await showAsync(tab.id);
    viewOf(next).emit(new ViewStateEvent(DOCS, "Docs", false, false, false));

    // Noldova Desktop gives the page its site's zoom, out of the zooms its view got before its first page.
    expect(viewOf(next).firstZooms?.zoomOf("docs.example.com")).toBe(1.25);
    expect(viewOf(next).calls).not.toContain("setZoom 1.5");
  });

  it("starts the time when a tab was last in view, and takes it from Settings", async () => {
    context.settings.set("browser.sleepAfter", "30");
    const tab: PaneTab = await openAsync();
    pages.sleeping.noteView(tab.id, true);
    await passAsync(2 * HOUR);
    pages.sleeping.noteView(tab.id, false);
    pages.sleeping.noteView(tab.id, false);
    await passAsync(29 * MINUTE);
    const before: readonly string[] = asleep();
    await passAsync(2 * MINUTE);

    expect([before, asleep()]).toEqual([[], [tab.id]]);
  });

  it("opens at the usual zoom again when the page had it, and logs a zoom that wasn't set, by the failure's kind alone", async () => {
    context.settings.set("browser.saveHistory", false);
    const usual: PaneTab = await openAsync();
    const zoomed: PaneTab = await openAsync();
    viewOf(zoomed).emit(new ViewZoomEvent(1.5));
    await passAsync(HOUR + MINUTE);
    vi.spyOn(FakeWebView.prototype, "setZoomAsync").mockRejectedValue(new TypeError("The view went away."));
    await showAsync(usual.id);
    const before: readonly string[] = [...context.logs];
    await showAsync(zoomed.id);
    await vi.waitFor(() => expect(context.logs).toHaveLength(1));

    expect([before, context.logs[0]?.includes("went away"), context.logs[0]?.endsWith("TypeError.")]).toEqual([[], false, true]);
  });

  const awake: readonly (readonly [string, (tab: PaneTab) => void])[] = [
    ["sleeping is off in Settings", () => context.settings.set("browser.tabSleep", false)],
    ["its site stays awake", () => context.settings.set("browser.awakeSites", "https://, example.com")],
    ["it is in view in a window or a group", tab => pages.sleeping.noteView(tab.id, true)],
    ["the address field holds typed text", tab => { tab.hasDraft = () => true; }],
    ["its page didn't load", tab => viewOf(tab).emit(new ViewLoadFailureEvent(DOCS, -105, "ERR_NAME_NOT_RESOLVED"))],
    ["its page loads", tab => viewOf(tab).emit(new ViewStateEvent(DOCS, "Docs", true, false, false))],
    ["its site may use the camera", tab => viewOf(tab).emitOther(WebViewEventKind.PermissionUsed, { origin: "https://docs.example.com", permissions: ["Camera"] })],
    ["a question waits for the person", tab =>
      viewOf(tab).emitOther(WebViewEventKind.PermissionRequested, { id: "question-1", origin: "https://docs.example.com", permissions: ["Camera"], fromPress: true, canRemember: true })],
    ["it waits for the person's security key", tab =>
      viewOf(tab).emitOther(WebViewEventKind.SecurityKeyRequested, { id: "key-1", origin: "https://docs.example.com", frameOrigin: null, accounts: [] })],
    ["it asks whether a link may open another app", tab =>
      viewOf(tab).emitOther(WebViewEventKind.AppLinkRequested, { id: "1", origin: "https://docs.example.com", scheme: "example-meetings", app: "Example Meetings" })],
    ["a file downloads from it", tab => context.webViews.raiseDownload(DownloadValues.of(WebViewDownloadState.Progressing, "download-1", "report.pdf", viewOf(tab).id))],
    ["it is shared with a teammate", tab => context.emit(BrowserEvents.pageShares, { shares: [{ instance: tab.id, session: "session-1", agentName: "Scout", sites: [] }] })],
    ["an agent acts in it", tab => context.emit(BrowserEvents.pageActivity, { instance: tab.id, activity: "5b1c2a7e-3d4f-4e8a-9b0c-1d2e3f4a5b6c", agentName: "Scout", action: "Clicking",
      state: "Acting", box: null, point: null, refusal: null, isHandedOver: false })],
    ["an agent acted in it", tab => context.emit(BrowserEvents.listedPages, { held: [tab.id], opened: [], asking: [] })]
  ];

  it.each(awake)("keeps a tab awake while %s, without asking Noldova Desktop", async (_name, use) => {
    const tab: PaneTab = await openAsync();
    use(tab);
    await passAsync(3 * HOUR);

    expect([asleep(), viewOf(tab).isClosed, viewOf(tab).calls.includes("sleep")]).toEqual([[], false, false]);
  });

  it("logs the entries of the sites that stay awake it can't use by their places alone", async () => {
    context.settings.set("browser.awakeSites", "https://, example.com");
    await openAsync();
    await passAsync(HOUR);

    expect(context.logs).toEqual(["The sites that stay awake ignore the entries that aren't hosts, at 1 in the list."]);
  });

  it("keeps a page of a chat's workspace awake", async () => {
    const tab: PaneTab = await openAsync(DOCS, "workspace-1");
    await passAsync(3 * HOUR);

    expect([asleep(), viewOf(tab).calls.includes("sleep"), await maySleepAsync(tab)]).toEqual([[], false, [false, false]]);
  });

  it("keeps a tab awake while Noldova Desktop knows a reason, asks again a minute later, and logs a view that didn't answer", async () => {
    const tab: PaneTab = await openAsync();
    viewOf(tab).awakeReason = WebViewSleepAnswer.TypedText;
    await passAsync(HOUR);
    const before: readonly unknown[] = [asleep(), viewOf(tab).isClosed, dimmed()];
    viewOf(tab).awakeReason = null;
    viewOf(tab).failNextCall(new TypeError("The view went away."));
    await passAsync(MINUTE);
    const failed: readonly unknown[] = [asleep(), [...context.logs]];
    await passAsync(MINUTE);

    expect([before, failed, asleep()]).toEqual([[[], false, []], [[], ["A tab wasn't put to sleep: TypeError."]], [tab.id]]);
  });

  it("lets the person put a tab to sleep at once, also with sleeping off, once the page said nothing speaks against it", async () => {
    context.settings.set("browser.tabSleep", false);
    const tab: PaneTab = await openAsync();
    viewOf(tab).awakeReason = WebViewSleepAnswer.TypedText;
    const typed: readonly boolean[] = await maySleepAsync(tab);
    viewOf(tab).awakeReason = null;
    const free: readonly boolean[] = await maySleepAsync(tab);
    viewOf(tab).failNextCall(new TypeError("The view went away."));
    const failing: readonly boolean[] = await maySleepAsync(tab);
    pages.sleeping.noteView(tab.id, true);
    const inView: boolean = pages.sleeping.canSleep(tab.id);
    pages.sleeping.noteView(tab.id, false);
    await pages.sleeping.sleepAsync("page-2");
    await pages.sleeping.sleepAsync(tab.id);

    expect([typed, free, failing, inView]).toEqual([[false, false], [false, true], [true, false], false]);
    expect([asleep(), pages.sleeping.canSleep(tab.id)]).toEqual([[tab.id], false]);
  });

  it("offers no sleep for a tab whose view didn't open, and leaves it as it is", async () => {
    context.views.refuseNextOpen(new Error("No views here."));
    const instance: string = pages.open("links", DOCS);
    const tab: PaneTab | null = await pages.showAsync(instance);
    const offered: boolean = pages.sleeping.canSleep(instance);
    await pages.sleeping.sleepAsync(instance);
    await passAsync(MINUTE);

    expect([tab?.view, offered, asleep(), dimmed()]).toEqual([null, false, [], []]);
  });

  it("asks Noldova Desktop again for a tab that closed and came back", async () => {
    const tab: PaneTab = await openAsync();
    const before: readonly boolean[] = await maySleepAsync(tab);
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenClosedPage
      ? Promise.resolve({ instance: tab.id, url: DOCS, title: "Docs", image: null }) : declared(method, parameters);
    context.closeByPerson(tab.id);
    await pages.reopenAsync(tab.id);
    const next: PaneTab = await showAsync(tab.id);
    viewOf(next).emit(new ViewStateEvent(DOCS, "Docs", false, false, false));

    expect([before, await maySleepAsync(next)]).toEqual([[false, true], [false, true]]);
  });

  it("offers the row in a menu that opened while the tab was still in view", async () => {
    const tab: PaneTab = await openAsync();
    pages.sleeping.noteView(tab.id, true);
    const row: Signal<boolean> = computed(() => pages.sleeping.canSleep(tab.id));
    const atFirst: boolean = row();
    pages.sleeping.noteView(tab.id, false);
    const asking: boolean = row();
    await passAsync(0);

    expect([atFirst, asking, row()]).toEqual([false, false, true]);
  });

  it("counts a page that was heard as used, so a silent moment doesn't put its tab to sleep", async () => {
    const tab: PaneTab = await openAsync();
    viewOf(tab).awakeReason = WebViewSleepAnswer.Sound;
    await passAsync(HOUR - MINUTE);
    viewOf(tab).awakeReason = null;
    await passAsync(MINUTE);
    const early: readonly string[] = asleep();
    viewOf(tab).awakeReason = WebViewSleepAnswer.Sound;
    await passAsync(3 * HOUR);
    viewOf(tab).awakeReason = null;
    await passAsync(MINUTE);
    const late: readonly string[] = asleep();
    await passAsync(HOUR - 2 * MINUTE);
    const before: readonly string[] = asleep();
    await passAsync(MINUTE);

    expect([early, late, before, asleep()]).toEqual([[], [], [], [tab.id]]);
  });

  it("counts a page whose video is in the small window as used, so its time starts again once the video leaves it", async () => {
    const tab: PaneTab = await openAsync();
    viewOf(tab).awakeReason = WebViewSleepAnswer.PictureInPicture;
    await passAsync(3 * HOUR);
    viewOf(tab).awakeReason = null;
    await passAsync(HOUR - MINUTE);
    const before: readonly string[] = asleep();
    await passAsync(MINUTE);

    expect([before, asleep()]).toEqual([[], [tab.id]]);
  });

  it("asks a page that refuses to close again only once its time is over anew", async () => {
    const tab: PaneTab = await openAsync();
    const countAsks = (): number => viewOf(tab).calls.filter(t => t === "sleep").length;
    viewOf(tab).awakeReason = WebViewSleepAnswer.RefusesToClose;
    await passAsync(2 * HOUR - MINUTE);
    const before: number = countAsks();
    await passAsync(MINUTE);

    expect([before, countAsks(), asleep()]).toEqual([1, 2, []]);
  });

  it("looks no more at a tab the person put to sleep before its time was over", async () => {
    const tab: PaneTab = await openAsync();
    const other: PaneTab = await openAsync();
    await pages.sleeping.sleepAsync(tab.id);
    await passAsync(HOUR - MINUTE);

    expect([asleep(), viewOf(tab).calls.filter(t => t === "sleep" || t === "findAwakeReason")]).toEqual([[tab.id], ["sleep"]]);
    expect(viewOf(other).isClosed).toBe(false);
  });

  it("offers a sleeping tab in the address field's list with its title and icon, and selects it there", async () => {
    const tab: PaneTab = await openAsync();
    viewOf(tab).emit(new ViewFaviconEvent(ICON));
    const untitled: PaneTab = await openAsync();
    viewOf(untitled).emit(new ViewStateEvent("https://garden.example.org/", "", false, false, false));
    await passAsync(HOUR + MINUTE);
    const typing: PaneTab = await openAsync("https://news.example.net/");
    const suggester: EntrySuggester = pages.suggesterFor(typing);
    suggester.type(new FieldEdit("docs", "insertText", "docs", false, true));
    const offered: readonly unknown[] = suggester.rows().filter(t => t.value === tab.id).map(t => [t.choice.label.includes("Docs"), t.choice.image]);
    pages.showTab(tab.id);
    pages.showTab(untitled.id);

    expect([asleep(), offered]).toEqual([[tab.id, untitled.id], [[true, ICON]]]);
    expect(context.opened.slice(-2).map(t => [t.instance, t.title])).toEqual([[tab.id, "Docs"], [untitled.id, "https://garden.example.org/"]]);
  });

  it("asks anew each second while a menu shows its row, and once more as it opens later", async () => {
    context.settings.set("browser.tabSleep", false);
    const tab: PaneTab = await openAsync();
    const row: Signal<boolean> = computed(() => pages.sleeping.canSleep(tab.id));
    const readAsync = async (): Promise<boolean> => {
      row();
      await passAsync(0);
      return row();
    };
    viewOf(tab).awakeReason = WebViewSleepAnswer.Sound;
    const playing: boolean = await readAsync();
    viewOf(tab).awakeReason = null;
    await passAsync(1000);
    const quiet: boolean = await readAsync();
    tab.hasDraft = () => true;
    await passAsync(1000);
    const typed: boolean = await readAsync();
    tab.hasDraft = () => false;
    await passAsync(HOUR / 2);
    const later: boolean = await readAsync();
    const asked: number = viewOf(tab).calls.filter(t => t === "findAwakeReason").length;
    await passAsync(MINUTE);

    expect([playing, quiet, typed, later, viewOf(tab).calls.filter(t => t === "findAwakeReason").length - asked]).toEqual([false, true, false, true, 0]);
  });

  it("asks a tab to sleep once at a time, and leaves one alone that closes meanwhile", async () => {
    const tab: PaneTab = await openAsync();
    const { promise, resolve } = Promise.withResolvers<void>();
    viewOf(tab).sleepWait = promise;
    const sleeping: Promise<void> = pages.sleeping.sleepAsync(tab.id);
    await pages.sleeping.sleepAsync(tab.id);
    const calls: readonly string[] = viewOf(tab).calls.filter(t => t === "sleep");
    context.closeByPerson(tab.id);
    resolve();
    await sleeping;

    expect([calls, asleep(), dimmed(), pages.isWaiting(tab.id)]).toEqual([["sleep"], [], [], false]);
  });

  it("closes a sleeping tab with the title it had, and leaves one that moved to another window to that window", async () => {
    const closed: PaneTab = await openAsync();
    const moved: PaneTab = await openAsync();
    await passAsync(HOUR + MINUTE);
    const before: number = asleep().length;
    context.closeByPerson(closed.id);
    pages.releaseAsleep(moved.id);
    pages.releaseAsleep("page-3");
    const forgotten: readonly JsonValue[] = context.requests.filter(t => t.method === BrowserMethods.forgetPage).map(t => t.parameters);

    expect([before, forgotten, asleep(), pages.isWaiting(moved.id)]).toEqual([2, [{ instance: closed.id, title: "Docs" }], [], false]);
  });

  it("looks at the tabs only while one is open", async () => {
    const before: number = vi.getTimerCount();
    const tab: PaneTab = await openAsync();
    const during: number = vi.getTimerCount();
    pages.release(tab);
    await passAsync(MINUTE);

    expect([before, during, vi.getTimerCount()]).toEqual([0, 1, 0]);
  });
});
