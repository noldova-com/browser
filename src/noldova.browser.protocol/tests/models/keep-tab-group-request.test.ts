/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { KeepTabGroupRequest } from "../../src/models/keep-tab-group-request.ts";

describe("KeepTabGroupRequest", () => {
  it("reads its wire form and writes the same", () => {
    const value = { name: "Garden", color: "Green", instances: ["7c9e6679-7425-40de-944b-e07fc1f90ae7"] };
    const message: KeepTabGroupRequest = KeepTabGroupRequest.fromJson(value);

    expect(message).toEqual(new KeepTabGroupRequest("Garden", "Green", ["7c9e6679-7425-40de-944b-e07fc1f90ae7"]));
    expect(message.toJson()).toEqual(value);
  });

  it.each([
    ["name", { name: null }],
    ["color", { color: 1 }],
    ["instances", { instances: "a" }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ name: "Garden", color: "Green", instances: ["7c9e6679-7425-40de-944b-e07fc1f90ae7"] }, ...change };

    expect(() => KeepTabGroupRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => KeepTabGroupRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
