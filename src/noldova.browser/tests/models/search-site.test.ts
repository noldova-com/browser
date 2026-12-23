/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SearchEngine } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import type { SearchSite } from "../../src/models/search-site.ts";
import { Resources } from "../../src/resources.ts";

function siteOf(engine: SearchEngine): SearchSite | undefined {
  return Resources.searchSites.find(t => t.engine === engine);
}

describe("SearchSite", () => {
  it("has one for each engine, all over https", () => {
    expect(Resources.searchSites.map(t => t.engine)).toEqual(Object.values(SearchEngine));
    expect(Resources.searchSites.flatMap(t => [t.searchFor("a"), t.suggestFor("a")]).every(t => t.startsWith("https://"))).toBe(true);
  });

  it("writes the text into the addresses as one value, whatever signs it has", () => {
    const site: SearchSite | undefined = siteOf(SearchEngine.DuckDuckGo);

    expect(site?.searchFor("a&b=c #1 ü?")).toBe("https://duckduckgo.com/?q=a%26b%3Dc%20%231%20%C3%BC%3F");
    expect(site?.searchFor("half \uD83D")).toBe("https://duckduckgo.com/?q=half%20%EF%BF%BD");
    expect(site?.suggestFor("salt & pepper")).toBe("https://duckduckgo.com/ac/?type=list&q=salt%20%26%20pepper");
  });

  it("knows its own search pages and the addresses its results' links go through, and no other site", () => {
    expect(Resources.searchSites.every(t => t.holds(t.searchFor("a")))).toBe(true);
    expect(["https://duckduckgo.com/l/?uddg=x", "https://html.duckduckgo.com/html/"].map(t => siteOf(SearchEngine.DuckDuckGo)?.holds(t))).toEqual([true, true]);
    expect(["https://www.bing.com/ck/a?u=x", "https://cn.bing.com/", "https://notbing.com/", "https://bing.com.example/"].map(t => siteOf(SearchEngine.Bing)?.holds(t)))
      .toEqual([true, true, false, false]);
    expect(["https://google.com/url?q=x", "https://www.google.co.uk/", "https://consent.google.com/", "https://docs.google.com/", "https://google.com.example/", "nothing"]
      .map(t => siteOf(SearchEngine.Google)?.holds(t))).toEqual([true, true, true, false, false, false]);
    expect(["https://search.brave.com/", "https://brave.com/"].map(t => siteOf(SearchEngine.Brave)?.holds(t))).toEqual([true, false]);
  });
});
