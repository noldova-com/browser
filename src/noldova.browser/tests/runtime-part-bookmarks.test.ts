/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, BookmarkListing, BrowserEvents, BrowserMethods, SiteIcon } from "@noldova/browser.protocol";
import { ShellClients } from "@noldova/desktop.protocol";
import { type IMethodHandler, RequestContext } from "@noldova/desktop.runtime";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { WindowRequestUnreadException } from "../src/exceptions/window-request-unread.exception.ts";
import { RuntimePart } from "../src/runtime-part.ts";
import type { JsonValue } from "../src/types/json-value.ts";
import { BrowserContext } from "./fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "./fixtures/missing-part.error.ts";
import { ScriptedViews } from "./fixtures/scripted-views.fixture.ts";

const KEPT: string = "0f8fad5b-d9cb-469f-a165-70867728950e";
const LATER: string = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
const NEW: string = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const CHAT: string = "9b2d6f70-1c34-4c1f-8a77-2f1f0c6f5b11";
const ICON: string = "data:image/png;base64,iVBORw0KGgo=";

describe("RuntimePart's bookmarks", () => {
  let surface: ScriptedViews;
  let context: BrowserContext;
  let part: RuntimePart;

  beforeEach(() => {
    surface = new ScriptedViews([]);
    surface.acknowledge(...ScriptedViews.emptyReplies);
    surface.serveWorlds();
    surface.answer("Page.getFrameTree", { frameTree: { frame: { id: "main", loaderId: "L1", url: "about:blank", securityOrigin: "null" } } });
    context = new BrowserContext(surface);
    part = new RuntimePart();
  });

  afterEach(() => part.deactivateAsync());

  function requestAsync(method: string, payload: JsonValue, client: string = ShellClients.mainProcess): Promise<JsonValue> {
    const handler: IMethodHandler | undefined = context.methods.get(method);
    if (Object.isUndefined(handler))
      throw new MissingPartError(`method ${method} the part registered`);
    return handler.handleAsync(new RequestContext(client, payload, new AbortController().signal, 1, 1));
  }

  async function listAsync(): Promise<BookmarkListing> {
    return BookmarkListing.fromJson(await requestAsync(BrowserMethods.readBookmarks, null));
  }

  async function openAsync(viewId: string, instance: string, profileKey: string): Promise<void> {
    surface.instances.set(viewId, instance);
    const given: Promise<unknown> = surface.allowedAsync(viewId);
    surface.open(viewId, profileKey);
    await given;
  }

  it("adds, edits, moves and removes bookmarks, and tells every window of each change without an address", async () => {
    await part.activateAsync(context);
    const page: Bookmark = Bookmark.fromJson(await requestAsync(BrowserMethods.addBookmark, { url: "https://example.com/a", name: "Garden", image: ICON }));
    const folder: Bookmark = Bookmark.fromJson(await requestAsync(BrowserMethods.addBookmarkFolder, { folder: null, name: "News" }));
    const changes: readonly JsonValue[] = [
      await requestAsync(BrowserMethods.editBookmark, { id: page.id, name: "Beds", url: "https://example.com/b", folder: null, isFavorite: false, known: page.toJson() }),
      await requestAsync(BrowserMethods.moveBookmark, { id: page.id, folder: folder.id, place: 0 })
    ];
    const listed: BookmarkListing = await listAsync();
    const removed: JsonValue = await requestAsync(BrowserMethods.removeBookmark, { id: folder.id, inside: [page.id] });

    const moved: Bookmark = new Bookmark(page.id, folder.id, "Beds", "https://example.com/b", false);
    expect([changes, removed]).toEqual([[true, true], true]);
    expect([...listed.bookmarks].sort((a, b) => a.id - b.id)).toEqual([moved, folder]);
    expect(listed.icons).toEqual([new SiteIcon("example.com", ICON)]);
    expect(await listAsync()).toEqual(new BookmarkListing([], []));
    expect(context.events.get(BrowserEvents.bookmarksChanged)).toEqual([null, null, null, null, null]);
  });

  it("says what it couldn't change, and tells no window", async () => {
    await part.activateAsync(context);

    expect([
      await requestAsync(BrowserMethods.addBookmark, { url: "about:blank", name: "a", image: null }),
      await requestAsync(BrowserMethods.addBookmarkFolder, { folder: 9, name: "a" }),
      await requestAsync(BrowserMethods.editBookmark, { id: 9, name: "a", url: null, folder: null, isFavorite: false, known: new Bookmark(9, null, "b", null, false).toJson() }),
      await requestAsync(BrowserMethods.moveBookmark, { id: 9, folder: null, place: 0 }),
      await requestAsync(BrowserMethods.removeBookmark, { id: 9, inside: [] })
    ]).toEqual([null, null, false, false, false]);
    expect(context.events.get(BrowserEvents.bookmarksChanged)).toEqual([]);
  });

  it("takes the icon a kept page's site shows later, in any tab, and tells the windows once", async () => {
    await part.activateAsync(context);
    await requestAsync(BrowserMethods.addBookmark, { url: "https://example.com/a", name: "a", image: null });
    for (const url of ["https://example.com/other", "https://example.com/other", "https://none.example/"])
      await requestAsync(BrowserMethods.rememberPage, { instance: KEPT, profileKey: "workspace-1", url, image: ICON });

    expect((await listAsync()).icons).toEqual([new SiteIcon("example.com", ICON)]);
    expect(context.events.get(BrowserEvents.bookmarksChanged)).toEqual([null, null]);
  });

  it("answers only the app's windows, and refuses requests it can't read", async () => {
    await part.activateAsync(context);
    for (const [method, payload] of [
      [BrowserMethods.readBookmarks, null], [BrowserMethods.addBookmark, { url: "https://example.com/", name: "a", image: null }],
      [BrowserMethods.addBookmarkFolder, { folder: null, name: "a" }], [BrowserMethods.editBookmark, { id: 1, name: "a", url: null, folder: null, isFavorite: false, known: new Bookmark(1, null, "b", null, false).toJson() }], [BrowserMethods.moveBookmark, { id: 1, folder: null, place: 0 }],
      [BrowserMethods.removeBookmark, { id: 1, inside: [] }]
    ] as const) {
      await expect(requestAsync(method, payload, "command-line"), method).rejects.toThrow("Only the app's main process");
      if (!Object.isNull(payload))
        await expect(requestAsync(method, { other: 1 }), method).rejects.toThrow(WindowRequestUnreadException);
    }
    expect((await listAsync()).bookmarks).toEqual([]);
  });

  it("asks for a daily backup of its database", async () => {
    await part.activateAsync(context);

    expect([context.dailyBackup.callsOf("turn"), part.settlesRestore, context.database.callsOf("settleRestored")]).toEqual([[[true]], true, []]);
  });

  it("counts every tab of the person's as one an agent acted in after a restore, but for those opened since, until the person goes on there", async () => {
    context.database.answer("restoredFrom", new Date());
    context.database.answer("settleRestored", () => undefined);
    context.database.run("INSERT INTO pages (instance, profile_key, url) VALUES (?, 'links', 'https://example.com/'), (?, 'workspace-1', 'https://example.com/')", KEPT, CHAT);
    await part.activateAsync(context);
    await openAsync("view-1", KEPT, "links");
    await openAsync("view-2", LATER, "links");
    await openAsync("view-3", CHAT, "workspace-1");
    await openAsync("view-4", NEW, "links");
    const atFirst: readonly string[] = [...surface.publicViews];
    await requestAsync(BrowserMethods.readyPage, { instance: NEW });
    await requestAsync(BrowserMethods.readyPage, { instance: KEPT });
    const given: Promise<unknown> = surface.allowedAsync("view-2");
    await requestAsync(BrowserMethods.holdPages, { instances: [KEPT, LATER, CHAT, NEW] });
    await given;
    const reported: readonly string[] = [...surface.publicViews];
    const listed: JsonValue = await requestAsync(BrowserMethods.readListedPages, null);
    const marked: readonly unknown[] = context.database.readAll("SELECT instance FROM held_pages ORDER BY rowid").map(t => t["instance"]);
    await requestAsync(BrowserMethods.resumePage, { instance: LATER });
    await requestAsync(BrowserMethods.resumePage, { instance: KEPT });
    await requestAsync(BrowserMethods.holdPages, { instances: [KEPT, LATER, CHAT, NEW] });

    expect([atFirst, reported, marked, context.database.callsOf("settleRestored")]).toEqual([[], ["view-4"], [KEPT, LATER], [[]]]);
    expect(listed).toMatchObject({ held: [KEPT, LATER], opened: [], asking: [KEPT, CHAT, LATER, NEW] });
    expect([...surface.publicViews].sort()).toEqual(["view-1", "view-2", "view-4"]);
  });

  it("settles a restore only once a window named its tabs, so a start before that marks them again", async () => {
    context.database.answer("restoredFrom", new Date());
    context.database.answer("settleRestored", () => {
      throw new Error("disk full");
    });
    context.database.run("INSERT INTO pages (instance, profile_key, url) VALUES (?, 'links', 'https://example.com/')", KEPT);
    const settled: number[] = [];
    await part.activateAsync(context);
    settled.push(context.database.callsOf("settleRestored").length);
    await requestAsync(BrowserMethods.holdPages, { instances: [] });
    settled.push(context.database.callsOf("settleRestored").length);
    await expect(requestAsync(BrowserMethods.holdPages, { instances: [LATER] })).rejects.toThrow();
    context.database.answer("settleRestored", () => undefined);
    for (const instances of [[LATER], [LATER, NEW]])
      await requestAsync(BrowserMethods.holdPages, { instances });
    settled.push(context.database.callsOf("settleRestored").length);

    expect(settled).toEqual([0, 0, 2]);
    expect(context.database.readAll("SELECT instance FROM held_pages ORDER BY rowid").map(t => t["instance"])).toEqual([KEPT, LATER, NEW]);
  });
});
