/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { ZoomRequest } from "../../src/models/zoom-request.ts";

describe("ZoomRequest", () => {
  it.each([
    [{ instance: "page-1", host: "example.com", zoom: 1.25 }, new ZoomRequest("page-1", "example.com", 1.25)],
    [{ instance: "page-1", host: "example.com" }, new ZoomRequest("page-1", "example.com", null)]
  ])("round-trips its wire form %o", (json, expected) => {
    const request: ZoomRequest = ZoomRequest.fromJson(json);

    expect(request).toEqual(expected);
    expect(request.toJson()).toEqual(json);
  });

  it.each([
    ["instance", { host: "example.com" }],
    ["host", { instance: "page-1" }],
    ["zoom", { instance: "page-1", host: "example.com", zoom: null }],
    ["note", { instance: "page-1", host: "example.com", note: 1 }]
  ])("refuses a malformed %s", (field, value) => {
    expect(() => ZoomRequest.fromJson(value)).toThrow(JsonException);
    expect(() => ZoomRequest.fromJson(value)).toThrow(`$.${field}`);
  });
});
