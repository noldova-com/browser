/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockingState, type PageBlocking } from "@noldova/browser.protocol";
import type { JsonObject } from "@noldova/context.json";
import { WebViewDocument, WebViewFailure, WebViewFailureKind, type WebViewInjection, WebViewRequest, WebViewResourceType, WebViewVerdict } from "@noldova/desktop.protocol";
import { WebViewFailureException } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FilterText } from "../../src/models/filter-text.ts";
import { FilterTexts } from "../../src/models/filter-texts.ts";
import { AdBlockEngine } from "../../src/services/ad-block-engine.ts";
import { AdBlocker } from "../../src/services/ad-blocker.ts";
import { FilterCompiler } from "../../src/services/filter-compiler.ts";
import { TrackingProtection } from "../../src/services/tracking-protection.ts";
import { BrowserContext } from "../fixtures/desktop-fakes.fixture.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

const PAGE: string = "https://news.example";

class Bench {
  public readonly context: BrowserContext;
  public readonly told: PageBlocking[] = [];
  public readonly blocker: AdBlocker;
  public readonly tracking: TrackingProtection;
  // Empty until the blocker is there, as Noldova Desktop reports the views only then, one after another.
  public readonly views: ScriptedViews = new ScriptedViews([]);
  private ready: Promise<void> | null = null;
  private load: number = 0;
  public engine: AdBlockEngine | null = AdBlockEngine.read(FilterCompiler.compile(new FilterTexts([new FilterText("||ads.example^\n||own.example^$domain=frame.example\n##.ad-box\nnews.example##+js(mark, first)")], FilterServer.scriptlets)));

  public constructor() {
    this.views.instances.set("view-1", "one");
    this.context = new BrowserContext(this.views);
    this.context.settingValues.set("browser.blockAds", true);
    this.tracking = new TrackingProtection(this.context.webViews, this.context.settings, this.context.log);
    this.blocker = new AdBlocker(this.context.webViews, this.context.settings, () => this.engine, this.tracking, t => this.told.push(t));
    for (const view of ["view-1", "view-2"]) {
      this.views.open(view, "workspace-1");
      this.blocker.follow(view);
    }
  }

  public judge(url: string, pageOrigin: string = PAGE, frameOrigin: string | null = pageOrigin, view: string = "view-1"): WebViewVerdict {
    return this.blocker.judge(new WebViewRequest(view, url, WebViewResourceType.Script, pageOrigin, frameOrigin));
  }

  public async openAsync(url: string = `${PAGE}/story`, view: string = "view-1"): Promise<WebViewInjection | null> {
    const injection: WebViewInjection | null = await this.loadAsync(url, view);
    this.show({ url }, view);
    return injection;
  }

  public judgePopUp(url: string, pageOrigin: string, frameOrigin: string | null = pageOrigin): WebViewVerdict {
    return this.blocker.judge(new WebViewRequest("view-1", url, WebViewResourceType.Script, pageOrigin, frameOrigin, true));
  }

  public loadPopUpAsync(url: string): Promise<WebViewInjection | null> {
    return this.blocker.injectAsync(new WebViewDocument("view-1", url, true));
  }

  // Asks for a page the engine doesn't show yet, or never does, as for a download.
  public async loadAsync(url: string, view: string = "view-1"): Promise<WebViewInjection | null> {
    this.ready ??= this.tracking.applyAsync("workspace-1");
    await this.ready;
    this.start(view);
    return this.blocker.injectAsync(new WebViewDocument(view, url));
  }

  // The engine's word that a load starts, long before a slow server lets its page show.
  public start(view: string = "view-1"): void {
    this.load++;
    this.views.emitProtocolEvent(view, "Page.frameStartedNavigating", { frameId: "F1", loaderId: `L${this.load}`, navigationType: "differentDocument" });
  }

  public show(frame: JsonObject, view: string = "view-1"): void {
    this.views.emitProtocolEvent(view, "Page.frameNavigated", { frame: { id: "F1", loaderId: `L${this.load}`, ...frame } });
  }

