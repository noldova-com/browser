/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SearchOpening } from "../../src/models/search-opening.ts";

describe("SearchOpening", () => {
  it("reads its wire form and writes the same", () => {
    const message: SearchOpening = SearchOpening.fromJson({ url: "https://duckduckgo.com/?q=rust", opensTab: true });

    expect(message).toEqual(new SearchOpening("https://duckduckgo.com/?q=rust", true));
    expect(message.toJson()).toEqual({ url: "https://duckduckgo.com/?q=rust", opensTab: true });
  });

  it.each([
    ["opensTab", { url: "https://duckduckgo.com/" }],
    ["url", { url: 1, opensTab: false }],
    ["text", { opensTab: false, text: "rust" }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => SearchOpening.fromJson(value)).toThrow(JsonException);
    expect(() => SearchOpening.fromJson(value)).toThrow(`$.${field}`);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => SearchOpening.fromJson("text")).toThrow("$: ");
  });

  it("has no address when the search is too long for one", () => {
    expect([SearchOpening.fromJson({ opensTab: false }).url, new SearchOpening(null, false).toJson()]).toEqual([null, { opensTab: false }]);
  });
});
