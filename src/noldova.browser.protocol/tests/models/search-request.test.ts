/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SearchRequest } from "../../src/models/search-request.ts";

describe("SearchRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: SearchRequest = SearchRequest.fromJson({ text: "rust", instance: "page-1" });

    expect(message).toEqual(new SearchRequest("rust", "page-1"));
    expect(message.toJson()).toEqual({ text: "rust", instance: "page-1" });
  });

  it.each([
    ["text", { instance: "page-1" }],
    ["instance", { text: "rust" }],
    ["url", { text: "rust", instance: "page-1", url: "https://example.com/" }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => SearchRequest.fromJson(value)).toThrow(JsonException);
    expect(() => SearchRequest.fromJson(value)).toThrow(`$.${field}`);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => SearchRequest.fromJson("text")).toThrow("$: ");
  });
});
