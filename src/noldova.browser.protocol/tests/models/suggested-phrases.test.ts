/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SuggestedPhrases } from "../../src/models/suggested-phrases.ts";

describe("SuggestedPhrases", () => {
  it("reads its wire form and writes the same", () => {
    const message: SuggestedPhrases = SuggestedPhrases.fromJson({ phrases: ["rust"] });

    expect(message).toEqual(new SuggestedPhrases(["rust"]));
    expect(message.toJson()).toEqual({ phrases: ["rust"] });
  });

  it.each([
    ["phrases", {}],
    ["phrases", { phrases: "rust" }],
    ["engine", { phrases: [], engine: "Bing" }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => SuggestedPhrases.fromJson(value)).toThrow(JsonException);
    expect(() => SuggestedPhrases.fromJson(value)).toThrow(`$.${field}`);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => SuggestedPhrases.fromJson("text")).toThrow("$: ");
  });
});
