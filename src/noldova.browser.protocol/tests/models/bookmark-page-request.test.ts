/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { BookmarkPageRequest } from "../../src/models/bookmark-page-request.ts";

describe("BookmarkPageRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: BookmarkPageRequest = BookmarkPageRequest.fromJson({ url: "https://example.com/a", name: "Example", image: "data:image/png;base64,iVBORw0KGgo=" });

    expect(message).toEqual(new BookmarkPageRequest("https://example.com/a", "Example", "data:image/png;base64,iVBORw0KGgo="));
    expect(message.toJson()).toEqual({ url: "https://example.com/a", name: "Example", image: "data:image/png;base64,iVBORw0KGgo=" });
  });

  it("takes no picture that isn't an icon", () => {
    expect(["https://example.com/a.png", "data:image/svg+xml,a", null].map(t => new BookmarkPageRequest("https://example.com/a", "Example", t).image)).toEqual([null, null, null]);
  });

  it.each([
    ["url", { url: null }],
    ["name", { name: null }],
    ["image", { image: 1 }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ url: "https://example.com/a", name: "Example", image: "data:image/png;base64,iVBORw0KGgo=" }, ...change };

    expect(() => BookmarkPageRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => BookmarkPageRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
