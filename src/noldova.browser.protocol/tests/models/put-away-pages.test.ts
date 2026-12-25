/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { describe, expect, it } from "vitest";

import { PutAwayPages } from "../../src/models/put-away-pages.ts";

const INSTANCE: string = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("PutAwayPages", () => {
  it("reads its wire form, empty or not, and writes the same", () => {
    const pages: readonly PutAwayPages[] = [PutAwayPages.fromJson({ instances: [], isStart: false }), PutAwayPages.fromJson({ instances: [INSTANCE], isStart: true })];

    expect(pages.map(t => [t instanceof PutAwayPages, t.instances, t.isStart, t.toJson()])).toEqual([
      [true, [], false, { instances: [], isStart: false }],
      [true, [INSTANCE], true, { instances: [INSTANCE], isStart: true }]
    ]);
  });

  it.each([
    ["$.instances", { isStart: true }],
    ["$.isStart", { instances: [] }],
    ["$.instances.0", { instances: [1], isStart: true }],
    ["$.isStart", { instances: [], isStart: "yes" }],
    ["$.other", { instances: [], isStart: true, other: 1 }]
  ])("refuses a wire form with a missing, wrong or unknown field, at %s", (path, value) => {
    expect(() => PutAwayPages.fromJson(value)).toThrow(JsonException);
    expect(() => PutAwayPages.fromJson(value)).toThrow(`${path}: `);
  });

  it("refuses a value that isn't an object, at the root", () => {
    expect(() => PutAwayPages.fromJson(null)).toThrow("$: ");
  });
});
