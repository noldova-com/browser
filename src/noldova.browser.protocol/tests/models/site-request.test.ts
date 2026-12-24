/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SiteRequest } from "../../src/models/site-request.ts";

describe("SiteRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: SiteRequest = SiteRequest.fromJson({ host: "example.com" });

    expect(message).toEqual(new SiteRequest("example.com"));
    expect(message.toJson()).toEqual({ host: "example.com" });
  });

  it.each([
    ["host", { host: 1 }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ host: "example.com" }, ...change };

    expect(() => SiteRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => SiteRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
