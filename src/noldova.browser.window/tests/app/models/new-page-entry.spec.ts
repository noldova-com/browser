/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BookmarkTree, ClosedPage } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { NewPageEntry } from "../../../src/app/models/new-page-entry.ts";

const ICON: string = "data:image/png;base64,AA==";
const IMAGES: ReadonlyMap<string, string> = new Map<string, string>([["docs.example.com:8443", ICON]]);

describe("NewPageEntry", () => {
  it("shows the marked bookmarks in the order of the Bookmarks page, also from inside folders, and no folder", () => {
    const tree: BookmarkTree = new BookmarkTree([new Bookmark(1, null, "News", null, false), new Bookmark(2, null, "Last", "https://last.example/", true), new Bookmark(3, 1, "Inside", "https://docs.example.com:8443/a", true),
      new Bookmark(4, 1, "Unmarked", "https://other.example/", false), new Bookmark(5, null, "Odd", null, true)]);

    expect(NewPageEntry.favorites(tree, IMAGES).map(t => [t.key, t.url, t.name, t.host, t.image, t.tooltip])).toEqual([
      ["3", "https://docs.example.com:8443/a", "Inside", "docs.example.com:8443", ICON, "Inside\nhttps://docs.example.com:8443/a"],
      ["2", "https://last.example/", "Last", "last.example", null, "Last\nhttps://last.example/"]
    ]);
  });

  it("shows the first 12 favorites and the first 8 closed tabs", () => {
    const tree: BookmarkTree = new BookmarkTree(Array.from({ length: 13 }, (_, index) => new Bookmark(index + 1, null, `${index}`, `https://example.com/${index}`, true)));
    const closed: readonly ClosedPage[] = Array.from({ length: 9 }, (_, index) => new ClosedPage(`closed-${index}`, `https://example.com/${index}`, `${index}`, null));

    expect([NewPageEntry.favorites(tree, IMAGES).map(t => t.name), NewPageEntry.closed(closed, IMAGES).map(t => t.key)])
      .toEqual([Array.from({ length: 12 }, (_, index) => `${index}`), Array.from({ length: 8 }, (_, index) => `closed-${index}`)]);
  });

  it("shows a closed tab's own icon, or its site's when it has none or not an image in itself", () => {
    const own: string = "data:image/gif;base64,AA==";
    const closed: readonly ClosedPage[] = [own, null, "https://evil.example/pixel.png"].map(t => new ClosedPage("closed", "https://docs.example.com:8443/", "Docs", t));

    expect(NewPageEntry.closed(closed, IMAGES).map(t => t.image)).toEqual([own, ICON, ICON]);
  });

  it("shows the address in place of a blank name, whole when it isn't one, and no host that would only say the name again", () => {
    const closed: readonly ClosedPage[] = [new ClosedPage("a", "https://docs.example.com:8443/a", " ", null), new ClosedPage("b", "not an address", "", null),
      new ClosedPage("c", "https://docs.example.com:8443/a", " docs.example.com:8443 ", null), new ClosedPage("d", "https://docs.example.com:8443/a", "Docs", null)];

    expect(NewPageEntry.closed(closed, IMAGES).map(t => [t.name, t.host, t.image]))
      .toEqual([["docs.example.com:8443/a", "", ICON], ["not an address", "", null], [" docs.example.com:8443 ", "", ICON], ["Docs", "docs.example.com:8443", ICON]]);
  });
});
