/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException, type JsonObject } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { Bookmark } from "../../src/models/bookmark.ts";
import { BookmarkEditRequest } from "../../src/models/bookmark-edit-request.ts";

describe("BookmarkEditRequest", () => {
  const known: Bookmark = new Bookmark(7, null, "Garden", "https://example.com/", false);

  it("reads its wire form and writes the same", () => {
    const message: BookmarkEditRequest = BookmarkEditRequest.fromJson({ id: 7, name: "Example", url: "https://example.com/a", folder: 3, isFavorite: true, known: known.toJson() });

    expect(message).toEqual(new BookmarkEditRequest(7, "Example", "https://example.com/a", 3, true, known));
    expect(message.toJson()).toEqual({ id: 7, name: "Example", url: "https://example.com/a", folder: 3, isFavorite: true, known: known.toJson() });
  });

  it("knows no bookmark when it doesn't tell one", () => {
    const value: JsonObject = { id: 7, name: "Example", url: null, folder: null, isFavorite: false };

    expect([BookmarkEditRequest.fromJson(value).known, new BookmarkEditRequest(7, "Example", null, null, false).toJson()]).toEqual([null, value]);
  });

  it.each([
    ["id", { id: "7" }],
    ["name", { name: null }],
    ["url", { url: 1 }],
    ["folder", { folder: "3" }],
    ["isFavorite", { isFavorite: null }],
    ["known", { known: null }],
    ["known.name", { known: { ...known.toJson(), name: 1 } }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ id: 7, name: "Example", url: "https://example.com/a", folder: 3, isFavorite: true, known: known.toJson() }, ...change };

    expect(() => BookmarkEditRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => BookmarkEditRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
