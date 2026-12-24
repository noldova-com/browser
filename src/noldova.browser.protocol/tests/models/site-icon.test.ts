/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SiteIcon } from "../../src/models/site-icon.ts";

describe("SiteIcon", () => {
  it("reads its wire form and writes the same", () => {
    const message: SiteIcon = SiteIcon.fromJson({ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" });

    expect(message).toEqual(new SiteIcon("example.com", "data:image/png;base64,iVBORw0KGgo="));
    expect(message.toJson()).toEqual({ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" });
  });

  it.each([
    ["host", { host: 1 }],
    ["image", { image: null }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ host: "example.com", image: "data:image/png;base64,iVBORw0KGgo=" }, ...change };

    expect(() => SiteIcon.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => SiteIcon.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
