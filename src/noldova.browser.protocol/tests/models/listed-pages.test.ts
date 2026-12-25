/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { ListedPages } from "../../src/models/listed-pages.ts";

const HELD: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const OPENED: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

describe("ListedPages", () => {
  it("reads its wire form and writes the same, with the held tabs apart from the pages opened from them and those that ask again", () => {
    const listed: ListedPages = new ListedPages([HELD], [OPENED], [HELD, OPENED]);

    expect(ListedPages.fromJson(listed.toJson())).toEqual(listed);
    expect(new ListedPages([], [], []).toJson()).toEqual({ held: [], opened: [], asking: [] });
  });

  it("refuses a wrong item at its path, a missing field and an unknown one", () => {
    expect(() => ListedPages.fromJson({ held: [HELD, 1], opened: [], asking: [] })).toThrow("$.held.1");
    expect(() => ListedPages.fromJson({ held: [] })).toThrow("$.opened");
    expect(() => ListedPages.fromJson({ held: [], opened: [] })).toThrow("$.asking");
    expect(() => ListedPages.fromJson({ held: [], opened: [], asking: [], shares: [] })).toThrow("$.shares");
  });
});
