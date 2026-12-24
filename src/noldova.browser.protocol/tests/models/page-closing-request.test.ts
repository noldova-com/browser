/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { PageClosingRequest } from "../../src/models/page-closing-request.ts";

describe("PageClosingRequest", () => {
  it("reads its wire form and writes the same", () => {
    const message: PageClosingRequest = PageClosingRequest.fromJson({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", title: "Example" });

    expect(message).toEqual(new PageClosingRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7", "Example"));
    expect(message.toJson()).toEqual({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", title: "Example" });
  });

  it("has no title for a page the person didn't close, and an empty one for a closed page without a title", () => {
    expect([PageClosingRequest.fromJson({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7" }).title, new PageClosingRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7").toJson(), new PageClosingRequest("7c9e6679-7425-40de-944b-e07fc1f90ae7", "").toJson()])
      .toEqual([undefined, { instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7" }, { instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", title: "" }]);
  });

  it.each([
    ["instance", { instance: 1 }],
    ["title", { title: 1 }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", title: "Example" }, ...change };

    expect(() => PageClosingRequest.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => PageClosingRequest.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
