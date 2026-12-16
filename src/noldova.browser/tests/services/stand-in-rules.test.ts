/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewResourceType } from "@noldova/desktop.protocol";
import { describe, expect, it } from "vitest";

import { FilterText } from "../../src/models/filter-text.ts";
import { FilterTexts } from "../../src/models/filter-texts.ts";
import { AdBlockEngine } from "../../src/services/ad-block-engine.ts";
import { FilterCompiler } from "../../src/services/filter-compiler.ts";

const PLAYER: string = "https://ads.example/player.js";

// Plain rules block the whole host, so each case below shows what a rule with a stand-in lets through.
function engineOf(...rules: readonly string[]): AdBlockEngine {
  return AdBlockEngine.read(FilterCompiler.compile(new FilterTexts([new FilterText(["||ads.example^", "||other.example^", ...rules].join("\n"), true)], JSON.stringify({ redirects: [], scriptlets: [] }))));
}

function loads(engine: AdBlockEngine, host: string, url: string = PLAYER, type: WebViewResourceType = WebViewResourceType.Script): boolean {
  return !engine.blocks(url, type, `https://${host}/story`);
}

describe("StandInRules", () => {
  it.each([
    "||ads.example/player.js$script,redirect=player-ads.js,domain=news.example",
    "||ads.example/player.js$script,redirect-rule=player-ads.js:5,domain=news.example|video.example",
    "||ads.example/player.js$script,important,redirect=player-ads.js,domain=news.example",
    "||ads.example/player.js$redirect=player-ads.js,from=news.*",
    "||ads.example/player.js$script,xhr,3p,redirect=player-ads.js,domain=news.example|~quiet.news.example",
    "/player.js$script,redirect=player-ads.js,domain=news.example",
    "/^https:\\/\\/ads\\.example\\/play[a-z]+\\.js$/$script,redirect=player-ads.js,domain=news.example"
  ])("loads the script the rule %j names, on its site alone, and leaves the site's other ads blocked", rule => {
    const engine: AdBlockEngine = engineOf(rule);

    expect([loads(engine, "news.example"), loads(engine, "www.news.example")]).toEqual([true, true]);
    expect(loads(engine, "blog.example")).toBe(false);
    expect([
      loads(engine, "news.example", "https://ads.example/banner.js"), loads(engine, "news.example", "https://other.example/ad.js"),
      loads(engine, "news.example", PLAYER, WebViewResourceType.Image), loads(engine, "news.example", PLAYER, WebViewResourceType.Xhr), loads(engine, "news.example", PLAYER, WebViewResourceType.SubFrame)
    ]).toEqual([false, false, false, false, false]);
  });

  it.each([
    "||ads.example/player.js$script,redirect=player-ads.js",
    "||ads.example/player.js$script,redirect=player-ads.js,domain=~blog.example",
    "*$script,redirect-rule=noopjs,domain=news.example",
    "*$3p,script,redirect=noopjs,domain=news.example",
    "/.*/$script,redirect=noopjs,domain=news.example",
    "/^https?:/$script,redirect=noopjs,domain=news.example",
    "/^https:\\/\\/[a-z]+\\.com\\//$script,redirect=noopjs,domain=news.example",
    "/^https:\\/\\/[a-z]+\\.[a-z]+\\.com\\//$script,redirect=noopjs,domain=news.example",
    "/^HTTPS:/$script,match-case,redirect=noopjs,domain=news.example",
    "/\\.js/$script,redirect=noopjs,domain=news.example",
    "/^https:\\/\\/[^/]+\\//$script,3p,redirect-rule=noopjs,domain=news.example",
    "|https://$script,redirect=noopjs,domain=news.example",
    "://$script,redirect=noopjs,domain=news.example",
    ".js$script,redirect=noopjs,domain=news.example",
    "||example^$script,redirect=noopjs,domain=news.example",
    "||ads.example/player.js$xhr,redirect=noopjs,domain=news.example",
    "||ads.example/player.js$script,redirect=none:5,domain=news.example",
    "@@||ads.example/player.js$script,redirect-rule=player-ads.js,domain=news.example"
  ])("leaves out the rule %j, so what is blocked stays blocked", rule => {
    expect(loads(engineOf(rule), "news.example")).toBe(false);
  });

  it.each([
    ["/^https:\\/\\/[a-z]+\\.com\\//$script,1p,redirect=noopjs,domain=news.com", "https://news.com/ad.js"],
    ["/^https:\\/\\/[a-z]+\\.[a-z]+\\.com\\//$script,1p,redirect=noopjs,domain=news.com", "https://cdn.news.com/ad.js"]
  ])("leaves out the rule %j, so the site's own script stays blocked", (rule, url) => {
    expect(loads(engineOf("||news.com^$script", rule), "news.com", url)).toBe(false);
  });

  it("leaves out a site the rule excepts, and a rule another one takes back", () => {
    const rule: string = "||ads.example/player.js$script,redirect=player-ads.js,domain=news.example|~quiet.news.example";

    expect(loads(engineOf(rule), "quiet.news.example")).toBe(false);
    expect(loads(engineOf(rule, `${rule},badfilter`), "news.example")).toBe(false);
  });

  it.each([
    "||ads.example/player.js$script,redirect=other-ads.js,domain=news.example",
    "||ads.example/player.js$script,redirect-rule=player-ads.js,domain=news.example",
    "||ads.example/player.js$script,important,redirect=player-ads.js,domain=news.example",
    "||ads.example/player.js$script,xhr,redirect=player-ads.js,domain=news.example",
    "@@||ads.example/player.js$script,domain=news.example"
  ])("keeps a rule when a list takes back another for the same script, %j, and the other way round", other => {
    const rule: string = "||ads.example/player.js$script,redirect=player-ads.js,domain=news.example";

    expect([[rule, `${other},badfilter`], [other, `${rule},badfilter`], [rule, other, `${rule},badfilter`]].map(t => loads(engineOf(...t), "news.example"))).toEqual([true, true, true]);
    expect(loads(engineOf(rule, other, `${rule},badfilter`, `${other},badfilter`), "news.example")).toBe(false);
  });

  it("blocks nothing by itself: a script that only such a rule names loads everywhere", () => {
    const engine: AdBlockEngine = engineOf("||cdn.example/ads.js$script,redirect=noopjs,domain=news.example", "||cdn.example/now.js$script,important,redirect=noopjs");

    expect(["news.example", "blog.example"].flatMap(t => ["ads.js", "now.js"].map(name => loads(engine, t, `https://cdn.example/${name}`)))).toEqual([true, true, true, true]);
  });

  it("keeps a plain rule marked important blocking", () => {
    expect(loads(engineOf("||ads.example/player.js$script,redirect=player-ads.js,domain=news.example", "||ads.example^$important"), "news.example")).toBe(false);
  });
});
