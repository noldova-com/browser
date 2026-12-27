/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BrowserEvents, BrowserMethods, SiteIcon } from "@noldova/browser.protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Bookmarks } from "../../../src/app/services/bookmarks.ts";
import { BookmarkAnswers } from "../../fixtures/bookmark-answers.fixture.ts";
import { WindowContext } from "../../fixtures/window-context.fixture.ts";

describe("Bookmarks", () => {
  let context: WindowContext;
  let runtime: BookmarkAnswers;
  let bookmarks: Bookmarks;

  function reads(): number {
    return context.requests.filter(t => t.method === BrowserMethods.readBookmarks).length;
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    context = new WindowContext();
    runtime = new BookmarkAnswers(context, [new Bookmark(1, null, "News", null, false), new Bookmark(2, 1, "Local", null, false), new Bookmark(3, 2, "Page", "https://example.com/a", false), new Bookmark(4, null, "", "https://other.example/", false)]);
    runtime.icons = [new SiteIcon("example.com", "data:image/png;base64,AA=="), new SiteIcon("other.example", "https://other.example/icon.png")];
    bookmarks = new Bookmarks(context);
    await vi.advanceTimersByTimeAsync(0);
  });

  afterEach(() => {
    bookmarks.close();
    vi.useRealTimers();
  });

  it("reads the bookmarks and the icons that are pictures, and finds one by its page's address without a user name and password", () => {
    expect([bookmarks.isRead(), bookmarks.hasFailed(), bookmarks.tree().bookmarks.length, [...bookmarks.images().keys()]]).toEqual([true, false, 4, ["example.com"]]);
    expect(["https://example.com/a", "https://me:secret@example.com/a", "https://example.com/b", ""].map(t => bookmarks.findPage(t)?.id ?? null)).toEqual([3, 3, null, null]);
  });

  it("reads them again once after changes in any window, and not after it closed", async () => {
    runtime.bookmarks = [];
    context.emit(BrowserEvents.bookmarksChanged, null);
    context.emit(BrowserEvents.bookmarksChanged, null);
    await vi.advanceTimersByTimeAsync(50);
    const changed: readonly number[] = [reads(), bookmarks.tree().bookmarks.length];
    context.emit(BrowserEvents.bookmarksChanged, null);
    bookmarks.close();
    await vi.advanceTimersByTimeAsync(50);

    expect([changed, reads(), context.listenersOf(BrowserEvents.bookmarksChanged)]).toEqual([[2, 0], 2, 0]);
  });

  it("asks for each change, and ends it once this window has read the bookmarks", async () => {
    const known: Bookmark = new Bookmark(3, 2, "Page", "https://example.com/a", false);
    const added: Bookmark | null = await bookmarks.addPageAsync("https://new.example/", "New", "data:image/png;base64,iVBORw0KGgo=");
    const isKept: boolean = !Object.isNull(bookmarks.findPage("https://new.example/"));
    const done: readonly boolean[] = [await bookmarks.editAsync(known, "Renamed", "https://example.com/a", 2, false), await bookmarks.moveAsync(3, null), await bookmarks.moveAsync(4, 1, 0), await bookmarks.removeAsync(2)];
    const folder: Bookmark | null = await bookmarks.addFolderAsync(1, "Added");

    expect([added?.name, isKept, done, folder?.folder, runtime.names]).toEqual(["New", true, [true, true, true, true], 1, ["News", "News/", "News/Added", "New", "Renamed"]]);
    expect(runtime.changes()).toEqual([{ url: "https://new.example/", name: "New", image: "data:image/png;base64,iVBORw0KGgo=" }, { id: 3, name: "Renamed", url: "https://example.com/a", folder: 2, isFavorite: false, known: known.toJson() }, { id: 3, folder: null, place: 3 },
      { id: 4, folder: 1, place: 0 }, { id: 2, inside: [] }, { folder: 1, name: "Added" }]);
  });

  it("says when a change couldn't be made", async () => {
    runtime.isRefusing = true;

    expect([await bookmarks.addPageAsync("https://new.example/", "New", null), await bookmarks.addFolderAsync(null, "New"), await bookmarks.editAsync(new Bookmark(3, 2, "Page", "https://example.com/a", false), "a", null, 2, false), await bookmarks.moveAsync(3, 9), await bookmarks.removeAsync(9)])
      .toEqual([null, null, false, false, false]);
  });

  it("lists the folders a bookmark can go to by their whole names, without the ones in itself", () => {
    const foldersFor = (id: number | null): readonly unknown[] => bookmarks.foldersFor(Object.isNull(id) ? null : bookmarks.tree().find(id)).map(t => [t.value, t.title]);

    expect([foldersFor(null), foldersFor(3), foldersFor(2), foldersFor(1)]).toEqual([
      [["", "Bookmarks"], ["1", "News"], ["2", "News / Local"]], [["", "Bookmarks"], ["1", "News"], ["2", "News / Local"]], [["", "Bookmarks"], ["1", "News"]], [["", "Bookmarks"]]]);
  });

  it("finds the pages that fit what the person types in the address field, and no folder", () => {
    expect([bookmarks.find("example").map(t => [t.url.href, t.title, t.instance, t.isBookmark]), bookmarks.find("News")]).toEqual([[["https://example.com/a", "Page", null, true], ["https://other.example/", "", null, true]], []]);
    expect(bookmarks.find("example").map(t => t.image)).toEqual(["example.com", "other.example"].map(t => bookmarks.images().get(t) ?? null));
  });

  it("finds no bookmark whose address can't be read", async () => {
    runtime.bookmarks = [new Bookmark(1, null, "Example", "nowhere", false), new Bookmark(2, null, "Example", "https://example.com/a", false)];
    await bookmarks.readAsync();

    expect(bookmarks.find("example").map(t => t.url.href)).toEqual(["https://example.com/a"]);
  });

  it("keeps what it has when they can't be read, and logs only the kind of failure", async () => {
    runtime.failure = new RangeError("https://secret.example/");
    const isRead: boolean = await bookmarks.readAsync();
    const failed: readonly unknown[] = [isRead, bookmarks.hasFailed(), bookmarks.tree().bookmarks.length];
    runtime.failure = null;

    expect([failed, await bookmarks.readAsync(), bookmarks.hasFailed(), context.logs]).toEqual([[false, true, 4], true, false, ["The bookmarks weren't read: RangeError."]]);
  });

  it("takes only the latest answer, no failure of an earlier one, and says of each what the latest read", async () => {
    const first: PromiseWithResolvers<never> = Promise.withResolvers<never>();
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = () => first.promise;
    const failing: Promise<boolean> = bookmarks.readAsync();
    const late: PromiseWithResolvers<Awaited<ReturnType<WindowContext["answerRequest"]>>> = Promise.withResolvers();
    context.answerRequest = () => late.promise;
    const passed: Promise<boolean> = bookmarks.readAsync();
    context.answerRequest = answer;
    await bookmarks.readAsync();
    first.reject(new Error("late"));
    late.resolve({ bookmarks: [], icons: [] });

    expect([await failing, await passed, bookmarks.hasFailed(), bookmarks.tree().bookmarks.length]).toEqual([true, true, false, 4]);
  });

  it("says of an earlier read that the latest failed", async () => {
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    const late: PromiseWithResolvers<Awaited<ReturnType<WindowContext["answerRequest"]>>> = Promise.withResolvers();
    context.answerRequest = () => late.promise;
    const earlier: Promise<boolean> = bookmarks.readAsync();
    context.answerRequest = answer;
    runtime.failure = new Error("gone");
    const latest: Promise<boolean> = bookmarks.readAsync();
    late.resolve({ bookmarks: [], icons: [] });

    expect([await earlier, await latest, bookmarks.hasFailed(), bookmarks.tree().bookmarks.length]).toEqual([false, false, true, 4]);
  });
});
