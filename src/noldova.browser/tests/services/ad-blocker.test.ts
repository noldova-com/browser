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
  public readonly views: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
  private ready: Promise<void> | null = null;
  public engine: AdBlockEngine | null = AdBlockEngine.read(FilterCompiler.compile(new FilterTexts([new FilterText("||ads.example^\n||own.example^$domain=frame.example\n##.ad-box\nnews.example##+js(mark, first)")], FilterServer.scriptlets)));

  public constructor() {
    this.views.instances.set("view-1", "one");
    this.context = new BrowserContext(this.views);
    this.context.settingValues.set("browser.blockAds", true);
    this.tracking = new TrackingProtection(this.context.webViews, this.context.settings, this.context.log);
    this.blocker = new AdBlocker(this.context.webViews, this.context.settings, () => this.engine, this.tracking, t => this.told.push(t));
  }

  public judge(url: string, pageOrigin: string = PAGE, frameOrigin: string | null = pageOrigin, view: string = "view-1"): WebViewVerdict {
    return this.blocker.judge(new WebViewRequest(view, url, WebViewResourceType.Script, pageOrigin, frameOrigin));
  }

  public async openAsync(url: string = `${PAGE}/story`, view: string = "view-1"): Promise<WebViewInjection | null> {
    const injection: WebViewInjection | null = await this.loadAsync(url, view);
    this.show({ url }, view);
    return injection;
  }

  // Asks for a page the engine doesn't show yet, or never does, as for a download.
  public async loadAsync(url: string, view: string = "view-1"): Promise<WebViewInjection | null> {
    this.ready ??= this.tracking.applyAsync("workspace-1");
    await this.ready;
    return this.blocker.injectAsync(new WebViewDocument(view, url));
  }

  public show(frame: JsonObject, view: string = "view-1"): void {
    this.views.emitProtocolEvent(view, "Page.frameNavigated", { frame: { id: "F1", ...frame } });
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

  it("says of a page that was open before it, as after a restart of the runtime part, that nobody knows how it was loaded", async () => {
    const bench: Bench = new Bench();
    vi.runAllTimers();
    const before: readonly unknown[] = bench.told.map(t => [t.instance, t.isTrackingPending]);
    await bench.openAsync();
    const none: boolean = bench.blocker.read("none").isTrackingPending;

    expect([before, bench.pending[0], none]).toEqual([[["one", true]], false, false]);
  });
});
