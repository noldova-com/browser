/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { BookmarkRequest } from "../../src/models/bookmark-request.ts";

describe("BookmarkRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: BookmarkRequest = BookmarkRequest.fromJson({ id: 7, inside: [8, 9] });

    expect(message).toEqual(new BookmarkRequest(7, [8, 9]));
    expect(message.toJson()).toEqual({ id: 7, inside: [8, 9] });
  });

  it("counts as an empty folder's or a page's when it doesn't tell what lay in it", () => {
    expect([BookmarkRequest.fromJson({ id: 7 }), new BookmarkRequest(7)].map(t => t.toJson())).toEqual([{ id: 7, inside: [] }, { id: 7, inside: [] }]);
  });

  it.each([
    ["id", { id: "7" }],
    ["inside", { inside: null }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ id: 7, inside: [] }, ...change };

    expect(() => BookmarkRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => BookmarkRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
