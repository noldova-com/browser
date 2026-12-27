/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BookmarkListing, BookmarkTree, SiteIcon } from "@noldova/browser.protocol";
import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";

type Row = Record<string, unknown>;

// The pages the person keeps, in their folders. An address stands once. A change that can't be made, such as one of a bookmark that another
// window removed, changes nothing and says so.
export class BookmarkStore {
  public static readonly migration: Migration = { id: Resources.bookmarksMigrationId, statements: Resources.bookmarksTables };
  public static readonly favoritesMigration: Migration = { id: Resources.favoritesMigrationId, statements: Resources.favoritesTables };

  private readonly database: IModuleDatabase;

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  public read(): BookmarkTree {
    return new BookmarkTree(this.database.readAll(Resources.readBookmarksStatement).map(t => BookmarkStore.bookmarkOf(t)));
  }

  // The icons take only the room the bookmarks leave in one answer.
  public readListing(): BookmarkListing {
    const { bookmarks }: BookmarkTree = this.read();
    const { length }: string = JSON.stringify(new BookmarkListing(bookmarks, []).toJson());
    return new BookmarkListing(bookmarks, this.readIcons(Resources.maximumBookmarkListingLength - length));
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

  // The address is null for a folder, which can't be a favorite. In another folder than its own it comes last. What is the same as in the
  // bookmark the window knew was left alone, and keeps what another window gave it meanwhile. When it isn't told, every value counts.
  public edit(id: number, name: string, address: string | null, folder: number | null, isFavorite: boolean, known: Bookmark | null): boolean {
    const typed: URL | null = Object.isNull(address) ? null : BookmarkStore.urlOf(address);
    return this.database.transaction(() => {
      const tree: BookmarkTree = this.read();
      const bookmark: Bookmark | null = tree.find(id);
      if (Object.isNull(bookmark) || bookmark.isFolder !== Object.isNull(address) || Object.isNull(typed) !== Object.isNull(address) || (isFavorite && bookmark.isFolder))
        return false;
      const wanted: Bookmark = new Bookmark(id, folder, Visit.titleOf(name), typed?.href ?? null, isFavorite);
      const edited: Bookmark = Object.isNull(known) ? wanted : BookmarkStore.merge(bookmark, known, wanted);
      if (!Object.isNull(edited.url) && (tree.findPage(edited.url) ?? bookmark).id !== id)
        return false;
      if (edited.folder !== bookmark.folder) {
        if (!tree.canHold(edited.folder, bookmark, bookmark.isFolder))
          return false;
        this.place(tree, bookmark, edited.folder, tree.childrenOf(edited.folder).length);
      }
      this.database.run(Resources.editBookmarkStatement, edited.name, edited.url, Object.isNull(edited.url) ? null : new URL(edited.url).host, Number(edited.isFavorite), id);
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
      this.place(tree, bookmark, folder, place);
      return true;
    });
  }

  // A folder goes with all that lies in it, but only when that is what the person saw there.
  public remove(id: number, inside: readonly number[]): boolean {
    return this.database.transaction(() => {
      const tree: BookmarkTree = this.read();
      const bookmark: Bookmark | null = tree.find(id);
      if (Object.isNull(bookmark) || !tree.holdsOnly(bookmark, inside))
        return false;
      for (const { id: removed } of tree.branchOf(bookmark))
        this.database.run(Resources.removeBookmarkStatement, removed);
      this.database.run(Resources.removeUnusedBookmarkIconsStatement);
      return true;
    });
  }

  // Returns whether a page of the site is kept and the site had another icon.
  public writeIcon(host: string, image: string): boolean {
    return Number(this.database.run(Resources.writeBookmarkIconStatement, host, image).changes) > 0;
  }

  // The icons of the pages' sites, as many as fit in the room, in characters. The other pages show without one.
  private readIcons(room: number): readonly SiteIcon[] {
    let left: number = Math.min(room, Resources.maximumBookmarkIconsLength);
    return this.database.readAll(Resources.readBookmarkIconsStatement).map(t => new SiteIcon(String(t[Resources.hostColumn]), String(t[Resources.imageColumn])))
      .filter(t => (left -= t.image.length) >= 0);
  }

  private place(tree: BookmarkTree, bookmark: Bookmark, folder: number | null, place: number): void {
    const others: readonly Bookmark[] = tree.childrenOf(folder).filter(t => t.id !== bookmark.id);
    for (const [position, child] of others.toSpliced(place, 0, bookmark).entries())
      this.database.run(Resources.placeBookmarkStatement, folder, position, child.id);
  }

  private add(folder: number | null, name: string, url: URL | null): Bookmark {
    const title: string = Visit.titleOf(name);
    const { lastInsertRowid } = this.database.run(Resources.addBookmarkStatement, folder, folder, title, url?.href ?? null, url?.host ?? null);
    return new Bookmark(Number(lastInsertRowid), folder, title, url?.href ?? null, false);
  }

  // A stored name can end in the space it was cut at, so both names are compared as they would be stored now.
  private static merge(kept: Bookmark, known: Bookmark, wanted: Bookmark): Bookmark {
    return new Bookmark(kept.id,
      wanted.folder === known.folder ? kept.folder : wanted.folder,
      wanted.name === Visit.titleOf(known.name) ? kept.name : wanted.name,
      wanted.url === known.url ? kept.url : wanted.url,
      wanted.isFavorite === known.isFavorite ? kept.isFavorite : wanted.isFavorite);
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
    return new Bookmark(Number(row[Resources.idColumn]), Object.isNull(folder) ? null : Number(folder), String(row[Resources.nameColumn]), Object.isNull(url) ? null : String(url),
      row[Resources.favoriteColumn] === 1);
  }
}
