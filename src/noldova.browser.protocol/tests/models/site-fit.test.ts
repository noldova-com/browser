/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { SiteFit } from "../../src/models/site-fit.ts";

describe("SiteFit", () => {
  it("ranks the start of the address before a part of the host, a word of the title and any other place", () => {
    const ranks: readonly (number | null)[] = [
      SiteFit.rankOf("git", "https://github.com/", ""), SiteFit.rankOf("GitHub.com/nol", "https://github.com/noldova", ""), SiteFit.rankOf(" you ", "https://www.youtube.com/", ""),
      SiteFit.rankOf("www.you", "https://www.youtube.com/", ""), SiteFit.rankOf("exam", "https://docs.example.com/", ""), SiteFit.rankOf("bor", "https://docs.example.com/", "The borrow checker"),
      SiteFit.rankOf("hub", "https://github.com/", ""), SiteFit.rankOf("rrow", "https://docs.example.com/", "The borrow checker"),
      SiteFit.rankOf("h", "https://ab.test/c/h", ""), SiteFit.rankOf("zebra", "https://github.com/", "GitHub")
    ];

    expect(ranks).toEqual([0, 0, 0, 0, 1, 2, 3, 3, null, null]);
  });

  it("takes only pages on the web", () => {
    expect([SiteFit.rankOf("a", "", "About"), SiteFit.rankOf("a", "about:blank", "About")]).toEqual([null, null]);
  });

  it("takes a leading www. off a host, and nothing else", () => {
    expect(["www.example.com", "example.com", "www2.example.com"].map(t => SiteFit.withoutPrefix(t))).toEqual(["example.com", "example.com", "www2.example.com"]);
  });
});
