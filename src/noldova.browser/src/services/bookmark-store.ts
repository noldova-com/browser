/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BookmarkTree, SiteIcon } from "@noldova/browser.protocol";
import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";

type Row = Record<string, unknown>;

// The pages the person keeps, in their folders. An address stands once. A change that can't be made, such as one of a bookmark that another
// window removed, changes nothing and says so.
export class BookmarkStore {
  public static readonly migration: Migration = { id: Resources.bookmarksMigrationId, statements: Resources.bookmarksTables };

  private readonly database: IModuleDatabase;

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  public read(): BookmarkTree {
    return new BookmarkTree(this.database.readAll(Resources.readBookmarksStatement).map(t => BookmarkStore.bookmarkOf(t)));
  }

  // The one that is there already stays as it is. Null when there is no room, or the address isn't one of the web.
  public addPage(address: string, name: string, image: string | null): Bookmark | null {
    const url: URL | null = BookmarkStore.urlOf(address);
    if (Object.isNull(url))
      return null;
    return this.database.transaction(() => {
      const tree: BookmarkTree = this.read();
      const bookmark: Bookmark | null = tree.findPage(url.href) ?? (tree.isFull ? null : this.add(null, name, url));
      if (!Object.isNull(image))
        this.writeIcon(url.host, image);
      return bookmark;
    });
  }

  // Null when there is no room, the folder is gone, or the new one would lie too deep.
  public addFolder(folder: number | null, name: string): Bookmark | null {
    return this.database.transaction(() => {
      const tree: BookmarkTree = this.read();
      return tree.isFull || !tree.canHold(folder, null, true) ? null : this.add(folder, name, null);
    });
  }

  // The address is null for a folder.
  public edit(id: number, name: string, address: string | null): boolean {
    const url: URL | null = Object.isNull(address) ? null : BookmarkStore.urlOf(address);
    return this.database.transaction(() => {
      const tree: BookmarkTree = this.read();
      const bookmark: Bookmark | null = tree.find(id);
      if (Object.isNull(bookmark) || bookmark.isFolder !== Object.isNull(address) || Object.isNull(url) !== Object.isNull(address))
        return false;
      if (!Object.isNull(url) && (tree.findPage(url.href) ?? bookmark).id !== id)
        return false;
      this.database.run(Resources.editBookmarkStatement, Visit.titleOf(name), url?.href ?? null, url?.host ?? null, id);
      this.database.run(Resources.removeUnusedBookmarkIconsStatement);
      return true;
    });
  }

  // The place counts the folder's others, so 0 is the first, and one past the last is the end.
  public move(id: number, folder: number | null, place: number): boolean {
    return this.database.transaction(() => {
      const tree: BookmarkTree = this.read();
      const bookmark: Bookmark | null = tree.find(id);
      if (Object.isNull(bookmark) || !tree.canHold(folder, bookmark, bookmark.isFolder))
        return false;
      const children: readonly Bookmark[] = tree.childrenOf(folder).filter(t => t.id !== id);
      for (const [position, child] of children.toSpliced(place, 0, bookmark).entries())
        this.database.run(Resources.placeBookmarkStatement, folder, position, child.id);
      return true;
    });
  }

  // A folder goes with all that lies in it.
  public remove(id: number): boolean {
    return this.database.transaction(() => {
      const tree: BookmarkTree = this.read();
      const bookmark: Bookmark | null = tree.find(id);
      if (Object.isNull(bookmark))
        return false;
      for (const { id: removed } of tree.branchOf(bookmark))
        this.database.run(Resources.removeBookmarkStatement, removed);
      this.database.run(Resources.removeUnusedBookmarkIconsStatement);
      return true;
    });
  }

  // The icons of the pages' sites, as many as one answer holds. The other pages show without one.
  public readIcons(): readonly SiteIcon[] {
    let left: number = Resources.maximumBookmarkIconsLength;
    return this.database.readAll(Resources.readBookmarkIconsStatement).map(t => new SiteIcon(String(t[Resources.hostColumn]), String(t[Resources.imageColumn])))
      .filter(t => (left -= t.image.length) >= 0);
  }

  // Returns whether a page of the site is kept and the site had another icon.
  public writeIcon(host: string, image: string): boolean {
    return Number(this.database.run(Resources.writeBookmarkIconStatement, host, image).changes) > 0;
  }

  private add(folder: number | null, name: string, url: URL | null): Bookmark {
    const title: string = Visit.titleOf(name);
    const { lastInsertRowid } = this.database.run(Resources.addBookmarkStatement, folder, folder, title, url?.href ?? null, url?.host ?? null);
    return new Bookmark(Number(lastInsertRowid), folder, title, url?.href ?? null);
  }

  // The person keeps the page as they see it, the part after `#` too, but never a user name or a password.
  private static urlOf(address: string): URL | null {
    const url: URL | null = URL.parse(address);
    if (Object.isNull(url) || !Resources.webProtocols.includes(url.protocol))
      return null;
    url.username = "";
    url.password = "";
    return url.href.length > Resources.maximumVisitUrlLength ? null : url;
  }

  private static bookmarkOf(row: Row): Bookmark {
    const { [Resources.folderColumn]: folder, [Resources.urlColumn]: url } = row;
    return new Bookmark(Number(row[Resources.idColumn]), Object.isNull(folder) ? null : Number(folder), String(row[Resources.nameColumn]), Object.isNull(url) ? null : String(url));
  }
}
