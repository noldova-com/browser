/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { Bookmark } from "../../src/models/bookmark.ts";
import { BookmarkListing } from "../../src/models/bookmark-listing.ts";
import { SiteIcon } from "../../src/models/site-icon.ts";

describe("BookmarkListing", () => {
  it("reads its wire form and writes the same", () => {
    const message: BookmarkListing = BookmarkListing.fromJson({ bookmarks: [{ id: 7, folder: null, name: "Example", url: "https://example.com/a", isFavorite: false }], icons: [{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }] });

    expect(message).toEqual(new BookmarkListing([new Bookmark(7, null, "Example", "https://example.com/a", false)], [new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo=")]));
    expect(message.toJson()).toEqual({ bookmarks: [{ id: 7, folder: null, name: "Example", url: "https://example.com/a", isFavorite: false }], icons: [{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }] });
  });

  it.each([
    ["bookmarks.0", { bookmarks: [1] }],
    ["bookmarks.0.id", { bookmarks: [{}] }],
    ["icons", { icons: null }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ bookmarks: [{ id: 7, folder: null, name: "Example", url: "https://example.com/a", isFavorite: false }], icons: [{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }] }, ...change };

    expect(() => BookmarkListing.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => BookmarkListing.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
