/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewInjection, WebViewResourceType } from "@noldova/desktop.protocol";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FilterTexts } from "../../src/models/filter-texts.ts";
import { Resources } from "../../src/resources.ts";
import { AdBlockEngine } from "../../src/services/ad-block-engine.ts";
import { FilterCompiler } from "../../src/services/filter-compiler.ts";
import { FilterServer } from "../fixtures/filter-server.fixture.ts";

const PAGE: string = "https://news.example/story";

function engineOf(...lines: readonly string[]): AdBlockEngine {
  return AdBlockEngine.read(FilterCompiler.compile(new FilterTexts([lines.join("\r\n")], FilterServer.scriptlets)));
}

describe("AdBlockEngine", () => {
  afterEach(() => void vi.restoreAllMocks());

  it("blocks what the lists name and lets the rest and the lists' exceptions through", () => {
    const engine: AdBlockEngine = engineOf("||ads.example^", "||track.example^$third-party", "||media.example^$image", "@@||ads.example/allowed.js");
    const judge = (url: string, type: WebViewResourceType = WebViewResourceType.Script): boolean => engine.blocks(url, type, PAGE);

    expect([
      judge("https://ads.example/ad.js"), judge("https://cdn.ads.example/ad.js"), judge("https://ads.example/allowed.js"), judge("https://track.example/t.js"),
      engine.blocks("https://track.example/t.js", WebViewResourceType.Script, "https://track.example/"), judge("https://media.example/a.png", WebViewResourceType.Image),
      judge("https://media.example/a.js"), judge("https://news.example/app.js")
    ]).toEqual([true, true, false, true, false, true, false, false]);
  });

  it("hides every class and id the lists hide anywhere, the site's own rules too, but not those the lists leave on the site", () => {
    const engine: AdBlockEngine = engineOf("##.ad-box", "###sponsor", "##.wide\\:ad", "news.example##.promo", "other.example##.elsewhere", "news.example#@#.ad-box");

    const news: string = engine.injectionFor(PAGE, true)?.styles ?? "";
    const blog: string = engine.injectionFor("https://blog.example/", true)?.styles ?? "";

    expect([news.includes("#sponsor"), news.includes(".promo"), news.includes(".ad-box"), news.includes(".elsewhere"), news.includes("display: none !important")])
      .toEqual([true, true, false, false, true]);
    expect([blog.includes("#sponsor"), blog.includes(".promo"), blog.includes(".ad-box"), blog.includes(".wide")]).toEqual([true, false, true, true]);
  });

  it("gives a site its scriptlets, each in a function of its own, so one that fails leaves the next", () => {
    const script: string = engineOf("news.example##+js(mark, first)", "news.example##+js(mark, second)").injectionFor(PAGE, true)?.script ?? "";
    const shown: { first?: boolean; second?: boolean } = {};
    const run: (globalThis: object) => void = new Function("globalThis", `${Resources.formatScriptlet("throw new Error();")}${script}`) as (globalThis: object) => void;

    run(shown);

    expect(shown).toEqual({ first: true, second: true });
  });

  it("gives nothing to a page the lists have no rules for", () => {
    expect(engineOf("||ads.example^").injectionFor(PAGE, true)).toBeNull();
  });

  it("leaves scriptlets out when the person turned them off, and still hides", () => {
    const engine: AdBlockEngine = engineOf("news.example##+js(mark, first)", "news.example##.sponsor");

    expect(engine.injectionFor(PAGE, false)).toMatchObject({ styles: expect.stringContaining(".sponsor"), script: null });
    expect(engine.injectionFor(PAGE, true)?.script).toContain("first");
  });

  it("leaves out a style that loads an address, and styles longer than a page takes", () => {
    const engine: AdBlockEngine = engineOf("news.example##.a:style(background: url(https://spy.example/a) !important)", "news.example##.b");

    expect(engine.injectionFor(PAGE, true)?.styles).not.toContain("spy.example");
    vi.spyOn(Resources, "maximumInjectionLength", "get").mockReturnValue(4);
    expect(engine.injectionFor(PAGE, true)).toEqual(new WebViewInjection(null));
  });
});
