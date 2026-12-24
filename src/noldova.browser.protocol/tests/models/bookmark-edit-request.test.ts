/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { BookmarkEditRequest } from "../../src/models/bookmark-edit-request.ts";

describe("BookmarkEditRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: BookmarkEditRequest = BookmarkEditRequest.fromJson({ id: 7, name: "Example", url: "https://example.com/a", folder: 3, isFavorite: true });

    expect(message).toEqual(new BookmarkEditRequest(7, "Example", "https://example.com/a", 3, true));
    expect(message.toJson()).toEqual({ id: 7, name: "Example", url: "https://example.com/a", folder: 3, isFavorite: true });
  });

  it.each([
    ["id", { id: "7" }],
    ["name", { name: null }],
    ["url", { url: 1 }],
    ["folder", { folder: "3" }],
    ["isFavorite", { isFavorite: null }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ id: 7, name: "Example", url: "https://example.com/a", folder: 3, isFavorite: true }, ...change };

    expect(() => BookmarkEditRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => BookmarkEditRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
