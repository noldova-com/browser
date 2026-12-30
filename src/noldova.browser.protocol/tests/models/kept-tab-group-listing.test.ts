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
import { KeptTabGroup } from "../../src/models/kept-tab-group.ts";
import { KeptTabGroupListing } from "../../src/models/kept-tab-group-listing.ts";

describe("KeptTabGroupListing", () => {
  it("reads its wire form and writes the same", () => {
    const value = { groups: [{ id: "group-1", name: "Garden", color: "Green", pages: [{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }], keptAt: 5 }], restorable: ["group-2"] };
    const message: KeptTabGroupListing = KeptTabGroupListing.fromJson(value);

    expect(message).toEqual(new KeptTabGroupListing([new KeptTabGroup("group-1", "Garden", "Green", [new ClosedPage("7c9e6679-7425-40de-944b-e07fc1f90ae7", "https://example.com/a", "Example", null)], 5)], ["group-2"]));
    expect(new KeptTabGroupListing([]).toJson()).toEqual({ groups: [], restorable: [] });
    expect(message.toJson()).toEqual(value);
  });

  it.each([
    ["groups", { groups: null }],
    ["groups.0.id", { groups: [{ name: "a", color: "a", pages: [], keptAt: 1 }] }],
    ["restorable", { restorable: null }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ groups: [{ id: "group-1", name: "Garden", color: "Green", pages: [{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }], keptAt: 5 }], restorable: [] }, ...change };

    expect(() => KeptTabGroupListing.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => KeptTabGroupListing.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
