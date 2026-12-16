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

const PAGE: string = "https://news.example/story";

// Scriptlets that keep what they are given: one any list may name, one the archive marks as needing trust and one it only names so.
const SCRIPTLETS: string = JSON.stringify({
  redirects: [],
  scriptlets: [
    { name: "keep.js", aliases: ["k.js"], body: "function (...values) { globalThis.kept.push(['keep', ...values]); }", dependencies: [] },
    { name: "write-text.js", aliases: ["wt.js"], body: "function (...values) { globalThis.kept.push(['write-text', ...values]); }", dependencies: [], requiresTrust: true },
    { name: "trusted-send.js", aliases: [], body: "function (...values) { globalThis.kept.push(['trusted-send', ...values]); }", dependencies: [] },
    { name: "shared.fn", aliases: [], body: "function shared() { globalThis.kept.push(['shared']); }", dependencies: [] }
  ]
});

class Outcome {
  public readonly kept: unknown[] = [];
  public ran: boolean = false;
}

function engineOf(...lists: readonly FilterText[]): AdBlockEngine {
  return AdBlockEngine.read(FilterCompiler.compile(new FilterTexts(lists, SCRIPTLETS)));
}

// Runs the page's script as a page would; `ran` is what each hostile value below tries to set.
function runs(...lists: readonly FilterText[]): Outcome {
  const outcome: Outcome = new Outcome();
  new Function("globalThis", engineOf(...lists).injectionFor(PAGE, true)?.script ?? "")(outcome);
  return outcome;
}

function stylesOf(...rules: readonly string[]): string {
  return engineOf(new FilterText(rules.join("\n"), true)).injectionFor(PAGE, true)?.styles ?? "";
}

