/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { BrowsingDataPart } from "../../src/enums/browsing-data-part.ts";
import { BrowsingDataLeft } from "../../src/models/browsing-data-left.ts";

describe("BrowsingDataLeft", () => {
  it.each(Object.values(BrowsingDataPart))("reads its wire form and writes the same, for the part %s", part => {
    const left: BrowsingDataLeft = BrowsingDataLeft.fromJson({ part });

    expect([left, left.part, left.toJson()]).toEqual([expect.any(BrowsingDataLeft), part, { part }]);
  });

  it.each([
    ["$.part", {}],
    ["$.part", { part: "Bookmarks" }],
    ["$.since", { part: "SiteData", since: null }],
    ["$", null]
  ])("refuses a wrong wire form, at %s", (path, value) => {
    expect(() => BrowsingDataLeft.fromJson(value)).toThrow(JsonException);
    expect(() => BrowsingDataLeft.fromJson(value)).toThrow(`${path}: `);
  });
});