  public get pending(): readonly boolean[] {
    return ["one", "two"].map(t => this.blocker.read(t).isTrackingPending);
  }

  public async chooseAsync(name: string, value: string | boolean): Promise<void> {
    this.context.settingValues.set(name, value);
    this.tracking.readSettings();
    this.blocker.tellAll();
    await this.tracking.applyAsync("workspace-1");
  }

  public get shown(): readonly unknown[] {
    const { state, count } = this.blocker.read("one");
    return [state, count];
  }

  public change(name: string, value: string | boolean): void {
    this.context.settingValues.set(name, value);
    this.blocker.readSettings();
  }
}

describe("AdBlocker", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("blocks a listed request, counts it on its page and tells the window once for many", async () => {
    const bench: Bench = new Bench();
    await bench.openAsync();

    const verdicts: readonly WebViewVerdict[] = [bench.judge("https://ads.example/a.js"), bench.judge("https://ads.example/b.js"), bench.judge("https://news.example/app.js")];
    vi.runAllTimers();

    expect(verdicts).toEqual([WebViewVerdict.Block, WebViewVerdict.Block, WebViewVerdict.Allow]);
    expect(bench.told.map(t => t.toJson())).toEqual([{ instance: "one", state: "On", count: 2, hosts: [{ host: "ads.example", count: 2 }], tracking: "On", isTrackingPending: false }]);
    expect(bench.blocker.read("one")).toEqual(bench.told.at(0));
  });

  it("starts a page's count again with its next load, and hides its boxes", async () => {
    const bench: Bench = new Bench();
    await bench.openAsync();
    bench.judge("https://ads.example/a.js");

    const injection: WebViewInjection | null = await bench.openAsync();

    expect([injection?.styles, bench.blocker.read("one").count]).toEqual([expect.stringContaining(".ad-box"), 0]);
  });

  it("runs the lists' scriptlets only while Settings lets it, and hides boxes either way", async () => {
    const bench: Bench = new Bench();

    const on: WebViewInjection | null = await bench.openAsync();
    bench.change("browser.runScriptlets", false);
    const off: WebViewInjection | null = await bench.openAsync();

    expect([on?.script, off?.script, off?.styles]).toEqual([expect.stringContaining("first"), null, expect.stringContaining(".ad-box")]);
  });

  it("lets everything through on a site the person turned it off for, with its subdomains, whatever frame asks, and nowhere else", async () => {
    const bench: Bench = new Bench();
    bench.change("browser.unblockedSites", "news.example");

    const injection: WebViewInjection | null = await bench.openAsync("https://www.news.example/");

    expect([injection, bench.blocker.read("one").state, bench.judge("https://ads.example/a.js", "https://www.news.example", "https://other.example"),
      bench.judge("https://ads.example/a.js", "https://other.example", "https://news.example")])
      .toEqual([null, BlockingState.SiteOff, WebViewVerdict.Allow, WebViewVerdict.Block]);
  });

  it("does nothing while Settings turns it off, or before it has lists, and says which", async () => {
    const bench: Bench = new Bench();
    await bench.openAsync();
    bench.change("browser.blockAds", false);
    const off: readonly unknown[] = [bench.blocker.isBlocking, bench.judge("https://ads.example/a.js"), bench.blocker.read("one").state];
    bench.change("browser.blockAds", true);
    bench.engine = null;

    expect([off, [bench.blocker.isBlocking, bench.judge("https://ads.example/a.js"), bench.blocker.read("one").state, await bench.openAsync()]])
      .toEqual([[false, WebViewVerdict.Allow, BlockingState.Off], [true, WebViewVerdict.Allow, BlockingState.NoLists, null]]);
  });

  it("keeps a page's count, state and blocking when a load of a site turned off shows no page, and counts a new page's first requests once it shows", async () => {
    const bench: Bench = new Bench();
    bench.change("browser.unblockedSites", "files.example");
    await bench.openAsync();
    bench.judge("https://ads.example/a.js");
    await bench.loadAsync("https://files.example/report.bin");
    const kept: readonly unknown[] = [bench.shown, bench.judge("https://ads.example/b.js"), bench.shown];
    await bench.loadAsync("https://blog.example/post");
    const early: readonly unknown[] = [bench.judge("https://ads.example/c.js", "https://blog.example"), bench.shown];
    bench.show({ url: "https://blog.example/post" });
    const next: readonly unknown[] = bench.shown;
    await bench.loadAsync("https://blog.example/post#part");
    bench.judge("https://ads.example/d.js", "https://blog.example");
    const reloading: readonly unknown[] = bench.shown;
    bench.show({ url: "https://blog.example/post" });

    expect([kept, early, next, reloading, bench.shown]).toEqual([
      [[BlockingState.On, 1], WebViewVerdict.Block, [BlockingState.On, 2]], [WebViewVerdict.Block, [BlockingState.On, 2]], [BlockingState.On, 1], [BlockingState.On, 2], [BlockingState.On, 1]
    ]);
  });

  it("blocks in a tab's pop-up by the pop-up's own page, and leaves the tab its page, its state and its count", async () => {
    const bench: Bench = new Bench();
    await bench.openAsync();
    bench.judge("https://ads.example/a.js");
    vi.runAllTimers();
    bench.told.length = 0;

    const injection: WebViewInjection | null = await bench.loadPopUpAsync("https://accounts.example/sign-in");
    const verdicts: readonly WebViewVerdict[] = [bench.judgePopUp("https://ads.example/b.js", "https://accounts.example"), bench.judgePopUp("https://accounts.example/app.js", "https://accounts.example"),
      bench.judgePopUp("https://own.example/c.js", "https://accounts.example", "https://frame.example"), bench.judgePopUp("https://own.example/c.js", "https://accounts.example")];
    vi.runAllTimers();
    const during: readonly unknown[] = bench.shown;
    bench.show({ url: "https://accounts.example/sign-in" });

    expect([injection?.styles, injection?.script, verdicts, bench.told, during, bench.shown]).toEqual([expect.stringContaining(".ad-box"), null,
      [WebViewVerdict.Block, WebViewVerdict.Allow, WebViewVerdict.Block, WebViewVerdict.Allow], [], [BlockingState.On, 1], [BlockingState.On, 0]]);
  });

  it("blocks nothing in a pop-up when the person turned it off for the pop-up's site or its tab's, when no page is named, or without lists", async () => {
    const bench: Bench = new Bench();
    await bench.openAsync();
    const ask = async (): Promise<readonly unknown[]> => [bench.judgePopUp("https://ads.example/a.js", "https://accounts.example"), await bench.loadPopUpAsync("https://accounts.example/")];
    const unnamed: WebViewVerdict = bench.judgePopUp("https://ads.example/a.js", "null");
    bench.change("browser.unblockedSites", "accounts.example");
    const ownSite: readonly unknown[] = await ask();
    bench.change("browser.unblockedSites", "news.example");
    const tabsSite: readonly unknown[] = await ask();
    bench.change("browser.unblockedSites", "");
    bench.engine = null;

    expect([unnamed, ownSite, tabsSite, await ask()]).toEqual([WebViewVerdict.Allow, [WebViewVerdict.Allow, null], [WebViewVerdict.Allow, null], [WebViewVerdict.Allow, null]]);
  });

  it("changes nothing in a pop-up's page that the lists hide nothing on, and still blocks its ads", async () => {
    const bench: Bench = new Bench();
    bench.engine = AdBlockEngine.read(FilterCompiler.compile(new FilterTexts([new FilterText("||ads.example^")], FilterServer.scriptlets)));
    await bench.openAsync();

    const injection: WebViewInjection | null = await bench.loadPopUpAsync("https://accounts.example/sign-in");

    expect([injection, bench.judgePopUp("https://ads.example/a.js", "https://accounts.example")]).toEqual([null, WebViewVerdict.Block]);
  });

  it("blocks in a pop-up whose tab has shown no page yet", () => {
    const bench: Bench = new Bench();

    expect(bench.judgePopUp("https://ads.example/a.js", "https://accounts.example")).toBe(WebViewVerdict.Block);
  });

  it("follows the page the view really shows: one it never asked for, one that failed, and no frame, other event or page without an address", async () => {
    const bench: Bench = new Bench();
    bench.change("browser.unblockedSites", "files.example");
    await bench.openAsync();
    bench.show({ url: "https://files.example/", parentId: "F0" });
    bench.show({});
    bench.views.emitProtocolEvent("view-1", "Page.loadEventFired", {});
    const same: readonly unknown[] = bench.shown;
    bench.show({ url: "https://files.example/" });
    const back: readonly unknown[] = bench.shown;
    await bench.loadAsync(`${PAGE}/gone`);
    bench.judge("https://ads.example/a.js", "null", null);
    bench.judge("https://ads.example/a.js");
    bench.show({ url: "chrome-error://chromewebdata/", unreachableUrl: `${PAGE}/gone` });

    expect([same, back, bench.shown]).toEqual([[BlockingState.On, 0], [BlockingState.SiteOff, 0], [BlockingState.On, 1]]);
  });

  it("blocks a request of a page the engine can't name only where the page shown and the one that loads would both block it", async () => {
    const bench: Bench = new Bench();
    bench.change("browser.unblockedSites", "files.example");
    const judge = (): WebViewVerdict => bench.judge("https://ads.example/a.js", "null", null);
    await bench.loadAsync(`${PAGE}/story`);
    const first: readonly unknown[] = [judge(), bench.shown];
    bench.show({ url: `${PAGE}/story` });
    const counted: readonly unknown[] = bench.shown;
    await bench.loadAsync("https://files.example/");
    const leaving: WebViewVerdict = judge();
    bench.show({ url: "https://files.example/" });
    await bench.loadAsync(`${PAGE}/story`);

    expect([first, counted, leaving, judge()]).toEqual([[WebViewVerdict.Block, [BlockingState.On, 0]], [BlockingState.On, 1], WebViewVerdict.Allow, WebViewVerdict.Allow]);
  });

  it("judges a page the engine hasn't named yet by the page it knows, and a frame by its own origin", async () => {
    const bench: Bench = new Bench();
    bench.change("browser.unblockedSites", "news.example");
    await bench.openAsync();

    expect([
      bench.judge("https://ads.example/a.js", "null", null), bench.judge("https://ads.example/a.js", "null", null, "view-2"),
      bench.judge("https://own.example/a.js", "https://blog.example", "https://frame.example"), bench.judge("https://own.example/a.js", "https://blog.example", "null")
    ]).toEqual([WebViewVerdict.Allow, WebViewVerdict.Block, WebViewVerdict.Block, WebViewVerdict.Allow]);
  });

  it("tells every open page of a change in Settings, none for a view without an instance or one that closed, and nothing once disposed", async () => {
    const bench: Bench = new Bench();
    await bench.openAsync();
    await bench.openAsync("https://blog.example/", "view-2");
    vi.runAllTimers();
    bench.change("browser.blockAds", false);
    vi.runAllTimers();
    const told: readonly unknown[] = bench.told.map(t => [t.instance, t.state]);
    bench.blocker.forget("view-1");
    bench.blocker.tellAll();
    vi.runAllTimers();
    await bench.openAsync();
    bench.blocker[Symbol.dispose]();
    bench.blocker[Symbol.dispose]();
    vi.runAllTimers();

    expect(bench.views.protocolListenerCount).toBe(0);
    expect([told, bench.told.length, bench.blocker.read("none").toJson()]).toEqual([[["one", "On"], ["one", "Off"]], 2, { instance: "none", state: "Off", count: 0, hosts: [], tracking: "On", isTrackingPending: false }]);
  });

  it("says in every tab whose page was loaded under another choice about tracking that it needs a reload, until that page loads again", async () => {
    const bench: Bench = new Bench();
    bench.views.instances.set("view-2", "two");
    bench.context.settingValues.set("browser.trackingSites", "news.example");
    bench.tracking.readSettings();
    await bench.openAsync();
    await bench.openAsync(`${PAGE}/other`, "view-2");
    const left: readonly boolean[] = bench.pending;
    vi.runAllTimers();
    bench.told.length = 0;
    await bench.chooseAsync("browser.trackingSites", "");
    vi.runAllTimers();
    const told: readonly unknown[] = bench.told.map(t => [t.instance, t.tracking, t.isTrackingPending]);
    await bench.openAsync();
    const reloaded: readonly boolean[] = bench.pending;
    await bench.chooseAsync("browser.stopTracking", false);

    expect([left, told, reloaded, bench.pending]).toEqual([
      [false, false], [["one", BlockingState.On, true], ["two", BlockingState.On, true]],
      [false, true], [true, false]
    ]);
  });

  it.each([
    ["turned on", "news.example", [""]],
    ["turned off", "", ["news.example"]],
    ["turned on and off again", "news.example", ["", "news.example"]]
  ])("asks for a reload of a page whose site the protection was %s for while its server held the answer, since nobody knows what it got", async (_, before, changes) => {
    const bench: Bench = new Bench();
    await bench.chooseAsync("browser.trackingSites", before);
    bench.start();
    for (const sites of changes)
      await bench.chooseAsync("browser.trackingSites", sites);
    await bench.blocker.injectAsync(new WebViewDocument("view-1", PAGE));
    bench.show({ url: PAGE });
    const held: boolean | undefined = bench.pending[0];
    await bench.openAsync();

    expect([held, bench.pending[0]]).toEqual([true, false]);
  });

  it("asks for no reload when the choice changed for another site while the page's server held the answer", async () => {
    const bench: Bench = new Bench();
    await bench.chooseAsync("browser.trackingSites", "");
    bench.start();
    await bench.chooseAsync("browser.trackingSites", "other.example");
    bench.show({ url: PAGE });

    expect(bench.pending[0]).toBe(false);
  });

  it("asks for a reload of a page nothing said the load of had started, when the choice changed since the page before it", async () => {
    const bench: Bench = new Bench();
    await bench.openAsync();
    bench.show({ url: PAGE });
    const same: boolean | undefined = bench.pending[0];
    await bench.chooseAsync("browser.trackingSites", "news.example");
    bench.show({ url: PAGE });

    expect([same, bench.pending[0]]).toEqual([false, true]);
  });

  it("asks for a reload while a choice was refused, tries it again as a page loads, and stops asking once a page loaded with it", async () => {
    const bench: Bench = new Bench();
    bench.context.settingValues.set("browser.trackingSites", "news.example");
    bench.tracking.readSettings();
    await bench.openAsync();
    bench.views.webViews.answer("setPrivacyAsync", () => Promise.reject(new WebViewFailureException(new WebViewFailure(WebViewFailureKind.NotAllowed))));
    await bench.chooseAsync("browser.trackingSites", "");
    const refused: boolean | undefined = bench.pending[0];
    bench.views.webViews.answer("setPrivacyAsync", () => Promise.resolve());
    await bench.openAsync();
    await bench.tracking.applyAsync("workspace-1");
    const taken: boolean | undefined = bench.pending[0];
    await bench.openAsync();

    expect([refused, taken, bench.pending[0]]).toEqual([true, true, false]);
  });

  it("asks for nothing in a view that closed as its page was asked for", async () => {
    const bench: Bench = new Bench();
    await bench.tracking.applyAsync("workspace-1");
    const given: number = bench.views.webViews.callsOf("setPrivacyAsync").length;
    bench.views.webViews.answer("setPrivacyAsync", () => Promise.reject(new WebViewFailureException(new WebViewFailure(WebViewFailureKind.NotAllowed))));
    await bench.chooseAsync("browser.trackingSites", "news.example");
    await bench.blocker.injectAsync(new WebViewDocument("closed", PAGE));

    expect(bench.views.webViews.callsOf("setPrivacyAsync").length).toBe(given + 1);
  });

  it("says of a page a view showed before it was followed, as after a restart of the runtime part, that it has to load again", async () => {
    const bench: Bench = new Bench();
    bench.blocker.meet("view-1", `${PAGE}/story`);
    vi.runAllTimers();
    const before: readonly unknown[] = bench.told.map(t => [t.instance, t.state, t.isTrackingPending]);
    await bench.openAsync();

    expect([before, bench.pending[0]]).toEqual([[["one", BlockingState.On, true]], false]);
  });

  it("asks for a reload of a view whose page nobody could name as it was followed, tells the window, and stops once its page loads", async () => {
    const bench: Bench = new Bench();
    bench.blocker.meet("view-1", null);
    vi.runAllTimers();
    const before: readonly unknown[] = [bench.told.map(t => [t.instance, t.isTrackingPending]), bench.pending[0]];
    bench.judge("https://ads.example/a.js");
    await bench.openAsync();
    bench.blocker.meet("view-1", null);

    expect([before, bench.pending[0]]).toEqual([[[["one", true]], true], false]);
  });

  it("tells the window of a view whose page nobody could name about a later change of the tracking setting, still asking for a reload", async () => {
    const bench: Bench = new Bench();
    bench.blocker.meet("view-1", null);
    vi.runAllTimers();
    const before: number = bench.told.length;
    await bench.chooseAsync("browser.stopTracking", false);
    vi.runAllTimers();

    expect([before, bench.told.slice(before).map(t => t.toJson())]).toEqual([1, [{ instance: "one", state: "On", count: 0, hosts: [], tracking: "Off", isTrackingPending: true }]]);
  });

  it("goes by a slow page's start however often its view's frames load meanwhile, and by the page before once another load of the main frame started", async () => {
    const bench: Bench = new Bench();
    const loadFrames = (): void => {
      for (let index: number = 0; index < 50; index++) {
        bench.views.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "F2", loaderId: `F2-${index}`, navigationType: "differentDocument" });
        bench.views.emitProtocolEvent("view-1", "Page.frameNavigated", { frame: { id: "F2", parentId: "F1", loaderId: `F2-${index}`, url: "https://frame.example/" } });
      }
    };
    await bench.openAsync();
    await bench.chooseAsync("browser.trackingSites", "news.example");
    await bench.chooseAsync("browser.trackingSites", "");
    bench.start();
    loadFrames();
    bench.show({ url: PAGE });
    const slow: boolean | undefined = bench.pending[0];
    await bench.chooseAsync("browser.trackingSites", "news.example");
    await bench.chooseAsync("browser.trackingSites", "");
    bench.start();
    bench.views.emitProtocolEvent("view-1", "Page.frameStartedNavigating", { frameId: "F1", loaderId: "download", navigationType: "differentDocument" });
    bench.show({ url: PAGE });

    expect([slow, bench.pending[0]]).toEqual([false, true]);
  });

  it("asks for a reload of a page that loaded before Noldova Desktop reported its view, since nothing says what it got", async () => {
    const bench: Bench = new Bench();
    bench.start("view-3");
    await bench.blocker.injectAsync(new WebViewDocument("view-3", PAGE));
    bench.views.instances.set("view-3", "three");
    bench.views.open("view-3", "workspace-1");
    bench.show({ url: PAGE }, "view-3");
    const early: boolean = bench.blocker.read("three").isTrackingPending;
    await bench.openAsync(PAGE, "view-3");

    expect([early, bench.blocker.read("three").isTrackingPending]).toEqual([true, false]);
  });

  it("takes no page from a new view, from one that showed its page since, or from one that closed", async () => {
    const bench: Bench = new Bench();
    bench.blocker.meet("view-1", "about:blank");
    const fresh: boolean = bench.blocker.read("one").isTrackingPending;
    await bench.openAsync();
    bench.blocker.meet("view-1", `${PAGE}/older`);
    const shown: boolean = bench.blocker.read("one").isTrackingPending;
    bench.blocker.forget("view-1");
    bench.blocker.meet("view-1", PAGE);

    expect([fresh, shown, bench.blocker.read("one").isTrackingPending]).toEqual([false, false, false]);
  });
});
