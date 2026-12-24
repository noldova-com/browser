/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { ClosedPage } from "../../src/models/closed-page.ts";
import { ClosedPageListing } from "../../src/models/closed-page-listing.ts";

describe("ClosedPageListing", () => {
  it("reads its wire form and writes the same", () => {
    const message: ClosedPageListing = ClosedPageListing.fromJson({ pages: [{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }] });

    expect(message).toEqual(new ClosedPageListing([new ClosedPage("7c9e6679-7425-40de-944b-e07fc1f90ae7", "https://example.com/a", "Example", null)]));
    expect(message.toJson()).toEqual({ pages: [{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }] });
  });

  it.each([
    ["pages", { pages: null }],
    ["pages.0.url", { pages: [{ instance: "a", title: "a", image: null }] }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ pages: [{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }] }, ...change };

    expect(() => ClosedPageListing.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => ClosedPageListing.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
