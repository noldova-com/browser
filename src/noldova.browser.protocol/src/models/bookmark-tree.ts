/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";
import type { Bookmark } from "./bookmark.ts";

// The bookmarks as they lie in their folders, each folder's in their order.
export class BookmarkTree {
  private readonly byId: ReadonlyMap<number, Bookmark>;
  private readonly byUrl: ReadonlyMap<string | null, Bookmark>;
  private readonly children: Map<number | null, Bookmark[]> = new Map<number | null, Bookmark[]>();

  public readonly bookmarks: readonly Bookmark[];

  public constructor(bookmarks: readonly Bookmark[]) {
    this.bookmarks = bookmarks;
    this.byId = new Map<number, Bookmark>(bookmarks.map(t => [t.id, t]));
    this.byUrl = new Map<string | null, Bookmark>(bookmarks.filter(t => !t.isFolder).map(t => [t.url, t]));
    for (const bookmark of bookmarks) {
      const siblings: Bookmark[] = this.children.get(bookmark.folder) ?? [];
      siblings.push(bookmark);
      this.children.set(bookmark.folder, siblings);
    }
  }

  public get isFull(): boolean {
    return this.bookmarks.length >= Resources.maximumBookmarks;
  }

  public find(id: number): Bookmark | null {
    return this.byId.get(id) ?? null;
  }

  public findPage(url: string): Bookmark | null {
    return this.byUrl.get(url) ?? null;
  }

  public childrenOf(folder: number | null): readonly Bookmark[] {
    return this.children.get(folder) ?? [];
  }

  // The bookmark itself and all that lies in it.
  public branchOf(bookmark: Bookmark): readonly Bookmark[] {
    return [bookmark, ...bookmark.isFolder ? this.childrenOf(bookmark.id).flatMap(t => this.branchOf(t)) : []];
  }

  // Whether these and no others lie in the bookmark, in its folders too.
  public holdsOnly(bookmark: Bookmark, inside: readonly number[]): boolean {
    const named: ReadonlySet<number> = new Set<number>(inside);
    const [, ...held]: readonly Bookmark[] = this.branchOf(bookmark);
    return held.length === named.size && held.every(t => named.has(t.id));
  }

  // The folder and those it lies in, the outermost first; null when it isn't a folder that is there.
  public pathOf(folder: number | null): readonly Bookmark[] | null {
    const path: Bookmark[] = [];
    for (let id: number | null = folder; !Object.isNull(id);) {
      const found: Bookmark | null = this.find(id);
      if (Object.isNull(found) || !found.isFolder)
        return null;
      path.unshift(found);
      id = found.folder;
    }
    return path;
  }

  // Whether the bookmark, or a new one for null, can lie in the folder: the folder is there, isn't in the bookmark itself, and no folder gets too deep.
  public canHold(folder: number | null, bookmark: Bookmark | null, isFolder: boolean): boolean {
    const path: readonly Bookmark[] | null = this.pathOf(folder);
    if (Object.isNull(path) || path.some(t => t.id === bookmark?.id))
      return false;
    const height: number = Object.isNull(bookmark) ? Number(isFolder) : this.heightOf(bookmark);
    return path.length + height <= Resources.maximumFolderDepth;
  }

  private heightOf(bookmark: Bookmark): number {
    return bookmark.isFolder ? 1 + Math.max(0, ...this.childrenOf(bookmark.id).map(t => this.heightOf(t))) : 0;
  }
}
