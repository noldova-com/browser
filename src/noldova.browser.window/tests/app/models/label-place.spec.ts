/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { LabelPlace } from "../../../src/app/models/label-place.ts";

describe("LabelPlace", () => {
  // A label 200 pixels wide over a page of 800 by 600, whose corner reaches 22 + 24 + 6 pixels up at a 16-pixel rem with the 16 around the mouse.
  function find(x: number, y: number, width: number = 200, page: number = 800): readonly [boolean, number | null] {
    const place: LabelPlace = LabelPlace.find({ x, y }, width, page, 600, 16);
    return [place.isAtEnd, place.limit];
  }

  it("stands in the left corner while the mouse is above it or its place isn't known", () => {
    const unknown: LabelPlace = LabelPlace.find(null, 200, 800, 600, 16);

    expect([find(10, 553), [unknown.isAtEnd, unknown.limit]]).toEqual([[false, null], [false, null]]);
  });

  it("stands in the right corner once the mouse comes near the left one, and back once it is past the label", () => {
    expect([find(10, 554), find(221, 599), find(222, 599), find(790, 599)]).toEqual([[true, 758], [true, 547], [false, null], [false, null]]);
  });

  it("stands on the side with more space, no wider than that, when it fits beside the mouse on neither", () => {
    expect([find(100, 590, 280, 300), find(200, 590, 280, 300), find(150, 590, 280, 300)]).toEqual([[true, 168], [false, 178], [false, 128]]);
  });

  it("takes no width where the page has none", () => {
    expect(find(5, 590, 100, 10)).toEqual([false, 0]);
  });

  it.each([12, 16, 24])("never lies under the mouse wherever it is, at a rem of %i pixels", rem => {
    const covered: string[] = [];
    for (const page of [120, 300, 800])
      for (const width of [60, 200, 780])
        for (let x: number = 0; x <= page; x += 7)
          for (let y: number = 500; y <= 600; y += 5) {
            const place: LabelPlace = LabelPlace.find({ x, y }, width, page, 600, rem);
            const shown: number = Math.min(width, page - 1.375 * rem, place.limit ?? Infinity);
            const left: number = place.isAtEnd ? page - rem - shown : 0.375 * rem;
            if (shown > 0 && x >= left && x <= left + shown && y >= 600 - 1.875 * rem && y <= 600 - 0.375 * rem)
              covered.push(`${page} ${width} ${x} ${y}`);
          }

    expect(covered).toEqual([]);
  });
});
