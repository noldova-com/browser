/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { Bookmark } from "../../src/models/bookmark.ts";
import { BookmarkTree } from "../../src/models/bookmark-tree.ts";

describe("BookmarkTree", () => {
  const news: Bookmark = new Bookmark(1, null, "News", null, false);
  const local: Bookmark = new Bookmark(2, 1, "Local", null, false);
  const page: Bookmark = new Bookmark(3, 2, "Page", "https://example.com/a", false);
  const other: Bookmark = new Bookmark(4, null, "Other", "https://other.example/", false);
  const tree: BookmarkTree = new BookmarkTree([news, local, page, other]);

  // Folders in each other, numbered from 1 on.
  function nest(depth: number): BookmarkTree {
    return new BookmarkTree(Array.from({ length: depth }, (_, index) => new Bookmark(index + 1, index === 0 ? null : index, "Folder", null, false)));
  }

  it("finds bookmarks by their number and their address, and lists what lies in a folder", () => {
    expect([tree.find(3), tree.find(9), tree.findPage("https://example.com/a"), tree.findPage("https://example.com/")]).toEqual([page, null, page, null]);
    expect([tree.childrenOf(null), tree.childrenOf(2), tree.childrenOf(3)]).toEqual([[news, other], [page], []]);
    expect([tree.branchOf(news), tree.branchOf(other)]).toEqual([[news, local, page], [other]]);
  });

  it("tells whether exactly the named ones lie in a bookmark, in any order", () => {
    expect([[3, 2], [2], [2, 3, 4], [2, 4], []].map(t => tree.holdsOnly(news, t))).toEqual([true, false, false, false, false]);
    expect([tree.holdsOnly(page, []), tree.holdsOnly(page, [2])]).toEqual([true, false]);
  });

  it("lists the folders one lies in, the outermost first, and none for a page or one that isn't there", () => {
    expect([tree.pathOf(null), tree.pathOf(2), tree.pathOf(3), tree.pathOf(9)]).toEqual([[], [news, local], null, null]);
  });

  it("puts nothing into itself or into a folder that isn't there", () => {
    expect([tree.canHold(2, news, true), tree.canHold(1, news, true), tree.canHold(9, null, false), tree.canHold(1, other, false), tree.canHold(null, local, true)]).toEqual([false, false, false, true, true]);
  });

  it("holds folders 8 deep, and pages in the deepest", () => {
    expect([nest(7).canHold(7, null, true), nest(8).canHold(8, null, true), nest(8).canHold(8, null, false)]).toEqual([true, false, true]);
    expect(new BookmarkTree([...nest(7).bookmarks, new Bookmark(20, null, "Outer", null, false), new Bookmark(21, 20, "Inner", null, false)]).canHold(7, new Bookmark(20, null, "Outer", null, false), true)).toBe(false);
  });

  it("is full with 5,000 bookmarks", () => {
    expect([4_999, 5_000].map(t => new BookmarkTree(Array.from({ length: t }, (_, index) => new Bookmark(index, null, "", null, false))).isFull)).toEqual([false, true]);
  });
});
