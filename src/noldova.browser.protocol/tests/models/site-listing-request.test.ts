/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SiteListingRequest } from "../../src/models/site-listing-request.ts";

describe("SiteListingRequest", () => {
  it.each([true, false])("round-trips its wire form, listed %s", isListed => {
    const json = { setting: "browser.popupSites", host: "example.com", isListed };

    const request: SiteListingRequest = SiteListingRequest.fromJson(json);

    expect(request).toEqual(new SiteListingRequest("browser.popupSites", "example.com", isListed));
    expect(request.toJson()).toEqual(json);
  });

  it.each([
    ["setting", { host: "example.com", isListed: true }],
    ["host", { setting: "browser.popupSites", host: 1, isListed: true }],
    ["isListed", { setting: "browser.popupSites", host: "example.com", isListed: "true" }],
    ["note", { setting: "browser.popupSites", host: "example.com", isListed: true, note: 1 }]
  ])("refuses a malformed %s", (field, value) => {
    expect(() => SiteListingRequest.fromJson(value)).toThrow(JsonException);
    expect(() => SiteListingRequest.fromJson(value)).toThrow(`$.${field}`);
  });
});
