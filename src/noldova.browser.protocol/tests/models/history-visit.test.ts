/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { HistoryVisit } from "../../src/models/history-visit.ts";

describe("HistoryVisit", () => {
  it("reads its wire form and writes the same", () => {
    const message: HistoryVisit = HistoryVisit.fromJson({ id: 7, url: "https://example.com/a", title: "Example", visitedAt: 1_700_000_000_000 });

    expect(message).toEqual(new HistoryVisit(7, "https://example.com/a", "Example", 1_700_000_000_000));
    expect(message.toJson()).toEqual({ id: 7, url: "https://example.com/a", title: "Example", visitedAt: 1_700_000_000_000 });
  });

  it.each([
    ["id", { id: 1.5 }],
    ["url", { url: 1 }],
    ["title", { title: null }],
    ["visitedAt", { visitedAt: "now" }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ id: 7, url: "https://example.com/a", title: "Example", visitedAt: 1_700_000_000_000 }, ...change };

    expect(() => HistoryVisit.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => HistoryVisit.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
