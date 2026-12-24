/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { HistoryListing } from "../../src/models/history-listing.ts";
import { HistoryVisit } from "../../src/models/history-visit.ts";
import { SiteIcon } from "../../src/models/site-icon.ts";

describe("HistoryListing", () => {
  it("reads its wire form and writes the same", () => {
    const message: HistoryListing = HistoryListing.fromJson({ visits: [{ id: 7, url: "https://example.com/a", title: "Example", visitedAt: 5 }], icons: [{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }], hasMore: true });

    expect(message).toEqual(new HistoryListing([new HistoryVisit(7, "https://example.com/a", "Example", 5)], [new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo=")], true));
    expect(message.toJson()).toEqual({ visits: [{ id: 7, url: "https://example.com/a", title: "Example", visitedAt: 5 }], icons: [{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }], hasMore: true });
  });

  it.each([
    ["visits.0", { visits: [1] }],
    ["visits.0.id", { visits: [{}] }],
    ["icons", { icons: null }],
    ["hasMore", { hasMore: 1 }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ visits: [{ id: 7, url: "https://example.com/a", title: "Example", visitedAt: 5 }], icons: [{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }], hasMore: true }, ...change };

    expect(() => HistoryListing.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => HistoryListing.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
