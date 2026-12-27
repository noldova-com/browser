/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { BrowsingDataPart } from "../../src/enums/browsing-data-part.ts";
import { BrowsingDataRequest } from "../../src/models/browsing-data-request.ts";

describe("BrowsingDataRequest", () => {
  it.each([
    { profileKey: "folder-1", part: "SiteData", since: null }, { profileKey: "folder-1", part: "Answers", since: null }, { profileKey: "links", part: "History", since: null },
    { profileKey: "links", part: "History", since: 1_798_000_000_000 }
  ])("reads its wire form and writes the same: %j", value => {
    const request: BrowsingDataRequest = BrowsingDataRequest.fromJson(value);

    expect([request, { ...request }, request.toJson()]).toEqual([expect.any(BrowsingDataRequest), value, value]);
  });

  it("clears all of the part without a time", () => {
    expect(new BrowsingDataRequest("links", BrowsingDataPart.History).toJson()).toEqual({ profileKey: "links", part: "History", since: null });
  });

  it.each([
    ["profileKey", { part: "SiteData", since: null }],
    ["profileKey", { profileKey: [], part: "SiteData", since: null }],
    ["part", { profileKey: "folder-1", since: null }],
    ["part", { profileKey: "folder-1", part: "Bookmarks", since: null }],
    ["since", { profileKey: "links", part: "History" }],
    ["since", { profileKey: "links", part: "History", since: "yesterday" }],
    ["since", { profileKey: "links", part: "SiteData", since: 1 }],
    ["since", { profileKey: "links", part: "SavedFiles", since: 1 }],
    ["since", { profileKey: "links", part: "Answers", since: 1 }],
    ["instance", { profileKey: "folder-1", part: "SiteData", since: null, instance: "page" }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => BrowsingDataRequest.fromJson(value)).toThrow(JsonException);
    expect(() => BrowsingDataRequest.fromJson(value)).toThrow(`$.${field}: `);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => BrowsingDataRequest.fromJson(undefined)).toThrow("$: ");
  });
});
