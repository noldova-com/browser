/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BlockedPage } from "../../src/models/blocked-page.ts";

describe("BlockedPage", () => {
  it("counts each host, the most blocked first, and lists at most 50", () => {
    const page: BlockedPage = new BlockedPage("https://news.example/", null);
    for (let index: number = 0; index < 60; index++)
      page.add(`${index}.ads.example`);
    page.add("59.ads.example");

    expect([page.count, page.listHosts().length, page.listHosts().at(0)]).toEqual([61, 50, { host: "59.ads.example", count: 2 }]);
  });
});
