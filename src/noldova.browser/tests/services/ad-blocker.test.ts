/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockingState, type PageBlocking } from "@noldova/browser.protocol";
import { WebViewDocument, type WebViewInjection, WebViewRequest, WebViewResourceType, WebViewVerdict } from "@noldova/desktop.protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FilterTexts } from "../../src/models/filter-texts.ts";
import { AdBlockEngine } from "../../src/services/ad-block-engine.ts";
import { AdBlocker } from "../../src/services/ad-blocker.ts";
import { FilterCompiler } from "../../src/services/filter-compiler.ts";
import { BrowserContext } from "../fixtures/desktop-fakes.fixture.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

const PAGE: string = "https://news.example";

class Bench {
  public readonly context: BrowserContext;
  public readonly told: PageBlocking[] = [];
  public readonly blocker: AdBlocker;
  public engine: AdBlockEngine | null = AdBlockEngine.read(FilterCompiler.compile(new FilterTexts(["||ads.example^\n||own.example^$domain=frame.example\n##.ad-box\nnews.example##+js(mark, first)"], FilterServer.scriptlets)));

  public constructor() {
    const views: ScriptedViews = new ScriptedViews(["view-1", "view-2"]);
    views.instances.set("view-1", "one");
    this.context = new BrowserContext(views);
    this.context.settingValues.set("browser.blockAds", true);
    this.blocker = new AdBlocker(this.context.webViews, this.context.settings, () => this.engine, t => this.told.push(t));
  }

  public judge(url: string, pageOrigin: string = PAGE, frameOrigin: string | null = pageOrigin, view: string = "view-1"): WebViewVerdict {
    return this.blocker.judge(new WebViewRequest(view, url, WebViewResourceType.Script, pageOrigin, frameOrigin));
  }

  public openAsync(url: string = `${PAGE}/story`, view: string = "view-1"): Promise<WebViewInjection | null> {
    return this.blocker.injectAsync(new WebViewDocument(view, url));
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
    expect(bench.told.map(t => t.toJson())).toEqual([{ instance: "one", state: "On", count: 2, hosts: [{ host: "ads.example", count: 2 }] }]);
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

  it("judges a page the engine hasn't shown yet by the page that loads, and a frame by its own origin", async () => {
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

    expect([told, bench.told.length, bench.blocker.read("none").toJson()]).toEqual([[["one", "On"], ["one", "Off"]], 2, { instance: "none", state: "Off", count: 0, hosts: [] }]);
  });
});
