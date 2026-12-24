/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { BookmarkRow } from "../../../src/app/models/bookmark-row.ts";

describe("BookmarkRow", () => {
  const images: ReadonlyMap<string, string> = new Map<string, string>([["garden.example", "data:image/png;base64,AA=="]]);
  const tree: BookmarkTree = new BookmarkTree([
    new Bookmark(1, null, "Home", null, false), new Bookmark(2, 1, "Garden", null, false), new Bookmark(3, 2, "Roses", "https://garden.example/roses", false), new Bookmark(4, null, " ", "https://other.example/a", false), new Bookmark(5, null, "Empty", null, false)
  ]);

  it("lists the rows of open folders with their level and place, and the others closed", () => {
    const rowsOf = (...open: readonly number[]): readonly unknown[] => BookmarkRow.list(tree, images, new Set<number>(open)).map(t => [t.name, t.level, t.position, t.count, t.isExpanded]);

    expect(rowsOf()).toEqual([["Home", 1, 1, 3, false], ["other.example/a", 1, 2, 3, null], ["Empty", 1, 3, 3, false]]);
    expect(rowsOf(1, 2, 5)).toEqual([["Home", 1, 1, 3, true], ["Garden", 2, 1, 1, true], ["Roses", 3, 1, 1, null], ["other.example/a", 1, 2, 3, null], ["Empty", 1, 3, 3, true]]);
  });

  it("finds pages by every word in their name, address or folders, without the folders, and shows where they lie", () => {
    const found = (words: string): readonly unknown[] => BookmarkRow.search(tree, images, words).map(t => [t.name, t.level, t.path, t.host, t.image, t.isExpanded]);
    const roses: readonly unknown[] = ["Roses", 1, "Home / Garden", "garden.example", "data:image/png;base64,AA==", null];

    expect([found("ROSES home"), found("example"), found("roses other"), found("empty")]).toEqual([[roses], [roses, ["other.example/a", 1, "", "other.example", null, null]], [], []]);
  });

  it("shows no place for a folder that isn't there", () => {
    expect([BookmarkRow.pathOf(tree, 2), BookmarkRow.pathOf(tree, 9)]).toEqual(["Home / Garden", ""]);
  });
});
