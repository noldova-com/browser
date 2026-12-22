/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { TrackingSites } from "../../src/models/tracking-sites.ts";

describe("TrackingSites", () => {
  it("reads the hosts Noldova Desktop takes and names the others", () => {
    const text: string = "Shop.example, https://news.example./a, log_in.example, [::1]";

    expect([TrackingSites.read(text), TrackingSites.refusedIn(text), TrackingSites.refusedIn("shop.example")]).toEqual([["shop.example", "news.example"], ["log_in.example"], []]);
  });

  it("takes the first 1,000 hosts and names the ones after them", () => {
    const hosts: readonly string[] = Array.from({ length: 1_001 }, (_, t) => `a${t}.example`);

    expect([TrackingSites.read(hosts.join()).length, TrackingSites.refusedIn(hosts.join())]).toEqual([1_000, ["a1000.example"]]);
  });

  it.each([
    ["https://shop.example/a", true, true],
    ["http://www.shop.example:8080/", true, true],
    ["https://shop.example./", false, false],
    ["https://log_in.shop.example/", false, true],
    ["https://myshop.example/", true, false],
    ["http://[::1]/", false, false],
    ["about:blank", false, false],
    ["not an address", false, false]
  ])("says of %s whether its site can be one, %s, and whether it is, %s, by its host as it is written", (url, canHold, matches) => {
    expect([TrackingSites.canHold(url), TrackingSites.matches(url, ["shop.example"])]).toEqual([canHold, matches]);
  });
});