describe("FilterCompiler", () => {
  it.each([
    "${globalThis.ran = true}",
    "a`+(globalThis.ran = true)+`",
    "a`); globalThis.ran = true; (`",
    "a\"]); globalThis.ran = true; ([\"",
    "a'); globalThis.ran = true; ('",
    "\\`+(globalThis.ran = true)+\\`",
    "%24%7BglobalThis.ran = true%7D",
    "%60%2B(globalThis.ran = true)%2B%60",
    "*/ globalThis.ran = true; /*",
    "{{1}}{{2}}",
    "$&$1$`",
    "%",
    "\\x24{globalThis.ran = true}",
    "a\u2028globalThis.ran = true",
    "</script>"
  ])("gives a scriptlet the value %j as text and never runs it", value => {
    for (const isTrusted of [true, false]) {
      const { kept, ran }: Outcome = runs(new FilterText(`news.example##+js(keep, ${value}, last)`, isTrusted));

      expect([kept, ran]).toEqual([[["keep", value, "last"]], false]);
    }
  });

  it("runs nothing a rule gives in place of a scriptlet's name", () => {
    for (const name of ["${globalThis.ran = true}", "keep.js)(globalThis.ran = true", "shared.fn", "shared", "__proto__", "constructor", "'keep'", ""])
      expect(runs(new FilterText(`news.example##+js(${name}, a)`, true))).toEqual(new Outcome());
  });

  it("takes a scriptlet that needs trust only from a trusted list, by every name and however the rule is spread over lines", () => {
    const rules: readonly string[] = [
      "news.example##+js(write-text, a)", "news.example##+js(write-text.js, a)", "news.example##+js(wt, a)", "news.example##+js(  wt.js , a)", "news.example##+js(trusted-send, a)",
      "news.example##+js( \\\n    write-text, a)", "news.example##+js(wt \\\n    , a)", "news.example## \\\n    +js(trusted-send, a)", "news.example##+js(wri \\\n    te-text, a)",
      "news.example##+js(wt, \\\r\n    a)", "  news.example##+js(trus \\\n    ted- \\\n    send, a)"
    ];

    for (const rule of rules) {
      expect(runs(new FilterText(rule)), rule).toEqual(new Outcome());
      expect(runs(new FilterText(rule, true)).kept, rule).toHaveLength(1);
    }
    expect(runs(new FilterText("news.example##+js(keep, \\\n    a)")).kept).toEqual([["keep", "a"]]);
  });

  it("never joins a list's last rule with the next list's first, nor lends one the other's trust", () => {
    const open: FilterText = new FilterText("news.example##+js(write-text, \\");
    const rest: string = "    a)\nnews.example##+js(keep, b)";

    expect(runs(open, new FilterText(rest, true)).kept).toEqual([["keep", "b"]]);
    expect(runs(new FilterText("news.example##+js(write-text, \\", true), new FilterText(rest)).kept).toEqual([["write-text", ""], ["keep", "b"]]);
    expect(runs(new FilterText("news.example##+js(write-text, a)", true), new FilterText("news.example##+js(write-text, b)")).kept).toEqual([["write-text", "a"]]);
  });

  it("keeps a list's exceptions, by any name of the scriptlet", () => {
    expect(runs(new FilterText("news.example##+js(write-text, a)\nnews.example##+js(keep, b)", true), new FilterText("news.example#@#+js(wt, a)")).kept).toEqual([["keep", "b"]]);
  });

  it("leaves out a style spread over lines, and one in a rule for every site", () => {
    expect(stylesOf("news.example##.ad:sty \\\n    le(background: ur \\\n    l(//spy.example/a))", "##.ad:style(background: url(//spy.example/b))", "news.example##.kept"))
      .toBe(".kept { display: none !important; }");
  });

  it("leaves out a selector that could end its rule, in a rule for one site and in one for every site, and what another browser's condition holds", () => {
    const hostile: string = ".x url(a\"){}body{background: url(//spy.example/a)}c{\")";

    expect(stylesOf(`news.example##${hostile}`, `##${hostile}`, "##.a} body", "!#if env_firefox", "news.example##.other", "!#endif", "news.example##.kept")).toBe(".kept { display: none !important; }");
  });

  it("lets a request pass that only a rule with a stand-in names, and keeps the plain rules' word on the others", () => {
    const engine: AdBlockEngine = engineOf(new FilterText([
      "||ads.example/player.js$script,domain=news.example,redirect=player-ads.js", "||ads.example/now.js$script,important,redirect-rule=noop.js", "||ads.example/empty.js$script,redirect=noop.js",
      "||plain.example^", "||plain.example/a.js$script,redirect=noop.js", "@@||plain.example/a.js$script,redirect-rule,domain=news.example"
    ].join("\n"), true));

    expect(["ads.example/player.js", "ads.example/now.js", "ads.example/empty.js", "plain.example/a.js", "plain.example/b.js"]
      .map(t => engine.blocks(`https://${t}`, WebViewResourceType.Script, PAGE))).toEqual([false, false, false, true, true]);
  });

  it("takes from a supplement only the hosts the other lists don't block, wherever it stands, and all of them back once a list is gone", () => {
    const list: FilterText = new FilterText("||cdn.example^\n||shop.example^$third-party");
    const supplement: FilterText = new FilterText("||a.cdn.example^\n||a.cdn.example.b.cdn.example^\n||shop.example^\n||new.example^", false, true);
    const rest: FilterText = new FilterText("||a.cdn.example.b.cdn.example^\n||shop.example^\n||new.example^");
    const bytesOf = (...lists: readonly FilterText[]): Uint8Array => FilterCompiler.compile(new FilterTexts(lists, SCRIPTLETS));
    const hosts: readonly string[] = ["a.cdn.example", "a.cdn.example.b.cdn.example", "shop.example", "new.example"];

    expect(bytesOf(supplement, list)).toEqual(bytesOf(list, rest));
    for (const engine of [engineOf(list, supplement), engineOf(supplement)])
      expect(hosts.filter(t => !engine.blocks(`https://${t}/a.js`, WebViewResourceType.Script, `https://${t}/`))).toEqual([]);
  });

  it("never puts a scriptlet's rule into the styles", () => {
    expect(engineOf(new FilterText("news.example##+js(keep, {} body { display: none })")).injectionFor(PAGE, false)).toBeNull();
  });
});
