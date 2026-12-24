/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Bookmark, BookmarkTree } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";

// A row of the Bookmarks page. A page's name can be any text, so the row always names the host too.
export class BookmarkRow {
  public readonly bookmark: Bookmark;
  public readonly level: number;
  public readonly position: number;
  public readonly count: number;
  // Null for a page.
  public readonly isExpanded: boolean | null;
  public readonly image: string | null;
  // The folders it lies in, where a search shows it outside of them.
  public readonly path: string | null;
  public readonly name: string;
  public readonly host: string;

  private constructor(bookmark: Bookmark, level: number, position: number, count: number, isExpanded: boolean | null, images: ReadonlyMap<string, string>, path: string | null) {
    const url: URL | null = Object.isNull(bookmark.url) ? null : URL.parse(bookmark.url);
    this.bookmark = bookmark;
    this.level = level;
    this.position = position;
    this.count = count;
    this.isExpanded = isExpanded;
    this.host = url?.host ?? "";
    this.image = images.get(this.host) ?? null;
    this.path = path;
    this.name = String.isNullOrWhitespace(bookmark.name) && !Object.isNull(url) ? Resources.formatSite(url, "") : bookmark.name;
  }

  // The rows as they stand under each other, those of a closed folder left out.
  public static list(tree: BookmarkTree, images: ReadonlyMap<string, string>, expanded: ReadonlySet<number>, folder: number | null = null, level: number = 1): readonly BookmarkRow[] {
    const children: readonly Bookmark[] = tree.childrenOf(folder);
    return children.flatMap((t, index) => {
      const isExpanded: boolean = t.isFolder && expanded.has(t.id);
      const row: BookmarkRow = new BookmarkRow(t, level, index + 1, children.length, t.isFolder ? isExpanded : null, images, null);
      return isExpanded ? [row, ...BookmarkRow.list(tree, images, expanded, t.id, level + 1)] : [row];
    });
  }

  // The pages that hold every word in their name, their address or the names of their folders.
  public static search(tree: BookmarkTree, images: ReadonlyMap<string, string>, words: string): readonly BookmarkRow[] {
    const sought: readonly string[] = words.toLowerCase().split(Resources.whitespacePattern).filter(t => !String.isNullOrEmpty(t));
    const found: readonly Bookmark[] = tree.bookmarks.filter(t => {
      const text: string = `${t.name} ${t.url ?? ""} ${BookmarkRow.pathOf(tree, t.folder)}`.toLowerCase();
      return !t.isFolder && sought.every(u => text.includes(u));
    });
    return found.map((t, index) => new BookmarkRow(t, 1, index + 1, found.length, null, images, BookmarkRow.pathOf(tree, t.folder)));
  }

  public static pathOf(tree: BookmarkTree, folder: number | null): string {
    return (tree.pathOf(folder) ?? []).map(t => t.name).join(Resources.folderSeparator);
  }
}
