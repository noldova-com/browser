/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { LabelMatches } from "../../../src/app/services/label-matches.ts";

// The label with the letters that fit between brackets.
function mark(typed: string, address: string, title: string | null = null): string {
  const label: string = Object.isNull(title) ? address : `${address} \u00b7 ${title}`;
  return LabelMatches.find(typed, label, address.length)
    .toReversed().reduce((text, t) => `${text.slice(0, t.start)}[${text.slice(t.start, t.end)}]${text.slice(t.end)}`, label);
}

describe("LabelMatches", () => {
  it("finds the letters once in the address and once in the title, as they are written there", () => {
    expect([mark("git", "github.com", "GitHub, a git host"), mark("git", "github.com"), mark("rust", "docs.rs", "Rust docs"), mark("git", "gitlab.test", "Code")])
      .toEqual(["[git]hub.com \u00b7 [Git]Hub, a git host", "[git]hub.com", "docs.rs \u00b7 [Rust] docs", "[git]lab.test \u00b7 Code"]);
  });

  it("prefers the start of a word, and takes a single letter nowhere else", () => {
    expect([mark("or", "for.test", "Fork or knife"), mark("rrow", "a.test", "Borrow"), mark("o", "for.test", "Fork"), mark("\u00e9", "a.test", "Caf\u00e9 \u00c9t\u00e9")])
      .toEqual(["f[or].test \u00b7 Fork [or] knife", "a.test \u00b7 Bo[rrow]", "for.test \u00b7 Fork", "a.test \u00b7 Caf\u00e9 [\u00c9]t\u00e9"]);
  });

  it("reads what the person typed as letters, and none across the two parts", () => {
    expect([mark("a.b", "axb.test", "a.b (c)"), mark("(c)", "a.test", "x (c)"), mark("test \u00b7 x", "a.test", "x")])
      .toEqual(["axb.test \u00b7 [a.b] (c)", "a.test \u00b7 x [(c)]", "a.test \u00b7 x"]);
  });

  it("finds the letters in a name on its own", () => {
    const found: readonly (readonly number[] | null)[] = ["wood", "w", "oo", "o", "x"].map(t => {
      const match = LabelMatches.first(t, "Old woodwork");
      return Object.isNull(match) ? null : [match.start, match.length];
    });

    expect(found).toEqual([[4, 4], [4, 1], [5, 2], [0, 1], null]);
  });
});
