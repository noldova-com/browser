/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BookmarkTree } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { BookmarkDrop } from "../../../src/app/models/bookmark-drop.ts";
import { BookmarkRow } from "../../../src/app/models/bookmark-row.ts";

describe("BookmarkDrop", () => {
  const folder: Bookmark = new Bookmark(1, null, "Folder", null, false);
  const inside: Bookmark = new Bookmark(2, 1, "Inside", "https://a.example/", false);
  const page: Bookmark = new Bookmark(3, null, "Page", "https://b.example/", false);
  const last: Bookmark = new Bookmark(4, null, "Last", "https://c.example/", false);
  const tree: BookmarkTree = new BookmarkTree([folder, inside, page, last]);

  function rowOf(id: number, ...open: readonly number[]): BookmarkRow {
    const [row] = BookmarkRow.list(tree, new Map<string, string>(), new Set<number>(open)).filter(t => t.bookmark.id === id);
    if (Object.isUndefined(row))
      throw new Error(`No row shows the bookmark ${id}.`);
    return row;
  }

  function placeOf(drop: BookmarkDrop | null): readonly unknown[] | null {
    return Object.isNull(drop) ? null : [drop.row, drop.side, drop.folder, drop.place];
  }

  it("goes before or after a page, by the half the pointer is in, counting only the others", () => {
    expect([0.2, 0.8].map(t => placeOf(BookmarkDrop.at(tree, last, rowOf(3), t)))).toEqual([[3, "Before", null, 1], [3, "After", null, 2]]);
    expect(placeOf(BookmarkDrop.at(tree, page, rowOf(4), 0.8))).toEqual([4, "After", null, 2]);
    expect(placeOf(BookmarkDrop.at(tree, page, rowOf(2, 1), 0.2))).toEqual([2, "Before", 1, 0]);
  });

  it("goes into a folder's end from its middle, and also from the lower edge of an open one", () => {
    expect([0.1, 0.5, 0.9].map(t => placeOf(BookmarkDrop.at(tree, page, rowOf(1), t)))).toEqual([[1, "Before", null, 0], [1, "Into", 1, 1], [1, "After", null, 1]]);
    expect(placeOf(BookmarkDrop.at(tree, page, rowOf(1, 1), 0.9))).toEqual([1, "Into", 1, 1]);
  });

  it("goes nowhere on itself or in a folder that lies in it, and to the end of the top below the last row", () => {
    expect([BookmarkDrop.at(tree, page, rowOf(3), 0.5), BookmarkDrop.at(tree, folder, rowOf(2, 1), 0.2), BookmarkDrop.atEnd(tree, last, rowOf(4))]).toEqual([null, null, null]);
    expect(placeOf(BookmarkDrop.atEnd(tree, inside, rowOf(4)))).toEqual([4, "After", null, 3]);
  });

  it("goes nowhere at the end of the top while the bookmark is gone from the tree's limits", () => {
    const deep: BookmarkTree = new BookmarkTree([...Array.from({ length: 9 }, (_, index) => new Bookmark(index + 1, index === 0 ? null : index, "Deep", null, false)), new Bookmark(20, null, "Last", "https://c.example/", false)]);
    const [moved] = deep.bookmarks;
    if (Object.isUndefined(moved))
      throw new Error("The tree is empty.");

    expect(BookmarkDrop.atEnd(deep, moved, rowOf(4))).toBeNull();
  });
});
