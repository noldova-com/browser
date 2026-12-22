/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { PageOpeningRequest } from "../../src/models/page-opening-request.ts";

describe("PageOpeningRequest", () => {
  it("reads its wire form and writes the same", () => {
    const request: PageOpeningRequest = PageOpeningRequest.fromJson({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", opener: "0f8fad5b-d9cb-469f-a165-70867728950e" });

    expect([request, request.instance, request.opener, request.toJson()]).toEqual([expect.any(PageOpeningRequest), "7c9e6679-7425-40de-944b-e07fc1f90ae7", "0f8fad5b-d9cb-469f-a165-70867728950e",
      { instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", opener: "0f8fad5b-d9cb-469f-a165-70867728950e" }]);
  });

  it.each([
    ["instance", { opener: "page" }],
    ["opener", { instance: "page" }],
    ["opener", { instance: "page", opener: null }],
    ["profileKey", { instance: "page", opener: "other", profileKey: "links" }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => PageOpeningRequest.fromJson(value)).toThrow(JsonException);
    expect(() => PageOpeningRequest.fromJson(value)).toThrow(`$.${field}: `);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => PageOpeningRequest.fromJson("page")).toThrow("$: ");
  });
});
