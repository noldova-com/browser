/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SuggestionRequest } from "../../src/models/suggestion-request.ts";

describe("SuggestionRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: SuggestionRequest = SuggestionRequest.fromJson({ text: "rust" });

    expect(message).toEqual(new SuggestionRequest("rust"));
    expect(message.toJson()).toEqual({ text: "rust" });
  });

  it.each([
    ["text", {}],
    ["text", { text: 1 }],
    ["url", { text: "rust", url: "https://example.com/" }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => SuggestionRequest.fromJson(value)).toThrow(JsonException);
    expect(() => SuggestionRequest.fromJson(value)).toThrow(`$.${field}`);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => SuggestionRequest.fromJson("text")).toThrow("$: ");
  });
});
