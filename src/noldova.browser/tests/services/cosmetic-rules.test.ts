/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CosmeticFilter } from "@ghostery/adblocker";
import { describe, expect, it } from "vitest";

import { CosmeticRules } from "../../src/services/cosmetic-rules.ts";
import { ScriptletLibrary } from "../../src/services/scriptlet-library.ts";
import { WrittenScriptlet } from "../fixtures/written-scriptlet.fixture.ts";

const RULES: CosmeticRules = new CosmeticRules(new ScriptletLibrary([
  new WrittenScriptlet("keep.js"), new WrittenScriptlet("write.js", ["w.js"], "", [], true), new WrittenScriptlet("trusted-send.js"), new WrittenScriptlet("send.js", ["trusted-s.js", "s.js"])
]));

// A rule the engine itself doesn't take is out as well.
function takes(rule: string, isTrusted: boolean = false): boolean {
  const filter: CosmeticFilter | null = CosmeticFilter.parse(rule);
  return !Object.isNull(filter) && RULES.takes(filter, isTrusted);
}

describe("CosmeticRules", () => {
  it.each([
    "display: none !important",
    "display:none!important;",
    "overflow: auto !important; overflow-y: scroll; position: static !important; height: auto",
    "position: absolute; left: -9999px; top: +1.5em; max-height: 100%; min-width: 0",
    "visibility: hidden; opacity: 0; margin: 0 auto !important; padding-bottom: 0"
  ])("takes the style %j, which only hides or closes a gap", style => {
    expect(takes(`news.example##.ad:style(${style})`)).toBe(true);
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
    expect([takes(`news.example##.ad:style(${style})`), takes(`##.ad:style(${style})`)]).toEqual([false, false]);
  });

  it("leaves out a rule whose selector isn't known whole, whatever its style", () => {
    expect([".ad", ".ad{}", ".ad:style(display: none)", ".ad{}:style(display: none)", "url(a):style(display: none)"].map(t => takes(`news.example##${t}`))).toEqual([true, false, true, false, false]);
  });

  it("takes a scriptlet that needs trust only for a trusted list, one it doesn't know for none, and every exception", () => {
    const rules: readonly string[] = ["##+js(keep, a)", "##+js(write, a)", "##+js(w, a)", "##+js(trusted-send, a)", "##+js(s, a)", "##+js(unknown, a)", "#@#+js(write, a)", "#@#.a"];

    expect(rules.map(t => [takes(`news.example${t}`), takes(`news.example${t}`, true)])).toEqual([
      [true, true], [false, true], [false, true], [false, true], [false, true], [false, false], [true, true], [true, true]
    ]);
  });
});
