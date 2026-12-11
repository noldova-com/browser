/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { PageShare } from "../../src/models/page-share.ts";

const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const SITE: string = "https://mail.example.com";

describe("PageShare", () => {
  it("reads its wire form and writes the same, with a copy of its sites", () => {
    const sites: string[] = [SITE];
    const share: PageShare = new PageShare(INSTANCE, "session-1", "Scout", sites);
    const json = share.toJson();
    sites.push("https://other.example.com");

    expect(PageShare.fromJson(json)).toEqual(new PageShare(INSTANCE, "session-1", "Scout", [SITE]));
    expect(json).toEqual({ instance: INSTANCE, session: "session-1", agentName: "Scout", sites: [SITE] });
  });

  it.each([
    ["instance", { session: "s", agentName: "", sites: [] }],
    ["session", { instance: INSTANCE, session: 1, agentName: "", sites: [] }],
    ["agentName", { instance: INSTANCE, session: "s", sites: [] }],
    ["sites", { instance: INSTANCE, session: "s", agentName: "", sites: [1] }],
    ["page", { instance: INSTANCE, session: "s", agentName: "", sites: [], page: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, value) => {
    expect(() => PageShare.fromJson(value, "$.shares.0")).toThrow(JsonException);
    expect(() => PageShare.fromJson(value, "$.shares.0")).toThrow(`$.shares.0.${field}`);
  });
});
