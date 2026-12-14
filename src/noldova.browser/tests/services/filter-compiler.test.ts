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

  it.each([
    "display: none !important",
    "display:none!important;",
    "overflow: auto !important; overflow-y: scroll; position: static !important; height: auto",
    "position: absolute; left: -9999px; top: +1.5em; max-height: 100%; min-width: 0",
    "visibility: hidden; opacity: 0; margin: 0 auto !important; padding-bottom: 0"
  ])("takes the style %j, which only hides or closes a gap", style => {
    expect(stylesOf(`news.example##.ad:style(${style})`)).toContain(`.ad { ${style} }`);
  });

  it.each([
    ";",
    "display",
    "background: red",
    "background: url(//spy.example/a)",
    "background: \\75rl(//spy.example/a)",
    "display: none; background: u\\rl(//spy.example/a)",
    "display: url(//spy.example/a)",
    "display: none } body { background: url(//spy.example/a)",
    "display: none; } @import '//spy.example/a'; a {",
    "display: none /**/; /**/ background: red",
    "display: none; background: image-set('//spy.example/a' 1x)",
    "display: none; background: cross-fade(url(//spy.example/a), red)",
    "list-style: url(//spy.example/a)",
    "cursor: url(//spy.example/a), auto",
    "content: attr(value)",
    "width: attr(value px)",
    "width: var(--a)",
    "--a: url(//spy.example/a)",
    "-webkit-mask: url(//spy.example/a)",
    "z-index: 9",
    "dis\\play: none",
    "display: 'none'",
    "display: none: none"
  ])("leaves out the style %j", style => {
    expect(stylesOf(`news.example##.ad:style(${style})`, "news.example##.kept")).toBe(".kept { display: none !important; }");
  });

  it("leaves out a style spread over lines, and one in a rule for every site", () => {
    expect(stylesOf("news.example##.ad:sty \\\n    le(background: ur \\\n    l(//spy.example/a))", "##.ad:style(background: url(//spy.example/b))", "news.example##.kept"))
      .toBe(".kept { display: none !important; }");
  });

  it.each([
    ".a{} body{background:url(//spy.example/a)} .b",
    ".a, body{background:url(//spy.example/a)",
    ".a} body",
    "@import url(//spy.example/a); .b",
    "@font-face",
    ".a/* body",
    ".a\rbody",
    ".a:style(\\",
    ".a:not(.b",
    ".a[href",
    ".a)",
    ".a(]",
    ".a[title=\"b]",
    ".a[title='b]",
    ".banner-spacer-top {max-height: 50px !important;}",
    ".banner-spacer-top {background: url(\"https://spy.example/a\")}",
    ".a[title=\"b\"c\"{}\"] {background: url(//spy.example/a)}",
    ".a/*\"*/{background: url(//spy.example/a)}\"",
    ".a\\"
  ])("leaves out the selector %j, which could end its rule", selector => {
    expect(stylesOf(`news.example##${selector}`, `##${selector}`, "news.example##.kept")).toBe(".kept { display: none !important; }");
  });

  it.each([".a:not(.b, [c])", ".a[title=\"(\"]", ".a[title='[\\'']", ".a\\(", "a[href=\"\\\"(\"]", ".a[data-b=\"{\\\"c\\\":1}\"]", "a[href*='@']"])("takes the selector %j, whose brackets and quotes close", selector => {
    expect(stylesOf(`news.example##${selector}`)).toBe(`${selector} { display: none !important; }`);
  });

  it("keeps only the rules whose conditions this app meets, also one within another and what follows else", () => {
    const list: string = [
      "##.always", "!#if env_chromium", "##.chromium", "!#if env_mobile", "##.phone", "!#else", "##.desktop", "!#endif", "!#else", "##.other-browser", "!#if true", "##.inner", "!#endif",
      "!#endif", "!#if !env_mobile && (env_firefox || !ext_ubol)", "##.negated", "!#endif", " !#if cap_unknown ", "##.unknown", "!#endif", "!#else", "!#endif", "##.last"
    ].join("\r\n");

    expect(engineOf(new FilterText(list), new FilterText("##.next")).injectionFor(PAGE, true)?.styles?.match(/\.[\w-]+/gu))
      .toEqual([".always", ".chromium", ".desktop", ".negated", ".last", ".next"]);
    expect(engineOf(new FilterText("##.open\n!#if env_safari\n##.cut"), new FilterText("##.next")).injectionFor(PAGE, true)?.styles?.match(/\.[\w-]+/gu)).toEqual([".open", ".next"]);
  });

  it("lets a request pass that only a rule with a stand-in names, and keeps the plain rules' word on the others", () => {
    const engine: AdBlockEngine = engineOf(new FilterText([
      "||ads.example/player.js$script,domain=news.example,redirect=player-ads.js", "||ads.example/now.js$script,important,redirect-rule=noop.js", "||ads.example/empty.js$script,redirect=noop.js",
      "||plain.example^", "||plain.example/a.js$script,redirect=noop.js", "@@||plain.example/a.js$script,redirect-rule,domain=news.example"
    ].join("\n"), true));

    expect(["ads.example/player.js", "ads.example/now.js", "ads.example/empty.js", "plain.example/a.js", "plain.example/b.js"]
      .map(t => engine.blocks(`https://${t}`, WebViewResourceType.Script, PAGE))).toEqual([false, false, false, true, true]);
  });

  it("never puts a scriptlet's rule into the styles", () => {
    expect(engineOf(new FilterText("news.example##+js(keep, {} body { display: none })")).injectionFor(PAGE, false)).toBeNull();
  });
});
