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

  it("names its page without a place in it, and with a path the site keeps after the address", () => {
    const pages: readonly (string | undefined)[] = ["https://github.com/a?b=1#top", "https://github.com/#/a", "https://github.com/#!a", "https://github.com/a"]
      .map(t => SuggestedSite.match("git", t, "", null)?.page);

    expect(pages).toEqual(["https://github.com/a?b=1", "https://github.com/#/a", "https://github.com/#!a", "https://github.com/a"]);
  });

  it("knows a page that stands only in the history, and keeps what was typed and the site's icon", () => {
    const sites: readonly (SuggestedSite | null)[] = [SuggestedSite.match("git", "https://github.com/", "", null, false, "data:image/png;base64,AA=="),
      SuggestedSite.match("git", "https://github.com/", "", null, true), SuggestedSite.match("git", "https://github.com/", "", "tab-1")];

    expect(sites.map(t => [t?.typed, t?.isVisit, t?.image])).toEqual([["git", true, "data:image/png;base64,AA=="], ["git", false, null], ["git", false, null]]);
  });

  it("takes only pages on the web", () => {
    expect([SuggestedSite.match("a", "", "About", "tab-1"), SuggestedSite.match("a", "about:blank", "About", "tab-1")]).toEqual([null, null]);
  });
});
