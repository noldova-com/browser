/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";
import { Bookmark, BookmarkEditRequest, BookmarkFolderRequest, type BookmarkListing, BookmarkMoveRequest, BookmarkPageRequest, BookmarkRequest, BookmarkTree, BrowserEvents,
  BrowserMethods } from "@noldova/browser.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { SelectOption } from "@noldova/ui.components.angular";

import { Resources } from "../../resources.ts";
import type { ISiteSource } from "../interfaces/i-site-source.ts";
import { BookmarkRow } from "../models/bookmark-row.ts";
import { SuggestedSite } from "../models/suggested-site.ts";
import { AddressLogins } from "./address-logins.ts";
import { PageAnswers } from "./page-answers.ts";

// The bookmarks as this window knows them, kept current while any window changes them. A change ends once this window has read it.
export class Bookmarks implements ISiteSource {
  private readonly context: IWindowPartContext;
  private readonly stop: () => void;
  private readonly kept: WritableSignal<BookmarkTree> = signal(new BookmarkTree([]));
  private readonly icons: WritableSignal<ReadonlyMap<string, string>> = signal(new Map<string, string>());
  private readonly read: WritableSignal<boolean> = signal(false);
  private readonly failed: WritableSignal<boolean> = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined = undefined;
  private serial: number = 0;
  // The newest read, which answers for the ones before it.
  private current: Promise<boolean> = Promise.resolve(true);

  public readonly tree: Signal<BookmarkTree> = this.kept.asReadonly();
  // The sites' icons by their hosts.
  public readonly images: Signal<ReadonlyMap<string, string>> = this.icons.asReadonly();
  public readonly isRead: Signal<boolean> = this.read.asReadonly();
  public readonly hasFailed: Signal<boolean> = this.failed.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.stop = context.onEvent(BrowserEvents.bookmarksChanged, () => this.readLater());
    void this.readAsync();
  }

  public close(): void {
    this.serial++;
    this.current = Promise.resolve(true);
    clearTimeout(this.timer);
    this.stop();
  }

  // Whether this window has the bookmarks as they stand, once no newer read is under way.
  public readAsync(): Promise<boolean> {
    clearTimeout(this.timer);
    this.current = this.readOnceAsync(++this.serial);
    return this.current;
  }

  // The bookmark of the page an address shows. None holds a user name or a password.
  public findPage(address: string): Bookmark | null {
    const url: URL | null = URL.parse(AddressLogins.without(address));
    return Object.isNull(url) ? null : this.tree().findPage(url.href);
  }

  // The folders the bookmark can lie in, or a new one for null, each after the one it lies in.
  public foldersFor(bookmark: Bookmark | null): readonly SelectOption[] {
    const tree: BookmarkTree = this.tree();
    const isFolder: boolean = bookmark?.isFolder ?? true;
    const folders: readonly Bookmark[] = tree.childrenOf(null).flatMap(t => tree.branchOf(t)).filter(t => t.isFolder && tree.canHold(t.id, bookmark, isFolder));
    return [new SelectOption(Resources.topFolder, Resources.bookmarksTitle), ...folders.map(t => new SelectOption(String(t.id), BookmarkRow.pathOf(tree, t.id)))];
  }

  public find(typed: string): readonly SuggestedSite[] {
    return this.tree().bookmarks.map(t => Object.isNull(t.url) ? null : SuggestedSite.match(typed, t.url, t.name, null, true, this.images().get(URL.parse(t.url)?.host ?? "") ?? null)).filter(t => !Object.isNull(t));
  }

  // Null when the address isn't one of the web or is too long, or there is no room.
  public async addPageAsync(url: string, name: string, image: string | null): Promise<Bookmark | null> {
    return PageAnswers.readBookmark(await this.changeAsync(BrowserMethods.addBookmark, new BookmarkPageRequest(url, name, image).toJson()));
  }

  public async addFolderAsync(folder: number | null, name: string): Promise<Bookmark | null> {
    return PageAnswers.readBookmark(await this.changeAsync(BrowserMethods.addBookmarkFolder, new BookmarkFolderRequest(folder, name).toJson()));
  }

  // The address is null for a folder. In another folder than its own it comes last. What is the same as in the known bookmark keeps what
  // another window gave it meanwhile.
  public async editAsync(known: Bookmark, name: string, url: string | null, folder: number | null, isFavorite: boolean): Promise<boolean> {
    return await this.changeAsync(BrowserMethods.editBookmark, new BookmarkEditRequest(known.id, name, url, folder, isFavorite, known).toJson()) === true;
  }

  // The place counts the folder's others; at its end by default.
  public async moveAsync(id: number, folder: number | null, place: number = this.tree().childrenOf(folder).length): Promise<boolean> {
    return await this.changeAsync(BrowserMethods.moveBookmark, new BookmarkMoveRequest(id, folder, place).toJson()) === true;
  }

  // A folder names all that lies in it as the person saw it, and stays when something else does.
  public async removeAsync(id: number, inside: readonly number[] = []): Promise<boolean> {
    return await this.changeAsync(BrowserMethods.removeBookmark, new BookmarkRequest(id, inside).toJson()) === true;
  }

  private async changeAsync(method: string, parameters: JsonObject): Promise<JsonValue> {
    const answer: JsonValue = await this.context.requestAsync(method, parameters);
    await this.readAsync();
    return answer;
  }

  private async readOnceAsync(serial: number): Promise<boolean> {
    try {
      const listing: BookmarkListing = PageAnswers.readBookmarkListing(await this.context.requestAsync(BrowserMethods.readBookmarks, null));
      if (serial !== this.serial)
        return await this.current;
      this.icons.set(new Map<string, string>(listing.icons.filter(t => Resources.pageImagePattern.test(t.image)).map(t => [t.host, t.image])));
      this.kept.set(new BookmarkTree(listing.bookmarks));
      this.failed.set(false);
      this.read.set(true);
      return true;
    }
    catch (error) {
      this.context.log(Resources.formatBookmarksNotRead(error));
      if (serial !== this.serial)
        return this.current;
      this.failed.set(true);
      return false;
    }
  }

  // The event of this window's own change comes before its answer, which reads the bookmarks at once.
  private readLater(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.readAsync(), Resources.bookmarkChangeDelayMilliseconds);
  }
}
