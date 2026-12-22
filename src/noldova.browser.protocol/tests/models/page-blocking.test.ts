/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { PageBlocking } from "../../src/models/page-blocking.ts";

describe("PageBlocking", () => {
  it("reads its wire form and writes the same", () => {
    const message: PageBlocking = PageBlocking.fromJson({ instance: "one", state: "On", count: 3, hosts: [{ host: "ads.example", count: 3 }], tracking: "On", isTrackingPending: false });

    expect([message, message.toJson()]).toEqual([expect.any(PageBlocking), { instance: "one", state: "On", count: 3, hosts: [{ host: "ads.example", count: 3 }], tracking: "On", isTrackingPending: false }]);
  });

  it.each([
    ["instance", { instance: null }],
    ["state", { state: "Paused" }],
    ["count", { count: "3" }],
    ["tracking", { tracking: "Paused" }],
    ["isTrackingPending", { isTrackingPending: "Later" }],
    ["hosts.0.count", { hosts: [{ host: "ads.example", count: "3" }] }],
    ["other", { other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown %s, at the field's path", (field, change) => {
    expect(() => PageBlocking.fromJson({ ...{ instance: "one", state: "On", count: 3, hosts: [{ host: "ads.example", count: 3 }], tracking: "On", isTrackingPending: false }, ...change }, "$.a")).toThrow(JsonException);
    expect(() => PageBlocking.fromJson({ ...{ instance: "one", state: "On", count: 3, hosts: [{ host: "ads.example", count: 3 }], tracking: "On", isTrackingPending: false }, ...change }, "$.a")).toThrow(`$.a.${field}: `);
  });
});
