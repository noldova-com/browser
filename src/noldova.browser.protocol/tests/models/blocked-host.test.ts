/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { BlockedHost } from "../../src/models/blocked-host.ts";

describe("BlockedHost", () => {
  it("reads its wire form and writes the same", () => {
    const message: BlockedHost = BlockedHost.fromJson({ host: "ads.example", count: 3 });

    expect([message, message.toJson()]).toEqual([expect.any(BlockedHost), { host: "ads.example", count: 3 }]);
  });

  it.each([
    ["host", { host: 1 }],
    ["count", { count: 1.5 }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    expect(() => BlockedHost.fromJson({ ...{ host: "ads.example", count: 3 }, ...change }, "$.a")).toThrow(JsonException);
    expect(() => BlockedHost.fromJson({ ...{ host: "ads.example", count: 3 }, ...change }, "$.a")).toThrow(`$.a.${field}: `);
  });
});
