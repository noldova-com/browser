/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { BookmarkMoveRequest } from "../../src/models/bookmark-move-request.ts";

describe("BookmarkMoveRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: BookmarkMoveRequest = BookmarkMoveRequest.fromJson({ id: 7, folder: null, place: 0 });

    expect(message).toEqual(new BookmarkMoveRequest(7, null, 0));
    expect(message.toJson()).toEqual({ id: 7, folder: null, place: 0 });
  });

  it.each([
    ["id", { id: "7" }],
    ["folder", { folder: "7" }],
    ["place", { place: "7" }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ id: 7, folder: null, place: 0 }, ...change };

    expect(() => BookmarkMoveRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => BookmarkMoveRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
