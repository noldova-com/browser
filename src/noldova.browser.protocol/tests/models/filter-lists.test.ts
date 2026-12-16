/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { FilterLists } from "../../src/models/filter-lists.ts";

describe("FilterLists", () => {
  it("reads its wire form and writes the same", () => {
    const message: FilterLists = FilterLists.fromJson({ titles: ["EasyList"], updatedAt: 5, isUpdating: false, hasFailed: true });

    expect([message, message.toJson()]).toEqual([expect.any(FilterLists), { titles: ["EasyList"], updatedAt: 5, isUpdating: false, hasFailed: true }]);
  });

  it.each([
    ["titles", { titles: "EasyList" }],
    ["updatedAt", { updatedAt: "5" }],
    ["isUpdating", { isUpdating: 1 }],
    ["hasFailed", { hasFailed: null }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    expect(() => FilterLists.fromJson({ ...{ titles: ["EasyList"], updatedAt: 5, isUpdating: false, hasFailed: true }, ...change }, "$.a")).toThrow(JsonException);
    expect(() => FilterLists.fromJson({ ...{ titles: ["EasyList"], updatedAt: 5, isUpdating: false, hasFailed: true }, ...change }, "$.a")).toThrow(`$.a.${field}: `);
  });
});
