/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { ClosedPage } from "../../src/models/closed-page.ts";

describe("ClosedPage", () => {
  it("reads its wire form and writes the same", () => {
    const message: ClosedPage = ClosedPage.fromJson({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null });

    expect(message).toEqual(new ClosedPage("7c9e6679-7425-40de-944b-e07fc1f90ae7", "https://example.com/a", "Example", null));
    expect(message.toJson()).toEqual({ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null });
  });

  it("round trips that a page led the tab to its address, and leaves it out otherwise", () => {
    const page = { instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "http://127.0.0.1:1455/", title: "Tool", image: null };
    const led: ClosedPage = ClosedPage.fromJson({ ...page, isLed: true });

    expect([led.isLed, led.toJson(), ClosedPage.fromJson(page).isLed, ClosedPage.fromJson({ ...page, isLed: false }).toJson()]).toEqual([true, { ...page, isLed: true }, false, page]);
  });

  it.each([
    ["instance", { instance: 1 }],
    ["url", { url: null }],
    ["title", { title: null }],
    ["image", { image: 1 }],
    ["isLed", { isLed: "yes" }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    const value: object = { ...{ instance: "7c9e6679-7425-40de-944b-e07fc1f90ae7", url: "https://example.com/a", title: "Example", image: null }, ...change };

    expect(() => ClosedPage.fromJson(value, "$.a")).toThrow(JsonException);
    expect(() => ClosedPage.fromJson(value, "$.a")).toThrow(`$.a.${field}: `);
  });
});
