/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { CompiledFilters } from "../../src/models/compiled-filters.ts";
import { FilterNames } from "../../src/models/filter-names.ts";

describe("CompiledFilters", () => {
  it.each([
    ["names outside ASCII", new FilterNames(["werbung-\u00fc", "\u5e7f\u544a", "\ud83d\udcb0"], ["\u0440\u0435\u043a\u043b\u0430\u043c\u0430"])],
    ["no names", new FilterNames([], [])]
  ])("reads back what it wrote, with %s", (_names, names) => {
    const read: CompiledFilters = CompiledFilters.read(new CompiledFilters(names, Uint8Array.of(1, 2, 255)).toBytes());

    expect(read).toEqual(new CompiledFilters(names, Uint8Array.of(1, 2, 255)));
  });

  it("reads bytes that start inside their buffer, and gives the engine a buffer of its own", () => {
    const names: FilterNames = new FilterNames(["ad"], ["\u00fc"]);
    const bytes: Uint8Array = new CompiledFilters(names, Uint8Array.of(7, 8)).toBytes();
    const larger: Uint8Array = new Uint8Array(bytes.length + 6).fill(9);
    larger.set(bytes, 3);

    const read: CompiledFilters = CompiledFilters.read(larger.subarray(3, 3 + bytes.length));

    expect([read.names, [...read.engine], read.engine.byteOffset, read.engine.buffer.byteLength]).toEqual([names, [7, 8], 0, 2]);
  });
});
