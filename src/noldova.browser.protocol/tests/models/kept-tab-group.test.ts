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

describe("KeptTabGroup", () => {
  it("reads its wire form and writes the same", () => {
    const value = { id: "group-1", name: "Garden", color: "Green", pages: [{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }], keptAt: 5 };
    const message: KeptTabGroup = KeptTabGroup.fromJson(value);

    expect(message).toEqual(new KeptTabGroup("group-1", "Garden", "Green", [new ClosedPage("7c9e6679-7425-40de-944b-e07fc1f90ae7", "https://example.com/a", "Example", null)], 5));
    expect(message.toJson()).toEqual(value);
  });

  it.each([
    ["id", { id: 1 }],
    ["name", { name: null }],
    ["color", { color: 1 }],
    ["pages", { pages: null }],
    ["pages.0.url", { pages: [{ instance: "a", title: "a", image: null }] }],
    ["keptAt", { keptAt: 1.5 }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ id: "group-1", name: "Garden", color: "Green", pages: [{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }], keptAt: 5 }, ...change };

    expect(() => KeptTabGroup.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => KeptTabGroup.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
