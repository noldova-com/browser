/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { SuggestedSite } from "../../../src/app/models/suggested-site.ts";

function rankOf(typed: string, address: string, title: string = ""): number | null {
  return SuggestedSite.match(typed, address, title, "tab-1")?.rank ?? null;
}

describe("SuggestedSite", () => {
  it("ranks the start of the address before a part of the host, a word of the title and any other place", () => {
    const ranks: readonly (number | null)[] = [
      rankOf("git", "https://github.com/"), rankOf("GitHub.com/nol", "https://github.com/noldova"), rankOf("you", "https://www.youtube.com/"), rankOf("www.you", "https://www.youtube.com/"),
      rankOf("exam", "https://docs.example.com/"), rankOf("bor", "https://docs.example.com/", "The borrow checker"),
      rankOf("hub", "https://github.com/"), rankOf("rrow", "https://docs.example.com/", "The borrow checker"),
      rankOf("h", "https://ab.test/c/h"), rankOf("zebra", "https://github.com/", "GitHub")
    ];

    expect(ranks).toEqual([0, 0, 0, 0, 1, 2, 3, 3, null, null]);
  });

  it("knows a bookmark from an open tab", () => {
    expect([SuggestedSite.match("git", "https://github.com/", "", "tab-1")?.isBookmark, SuggestedSite.match("git", "https://github.com/", "", null, true)?.isBookmark]).toEqual([false, true]);
  });

  it("takes only pages on the web", () => {
    expect([SuggestedSite.match("a", "", "About", "tab-1"), SuggestedSite.match("a", "about:blank", "About", "tab-1")]).toEqual([null, null]);
  });

  it.each([
    ["git", "https://github.com/noldova", "github.com"], ["GIT", "https://github.com/", "github.com"], ["you", "https://www.youtube.com/", "youtube.com"], ["www.y", "https://www.youtube.com/", "www.youtube.com"],
    ["github.com", "https://github.com/", null], ["hub", "https://github.com/", null], ["git", "http://github.com/", null], ["git", "https://github.com:8443/", null]
  ])("completes %j at %s with %j", (typed: string, address: string, host: string | null) => {
    expect(SuggestedSite.match(typed, address, "", "tab-1")?.completionOf(typed)).toBe(host);
  });
});
