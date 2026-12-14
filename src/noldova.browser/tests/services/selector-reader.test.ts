/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { SelectorReader } from "../../src/services/selector-reader.ts";

const ADDRESS: string = "{}body{background: url(//spy.example/a)}c{";

describe("SelectorReader", () => {
  it.each([
    ".ad", "#ad", "div", "*", "ins.adsbygoogle", "div#a.b.c", ".-a", ".--a", "._1", ".广告", ".💰", " .a ", ".a , .b", ".a .b>.c + .d~.e", ".a > .b",
    "[href]", "[ data-a ]", "a[href=\"b\"]", "a[href='b']", "a[href=b]", "a[href^=\"//ads.example/\"]", "a[href *= 'url(' i]", "[a~=b][a|=b][a$=b I]", "[style=\"a{b}/*@\"]", "[a=\"\\\"(\"]", "[a='[\\'']", "[a=\"\"]", ".a-->.b", ".-- > .b",
    ".a\\(", ".a\\:b", ".\\31 0", ".\\31\\32", ".a\\,b", ".curl\\(", ".url", "url", "url .a", ".a\\\"b",
    ".a:hover", ".a:FIRST-child", ".a:not(.b)", ".a:not(.b, [c])", ".a:not(:is(.b .c, :where(d)))", ".a:nth-child(2n + 1)", ".a:nth-last-of-type( odd )", ".a:nth-child(-n+3):not(.b)", "a:nth-of-type(3)",
    ".a:has(> .b)", ".a:has(+ .b, ~ .c, .d > e)", ".a:has(.b:not(.c)):has(.d)", ".a:not(:has(.b))", ".a::before", ".a:hover::AFTER , .b"
  ])("takes %j", selector => {
    expect(SelectorReader.takes(selector)).toBe(true);
  });

  it.each([
    `.x url(a"){}body{background: url(//spy.example/a)}c{")`, `.x url(a')${ADDRESS}')`, `.x URL(a")${ADDRESS}")`, `.x \\75rl(a")${ADDRESS}")`, `.x \\000075 rl(a")${ADDRESS}")`, `.x u\\rl(a")${ADDRESS}")`,
    `.x u\\72 \\6C(a")${ADDRESS}")`, `.x[b="c"] \\55\\52\\4c(a")${ADDRESS}")`, `[a=url(=")${ADDRESS}")]`, `[a=url(=')${ADDRESS}')]`, `.x:not(url(a")${ADDRESS}"))`, `.x:url(a")${ADDRESS}")`, `.x:is(:not(url(a'${ADDRESS}')))`,
    ".x url(a)", ".x url()", "url(", "[a=url(b)]", ".x:has(url(b))"
  ])("refuses %j, whose address makes a style sheet read what follows otherwise", selector => {
    expect(SelectorReader.takes(selector)).toBe(false);
  });

  it.each([
    "[a=\"b]", "[a='b]", "[a=\"b']", "[a=\"b\\\"]", "[a=\"b\nc\"]", "[a=\"b\\\nc\"]", "[a=\"b\fc\"]", "[a=\"b\"c\"]", "\"", "'a'", ".a\"b\"",
    ".a\\", "[a=\"b\\", ".a\\\nb", ".\\", ".a\\\u0000", "\\",
    "/**/.a", ".a/* body", ".a/**/.b", ".a /*\"*/{}\"", "[a/**/=b]", ".a//b", "<!--.a", "-->.a", "-->", ".-->.a", ".a + -->.b",
    ".a{}", ".a{", ".a}", `.a${ADDRESS}`, ".a;", "@import url(//spy.example/a); .b", "@font-face", ".a{display: none}",
    ".a:not(.b", ".a)", ".a(b)", ".a:not(.b))", ".a[b", ".a]", ".a[b)]", ".a(]", ".a:not([b)]",
    "", " ", ",", ".a,", ",.a", ".a,,.b", ".", "#", ".a..b", ".1a", ".-1", ".-", "#-", "> .a", ".a >", ".a > > .b", "a*", "**", ".a\tb", ".a\rbody", ".a\u0000", ".a%", "a|b", "$a", "!a", ".a!", "&", ".a &",
    "[]", "[=a]", "[a=]", "[a=1]", "[a==b]", "[a=b c]", "[a=b i s]", "[a=\"b\" s]", "[a=b S]", "[a=\"b\" x]", "[a!=b]", "[a]b", "[a:b]",
    "--x", "--x:hover", "--x.a", ".a, --x:hover", ".a > --x", ".a:not(--x)", "\\--x:hover", "-\\-x:hover", "\\2d -x:hover", "-\\2d x:hover", "\\2d\\2d x:hover",
    ".a:focu\u017f", ".a:lin\u212a", ".a:i\u017f(.b)", ".a:ha\u017f(.b)", ".a::after\u017f", ".a::\u017felection", ".a:la\u017ft-child",
    ":", ".a:", ".a: hover", ".a:hover(", ".a:hover()", ".a:hovers", ".a:hove\\72", ".a:unknown", ".a:unknown(b)", ".a:contains(b)", ".a:has-text(b)", ".a:style(b)", ".a:not", ".a:not()", ".a:not(> .b)", ".a:lang(en)",
    ".a:nth-child()", ".a:nth-child(a)", ".a:nth-child(2n+)", ".a:nth-child(2n of .b)", ".a:nth-child(url(b))", ".a:nth-child(1",
    ".a:has()", ".a:has(>)", ".a:has(.b:has(.c))", ".a:has(:not(:has(.c)))", ".a::unknown", ".a::before.b", ".a::before .b", ".a::before:hover", ".a::before(b)", ".a:not(::before)", "::", ".a::"
  ])("refuses %j, which it doesn't know whole", selector => {
    expect(SelectorReader.takes(selector)).toBe(false);
  });

  it("refuses brackets within brackets past its limit, however many there are", () => {
    const nested = (depth: number): string => `${":not(".repeat(depth)}.a${")".repeat(depth)}`;

    expect([nested(8), nested(9), nested(100_000), ":not(".repeat(100_000)].map(t => SelectorReader.takes(t))).toEqual([true, false, false, false]);
  });
});
