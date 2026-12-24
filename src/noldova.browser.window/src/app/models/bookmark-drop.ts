/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Bookmark, BookmarkTree } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";
import { DropSide } from "../enums/drop-side.ts";
import type { BookmarkRow } from "./bookmark-row.ts";

// Where a dragged bookmark would go: beside a row or into it, and the place that is among the folder's others.
export class BookmarkDrop {
  public readonly row: number;
  public readonly side: DropSide;
  public readonly folder: number | null;
  public readonly place: number;

  private constructor(row: number, side: DropSide, folder: number | null, place: number) {
    this.row = row;
    this.side = side;
    this.folder = folder;
    this.place = place;
  }

  // The fraction is how far down the row the pointer stands, from 0 to 1. Null where the bookmark can't go.
  public static at(tree: BookmarkTree, moved: Bookmark, row: BookmarkRow, fraction: number): BookmarkDrop | null {
    if (row.bookmark.id === moved.id)
      return null;
    const side: DropSide = BookmarkDrop.sideOf(row, fraction);
    const folder: number | null = side === DropSide.Into ? row.bookmark.id : row.bookmark.folder;
    const others: readonly Bookmark[] = tree.childrenOf(folder).filter(t => t.id !== moved.id);
    const place: number = side === DropSide.Into ? others.length : others.findIndex(t => t.id === row.bookmark.id) + Number(side === DropSide.After);
    return tree.canHold(folder, moved, moved.isFolder) ? new BookmarkDrop(row.bookmark.id, side, folder, place) : null;
  }

  // Below the last row, a bookmark goes to the end of the top.
  public static atEnd(tree: BookmarkTree, moved: Bookmark, last: BookmarkRow): BookmarkDrop | null {
    const others: readonly Bookmark[] = tree.childrenOf(null).filter(t => t.id !== moved.id);
    return last.bookmark.id === moved.id || !tree.canHold(null, moved, moved.isFolder) ? null : new BookmarkDrop(last.bookmark.id, DropSide.After, null, others.length);
  }

  // An open folder's pages follow its row, so its lower edge isn't a place behind it.
  private static sideOf(row: BookmarkRow, fraction: number): DropSide {
    if (!row.bookmark.isFolder)
      return fraction < Resources.dropMiddle ? DropSide.Before : DropSide.After;
    if (fraction < Resources.dropEdge)
      return DropSide.Before;
    return row.isExpanded === true || fraction <= 1 - Resources.dropEdge ? DropSide.Into : DropSide.After;
  }
}
