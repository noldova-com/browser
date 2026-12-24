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

describe("Bookmark", () => {
  it("reads its wire form and writes the same, a page's and a folder's", () => {
    const page: Bookmark = Bookmark.fromJson({ id: 7, folder: 2, name: "Example", url: "https://example.com/a", isFavorite: true });
    const folder: Bookmark = Bookmark.fromJson({ id: 2, folder: null, name: "News", url: null, isFavorite: false });

    expect([page, folder]).toEqual([new Bookmark(7, 2, "Example", "https://example.com/a", true), new Bookmark(2, null, "News", null, false)]);
    expect([page.toJson(), folder.toJson()]).toEqual([
      { id: 7, folder: 2, name: "Example", url: "https://example.com/a", isFavorite: true }, { id: 2, folder: null, name: "News", url: null, isFavorite: false }
    ]);
    expect([page.isFolder, folder.isFolder]).toEqual([false, true]);
  });

  it.each([
    ["id", { id: 1.5 }],
    ["folder", { folder: "2" }],
    ["name", { name: null }],
    ["url", { url: 1 }],
    ["isFavorite", { isFavorite: 1 }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ id: 7, folder: 2, name: "Example", url: "https://example.com/a", isFavorite: true }, ...change };

    expect(() => Bookmark.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => Bookmark.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
