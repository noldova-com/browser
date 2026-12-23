/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { TypedSites } from "../../src/models/typed-sites.ts";

describe("TypedSites", () => {
  it("reads its wire form and writes the same", () => {
    const message: TypedSites = TypedSites.fromJson({ hosts: ["example.com"] });

    expect(message).toEqual(new TypedSites(["example.com"]));
    expect(message.toJson()).toEqual({ hosts: ["example.com"] });
  });

  it.each([
    ["hosts", {}],
    ["hosts", { hosts: [1] }],
    ["count", { hosts: [], count: 0 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => TypedSites.fromJson(value)).toThrow(JsonException);
    expect(() => TypedSites.fromJson(value)).toThrow(`$.${field}`);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => TypedSites.fromJson("text")).toThrow("$: ");
  });
});
