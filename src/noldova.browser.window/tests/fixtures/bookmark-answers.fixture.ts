/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BookmarkEditRequest, BookmarkFolderRequest, BookmarkListing, BookmarkMoveRequest, BookmarkPageRequest, BookmarkRequest, BookmarkTree, BrowserMethods, type SiteIcon } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";

import { MissingPartError } from "./missing-part.error.ts";
import type { WindowContext } from "./window-context.fixture.ts";

// Answers a window's requests about bookmarks as the runtime part does, from the ones it holds.
export class BookmarkAnswers {
  public readonly context: WindowContext;
  public bookmarks: readonly Bookmark[];
  public icons: readonly SiteIcon[] = [];
  // Whether changes are refused, as when the bookmark is gone or there is no room.
  public isRefusing: boolean = false;
  public failure: Error | null = null;

  public constructor(context: WindowContext, bookmarks: readonly Bookmark[] = []) {
    this.context = context;
    this.bookmarks = bookmarks;
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (!BookmarkAnswers.methods.includes(method))
        return declared(method, parameters);
      return Object.isNull(this.failure) ? Promise.resolve(this.answer(method, parameters)) : Promise.reject(this.failure);
    };
  }

  private static get methods(): readonly string[] {
    return [BrowserMethods.readBookmarks, BrowserMethods.addBookmark, BrowserMethods.addBookmarkFolder, BrowserMethods.editBookmark, BrowserMethods.moveBookmark, BrowserMethods.removeBookmark];
  }

  // The names in each folder, as they stand under each other.
  public get names(): readonly string[] {
    const tree: BookmarkTree = new BookmarkTree(this.bookmarks);
    return tree.childrenOf(null).flatMap(t => tree.branchOf(t)).map(t => [...tree.pathOf(t.folder) ?? [], t].map(u => u.name).join("/"));
  }

  public changes(): readonly JsonValue[] {
    return this.context.requests.filter(t => BookmarkAnswers.methods.includes(t.method) && t.method !== BrowserMethods.readBookmarks).map(t => t.parameters);
  }

  private answer(method: string, parameters: JsonValue): JsonValue {
    if (method === BrowserMethods.readBookmarks)
      return new BookmarkListing(this.bookmarks, this.icons).toJson();
    const isAdding: boolean = method === BrowserMethods.addBookmark || method === BrowserMethods.addBookmarkFolder;
    if (this.isRefusing)
      return isAdding ? null : false;
    if (isAdding)
      return this.add(method === BrowserMethods.addBookmark ? BookmarkAnswers.pageOf(BookmarkPageRequest.fromJson(parameters)) : BookmarkAnswers.folderOf(BookmarkFolderRequest.fromJson(parameters)));
    if (method === BrowserMethods.editBookmark)
      this.edit(BookmarkEditRequest.fromJson(parameters));
    else if (method === BrowserMethods.moveBookmark)
      this.move(BookmarkMoveRequest.fromJson(parameters));
    else
      return this.remove(BookmarkRequest.fromJson(parameters));
    return true;
  }

  private static pageOf({ name, url }: BookmarkPageRequest): Bookmark {
    return new Bookmark(100, null, name, url, false);
  }

  private static folderOf({ folder, name }: BookmarkFolderRequest): Bookmark {
    return new Bookmark(100, folder, name, null, false);
  }

  private add(bookmark: Bookmark): JsonValue {
    this.bookmarks = [...this.bookmarks, bookmark];
    return bookmark.toJson();
  }

  // What the person left alone keeps the value it has by now, so the window always tells how it knew the bookmark.
  private edit({ id, name, url, folder: wanted, isFavorite, known }: BookmarkEditRequest): void {
    if (Object.isNull(known))
      throw new MissingPartError("known bookmark");
    const kept: Bookmark = new BookmarkTree(this.bookmarks).find(id) ?? known;
    const folder: number | null = wanted === known.folder ? kept.folder : wanted;
    const edited: Bookmark = new Bookmark(id, folder, name === known.name ? kept.name : name, url === known.url ? kept.url : url, isFavorite === known.isFavorite ? kept.isFavorite : isFavorite);
    const isStaying: boolean = this.bookmarks.some(t => t.id === id && t.folder === folder);
    this.bookmarks = isStaying ? this.bookmarks.map(t => t.id === id ? edited : t) : [...this.bookmarks.filter(t => t.id !== id), edited];
  }

  private move({ id, folder, place }: BookmarkMoveRequest): void {
    const others: readonly Bookmark[] = this.bookmarks.filter(t => t.id !== id);
    const moved: readonly Bookmark[] = this.bookmarks.filter(t => t.id === id).map(t => new Bookmark(id, folder, t.name, t.url, t.isFavorite));
    this.bookmarks = [...others.filter(t => t.folder !== folder), ...others.filter(t => t.folder === folder).toSpliced(place, 0, ...moved)];
  }

  private remove({ id, inside }: BookmarkRequest): boolean {
    const tree: BookmarkTree = new BookmarkTree(this.bookmarks);
    const bookmark: Bookmark | null = tree.find(id);
    if (Object.isNull(bookmark) || !tree.holdsOnly(bookmark, inside))
      return false;
    const gone: readonly Bookmark[] = tree.branchOf(bookmark);
    this.bookmarks = this.bookmarks.filter(t => !gone.includes(t));
    return true;
  }
}
