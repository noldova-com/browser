/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { VisitStart } from "../../src/models/visit-start.ts";

describe("VisitStart", () => {
  it("keeps what is known as the load begins", () => {
    expect(new VisitStart("https://example.com/", 2, true, false, true)).toMatchObject({ url: "https://example.com/", holdCount: 2, isRepeat: true, isByPage: false });
  });

  it("has no hold count while it is known only as asked for by a page that doesn't count", () => {
    const start: VisitStart = new VisitStart("https://example.com/", 2, false, true, false);
    const before: number | null = start.holdCount;
    start.isByPage = false;

    expect([before, start.holdCount, new VisitStart("https://example.com/", 2, false, true, true).holdCount]).toEqual([null, 2, 2]);
  });
});
