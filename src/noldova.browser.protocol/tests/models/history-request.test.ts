/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { HistoryRequest } from "../../src/models/history-request.ts";
import { HistoryVisit } from "../../src/models/history-visit.ts";

describe("HistoryRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: HistoryRequest = HistoryRequest.fromJson({ text: "garden", before: null });

    expect(message).toEqual(new HistoryRequest("garden", null));
    expect(message.toJson()).toEqual({ text: "garden", before: null });
  });

  it("carries the last entry the window has", () => {
    const request: HistoryRequest = new HistoryRequest("", new HistoryVisit(7, "https://example.com/a", "Example", 5));

    expect(HistoryRequest.fromJson(request.toJson())).toEqual(request);
  });

  it.each([
    ["text", { text: 1 }],
    ["before", { before: "7" }],
    ["before.id", { before: {} }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ text: "garden", before: null }, ...change };

    expect(() => HistoryRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => HistoryRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
