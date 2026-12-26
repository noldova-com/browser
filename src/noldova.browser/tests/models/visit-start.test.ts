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
    expect(new VisitStart("https://example.com/", 2, true, false, false, true)).toMatchObject({ url: "https://example.com/", holdCount: 2, isRepeat: true, isAsked: false, isByPage: false });
  });

  it("is a page's unless the person chose its address or it shows again what was there, which a page can ask for too", () => {
    const start = (isRepeat: boolean, isAsked: boolean, isChosen: boolean): boolean => new VisitStart("https://example.com/", 2, isRepeat, isAsked, isChosen, true).isByPage;

    expect([start(false, false, false), start(false, true, false), start(true, true, false)]).toEqual([true, true, true]);
    expect([start(true, false, false), start(false, false, true), start(false, true, true)]).toEqual([false, false, false]);
  });

  it("has no hold count while a page that doesn't count chose its address, as far as is known", () => {
    const start: VisitStart = new VisitStart("https://example.com/", 2, false, false, false, false);
    const before: number | null = start.holdCount;
    start.isChosen = true;

    expect([before, start.holdCount, new VisitStart("https://example.com/", 2, false, true, false, true).holdCount]).toEqual([null, 2, 2]);
  });
});
