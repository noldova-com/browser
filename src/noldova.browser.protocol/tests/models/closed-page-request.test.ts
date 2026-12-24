/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { ClosedPageRequest } from "../../src/models/closed-page-request.ts";

describe("ClosedPageRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: ClosedPageRequest = ClosedPageRequest.fromJson({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7" });

    expect(message).toEqual(new ClosedPageRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7"));
    expect(message.toJson()).toEqual({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7" });
  });

  it("names the tab closed last with null", () => {
    expect([ClosedPageRequest.fromJson({ instance: null }).instance, new ClosedPageRequest(null).toJson()]).toEqual([null, { instance: null }]);
  });

  it.each([
    ["instance", { instance: 1 }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7" }, ...change };

    expect(() => ClosedPageRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => ClosedPageRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
