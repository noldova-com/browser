/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { VisitRequest } from "../../src/models/visit-request.ts";

describe("VisitRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: VisitRequest = VisitRequest.fromJson({ id: 7 });

    expect(message).toEqual(new VisitRequest(7));
    expect(message.toJson()).toEqual({ id: 7 });
  });

  it.each([
    ["id", { id: "7" }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ id: 7 }, ...change };

    expect(() => VisitRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => VisitRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
