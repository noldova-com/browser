/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SiteZoomsRequest } from "../../src/models/site-zooms-request.ts";

describe("SiteZoomsRequest", () => {
  it("round-trips its wire form", () => {
    const message: SiteZoomsRequest = SiteZoomsRequest.fromJson({ profileKey: "workspace-1" });

    expect(message).toEqual(new SiteZoomsRequest("workspace-1"));
    expect(message.toJson()).toEqual({ profileKey: "workspace-1" });
  });

  it.each([
    ["profileKey", {}],
    ["profileKey", { profileKey: 1 }],
    ["note", { profileKey: "links", note: 1 }]
  ])("refuses a malformed %s", (field, value) => {
    expect(() => SiteZoomsRequest.fromJson(value)).toThrow(JsonException);
    expect(() => SiteZoomsRequest.fromJson(value)).toThrow(`$.${field}`);
  });
});
