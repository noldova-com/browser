/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPage, KeptTabGroup } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { KeptGroupEntry } from "../../../src/app/models/kept-group-entry.ts";

describe("KeptGroupEntry", () => {
  it("has the group's name, color, number of tabs and pages in their order, with their own icons or their sites'", () => {
    const pages: readonly ClosedPage[] = [new ClosedPage("b", "https://b.example/", "Beans", null), new ClosedPage("a", "https://a.example/", "Apples", "data:image/png;base64,YQ==")];
    const entry: KeptGroupEntry = new KeptGroupEntry(new KeptTabGroup("1", "Garden", "Green", pages, 5), new Map<string, string>([["b.example", "data:image/png;base64,Yg=="]]));

    expect([entry.id, entry.name, entry.color, entry.count, entry.keptAt, entry.pages.map(t => [t.key, t.name, t.image])])
      .toEqual(["1", "Garden", "light-dark(#1B7A4B, #3FB97A)", 2, 5, [["b", "Beans", "data:image/png;base64,Yg=="], ["a", "Apples", "data:image/png;base64,YQ=="]]]);
  });

  it("says Unnamed group without a name, and is grey with a color it doesn't know", () => {
    const entry: KeptGroupEntry = new KeptGroupEntry(new KeptTabGroup("1", "", "Beige", [], 5), new Map<string, string>());

    expect([entry.name, entry.color]).toEqual(["Unnamed group", "light-dark(#727272, #9D9D9D)"]);
  });
});
