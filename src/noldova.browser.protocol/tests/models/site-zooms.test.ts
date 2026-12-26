/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { SiteZooms } from "../../src/models/site-zooms.ts";

describe("SiteZooms", () => {
  it("round-trips its wire form", () => {
    const message: SiteZooms = SiteZooms.fromJson({ hosts: { "docs.example.com": 1.25, "[::1]": 0.5 } });

    expect(message).toEqual(new SiteZooms(new Map([["docs.example.com", 1.25], ["[::1]", 0.5]])));
    expect(message.toJson()).toEqual({ hosts: { "docs.example.com": 1.25, "[::1]": 0.5 } });
  });

  it("round-trips that no zoom can be read or kept", () => {
    const message: SiteZooms = SiteZooms.fromJson({ hosts: null });

    expect([message, message.toJson()]).toEqual([new SiteZooms(null), { hosts: null }]);
  });

  it.each([
    ["hosts", {}],
    ["hosts", { hosts: ["example.com"] }],
    ["hosts", { hosts: { wide: "1" } }],
    ["note", { hosts: {}, note: 1 }]
  ])("refuses a malformed %s", (field, value) => {
    expect(() => SiteZooms.fromJson(value)).toThrow(JsonException);
    expect(() => SiteZooms.fromJson(value)).toThrow(`$.${field}`);
  });
});
