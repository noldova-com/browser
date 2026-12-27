/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Bookmark, type BookmarkListing, type BookmarkTree, SiteIcon } from "@noldova/browser.protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { BookmarkStore } from "../../src/services/bookmark-store.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";
import { MissingPartError } from "../fixtures/missing-part.error.ts";

const ICON: string = "data:image/png;base64,iVBORw0KGgo=";
const OTHER_ICON: string = "data:image/png;base64,iVBORw0KGgoAAAA=";

describe("BookmarkStore", () => {
  let database: SqliteModuleDatabase;
  let store: BookmarkStore;

  beforeEach(() => {
    database = new SqliteModuleDatabase([BookmarkStore.migration, BookmarkStore.favoritesMigration]);
    store = new BookmarkStore(database);
  });

  afterEach(() => database[Symbol.dispose]());

  function idOf(bookmark: Bookmark | null): number {
    if (Object.isNull(bookmark))
      throw new MissingPartError("bookmark");
    return bookmark.id;
  }

  function addPage(name: string): number {
    return idOf(store.addPage(`https://example.com/${name}`, name, null));
  }

  function addFolder(name: string, folder: number | null = null): number {
    return idOf(store.addFolder(folder, name));
  }

  // Changes a bookmark, and removes one, as a window does that knows how they stand.
  function edit(id: number, name: string, address: string | null, folder: number | null, isFavorite: boolean): boolean {
    return store.edit(id, name, address, folder, isFavorite, store.read().find(id) ?? new Bookmark(id, null, "Gone", null, false));
  }

  function remove(id: number): boolean {
    const tree: BookmarkTree = store.read();
    return store.remove(id, tree.bookmarks.filter(t => t.id === id).flatMap(t => tree.branchOf(t).slice(1)).map(t => t.id));
  }

  function namesIn(folder: number | null = null): string {
    return store.read().childrenOf(folder).map(t => t.name).join(" ");
  }

  it("keeps an address once, without a user name or a password, and only one of the web", () => {
    const first: Bookmark | null = store.addPage("https://person:secret@example.com/a#part", " A\u202epage ", ICON);
    const again: Bookmark | null = store.addPage("https://example.com/a#part", "Other", null);
    const refused: readonly unknown[] = ["about:blank", "file:///a", "javascript:0", "no address", `https://example.com/${"a".repeat(2_048)}`].map(t => store.addPage(t, "A", null));

    expect(again).toEqual(first);
    expect(first).toMatchObject({ folder: null, name: "A page", url: "https://example.com/a#part" });
    expect(store.readListing().icons).toEqual([new SiteIcon("example.com", ICON)]);
    expect(new BookmarkStore(database).read().bookmarks).toEqual([first]);
    expect(refused).toEqual([null, null, null, null, null]);
  });

  it("moves a bookmark within its folder and to another, and keeps both in their order", () => {
    const [, b, c]: readonly number[] = ["a", "b", "c"].map(t => addPage(t));
    const folder: number = addFolder("folder");
    const moves: readonly boolean[] = [store.move(Number(c), null, 0), store.move(Number(b), folder, 0), store.move(folder, null, 1), store.move(addPage("d"), folder, 9)];

    expect(moves).toEqual([true, true, true, true]);
    expect([namesIn(), namesIn(folder)]).toEqual(["c folder a", "b d"]);
  });

  it("adds at the end, also after earlier ones were removed", () => {
    const [a, b]: readonly number[] = ["a", "b", "c", "d"].map(t => addPage(t));
    remove(Number(a));
    remove(Number(b));
    addPage("e");

    expect(namesIn()).toBe("c d e");
  });

  it("moves no folder into itself or what lies in it, and nothing into a page or a folder that is gone", () => {
    const page: number = addPage("a");
    const outer: number = addFolder("outer");
    const inner: number = addFolder("inner", outer);

    expect([store.move(outer, outer, 0), store.move(outer, inner, 0), store.move(outer, page, 0), store.move(outer, 99, 0), store.move(99, null, 0)])
      .toEqual([false, false, false, false, false]);
    expect([store.addFolder(page, "b"), store.addFolder(99, "b")]).toEqual([null, null]);
    expect([namesIn(), namesIn(outer)]).toEqual(["a outer", "inner"]);
  });

  it("lets folders lie eight deep, also those that move with another", () => {
    let deepest: number = addFolder("1");
    for (let depth: number = 2; depth <= 8; depth += 1)
      deepest = addFolder(String(depth), deepest);
    const single: number = addFolder("single");
    const seventh: number | null = store.read().find(deepest)?.folder ?? null;
    const pair: number = addFolder("pair");
    addFolder("inner", pair);

    expect(store.addFolder(deepest, "9")).toBeNull();
    expect([store.move(single, deepest, 0), store.move(pair, seventh, 0), store.move(single, seventh, 0), store.move(addPage("a"), deepest, 0)]).toEqual([false, false, true, true]);
  });

  it("changes a name and an address, and refuses an address another one has", () => {
    const page: number = addPage("a");
    addPage("b");
    const folder: number = addFolder("folder");

    expect(edit(page, "A", "https://example.com/a", null, false)).toBe(true);
    expect([edit(page, "A", "https://example.com/b", null, false), edit(page, "A", "no address", null, false), edit(page, "A", null, null, false), edit(folder, "F", "https://example.com/f", null, false),
      edit(99, "G", null, null, false)]).toEqual([false, false, false, false, false]);
    expect([edit(page, "C", "https://example.com/c", null, false), edit(folder, "F", null, null, false)]).toEqual([true, true]);
    expect(store.read().bookmarks.map(t => [t.name, t.url])).toEqual([["C", "https://example.com/c"], ["b", "https://example.com/b"], ["F", null]]);
  });

  it("puts an edited bookmark last in another folder, and changes nothing when it can't lie there", () => {
    const page: number = addPage("a");
    const folder: number = addFolder("folder");
    addPage("c");
    store.move(addPage("b"), folder, 0);
    const refused: readonly boolean[] = [edit(page, "A", "https://example.com/new", 99, false), edit(folder, "F", null, folder, false)];
    const names: readonly string[] = [namesIn(), namesIn(folder)];

    expect([refused, names]).toEqual([[false, false], ["a folder c", "b"]]);
    expect([edit(page, "A", "https://example.com/new", folder, false), namesIn(), namesIn(folder)]).toEqual([true, "folder c", "b A"]);
  });

  it("marks a page as a favorite, keeps the mark as it moves, and marks no folder", () => {
    const folder: number = addFolder("folder");
    const page: number = addPage("a");
    const marked: boolean = edit(page, "a", "https://example.com/a", null, true);
    store.move(page, folder, 0);
    const refused: boolean = edit(folder, "folder", null, null, true);

    expect([marked, refused, store.read().bookmarks.filter(t => t.isFavorite).map(t => t.id)]).toEqual([true, false, [page]]);
    expect([edit(page, "a", "https://example.com/a", folder, false), store.read().bookmarks.some(t => t.isFavorite)]).toEqual([true, false]);
  });

  it("removes a folder with all that lies in it, and gives its number to no other", () => {
    const outer: number = addFolder("outer");
    const inner: number = addFolder("inner", outer);
    store.move(addPage("a"), inner, 0);
    addPage("b");

    expect([remove(outer), remove(outer), namesIn(), store.read().bookmarks.length]).toEqual([true, false, "b", 1]);
    expect(addPage("a")).toBeGreaterThan(inner + 1);
  });

  it("keeps what another window gave a bookmark where an edit left its value alone, and writes what the person changed", () => {
    const folder: number = addFolder("folder");
    const page: number = addPage("a");
    const known: Bookmark = new Bookmark(page, null, "a", "https://example.com/a", false);
    edit(page, "theirs", "https://example.com/theirs", folder, true);
    const renamed: boolean = store.edit(page, "mine", "https://example.com/a", null, false, known);
    const afterName: Bookmark | null = store.read().find(page);
    edit(page, "mine", "https://example.com/theirs", folder, false);
    const changed: boolean = store.edit(page, "a", "https://example.com/mine", null, true, known);

    expect([renamed, afterName]).toEqual([true, new Bookmark(page, folder, "mine", "https://example.com/theirs", true)]);
    expect([changed, store.read().find(page)]).toEqual([true, new Bookmark(page, folder, "mine", "https://example.com/mine", true)]);
  });

  it("keeps the name another window gave a page or a folder whose name was cut at a space and left alone", () => {
    const cut: string = `${"n".repeat(511)} `;
    const page: number = addPage("a");
    const folder: number = addFolder(`${cut}and more`);
    edit(page, `${cut}and more`, "https://example.com/a", null, false);
    const known: readonly Bookmark[] = store.read().bookmarks;
    const names: readonly string[] = known.map(t => t.name);
    edit(page, "theirs", "https://example.com/a", null, false);
    edit(folder, "their folder", null, null, false);
    const saved: readonly boolean[] = known.map(t => store.edit(t.id, t.name.trim(), t.url, t.folder, !t.isFolder, t));

    expect([names, saved]).toEqual([[cut, cut], [true, true]]);
    expect(store.read().bookmarks.map(t => [t.name, t.isFavorite])).toEqual([["theirs", true], ["their folder", false]]);
  });

  it("gives a bookmark every value when the request doesn't tell how the window knew it", () => {
    const folder: number = addFolder("folder");
    const page: number = addPage("a");
    edit(page, "theirs", "https://example.com/theirs", folder, true);

    expect([store.edit(page, "mine", "https://example.com/a", null, false, null), store.read().find(page)]).toEqual([true, new Bookmark(page, null, "mine", "https://example.com/a", false)]);
  });

  it("removes no folder in which something else lies than the window knew, also one that was empty", () => {
    const outer: number = addFolder("outer");
    const page: number = addPage("a");
    store.move(page, outer, 0);
    const refused: readonly boolean[] = [store.remove(outer, []), store.remove(outer, [page, 99])];

    expect([refused, namesIn(), namesIn(outer)]).toEqual([[false, false], "outer", "a"]);
    expect([store.remove(outer, [page]), store.read().bookmarks]).toEqual([true, []]);
  });

  it("keeps one icon for each site with a page, the last one written, until its last page goes or moves to another site", () => {
    const pages: readonly number[] = ["https://one.example/a", "https://one.example/b", "https://two.example/"].map(t => idOf(store.addPage(t, "a", null)));
    const written: readonly boolean[] = [store.writeIcon("one.example", ICON), store.writeIcon("one.example", ICON), store.writeIcon("one.example", OTHER_ICON), store.writeIcon("none.example", ICON)];
    store.addPage("https://two.example/", "again", ICON);
    const both: readonly SiteIcon[] = store.readListing().icons;
    remove(Number(pages[0]));
    const afterFirst: readonly string[] = store.readListing().icons.map(t => t.host);
    remove(Number(pages[1]));
    const afterLast: readonly string[] = store.readListing().icons.map(t => t.host);
    edit(Number(pages[2]), "a", "https://three.example/", null, false);

    expect(written).toEqual([true, false, true, false]);
    expect(both).toEqual([new SiteIcon("one.example", OTHER_ICON), new SiteIcon("two.example", ICON)]);
    expect([afterFirst, afterLast, store.readListing().icons]).toEqual([["one.example", "two.example"], ["two.example"], []]);
  });

  it("gives only as many icons as one answer holds", () => {
    for (const host of ["a.example", "b.example", "c.example"])
      store.addPage(`https://${host}/`, "a", host === "b.example" ? "a".repeat(5_000_000) : ICON);

    expect(store.readListing().icons.map(t => t.host)).toEqual(["a.example"]);
  });

  it("gives the icons only the room the bookmarks leave in the answer", () => {
    store.addPage("https://a.example/", "a", "a".repeat(3_500_000));
    const before: number = store.readListing().icons.length;
    database.transaction(() => {
      for (let index: number = 0; index < 4_900; index += 1)
        database.run("INSERT INTO bookmarks (position, name, url) VALUES (?, ?, ?)", index + 1, "a".repeat(500), `https://example.com/${"a".repeat(2_000)}${index}`);
    });
    const listing: BookmarkListing = store.readListing();

    expect([before, listing.bookmarks.length, listing.icons.length]).toEqual([1, 4_901, 0]);
  });

  it("holds 5,000 bookmarks, folders among them", () => {
    database.transaction(() => {
      for (let index: number = 0; index < 4_999; index += 1)
        database.run("INSERT INTO bookmarks (position, name, url) VALUES (?, 'a', ?)", index, `https://example.com/${index}`);
    });
    addFolder("last");

    expect([store.addFolder(null, "more"), store.addPage("https://example.com/more", "more", null)]).toEqual([null, null]);
    expect(store.addPage("https://example.com/7", "seven", null)?.name).toBe("a");
  });

  it("changes nothing when the database fails in the middle", () => {
    const folder: number = addFolder("folder");
    store.move(addPage("a"), folder, 0);
    database.failNext("run", new Error("disk full"));

    expect(() => remove(folder)).toThrow("disk full");
    expect([namesIn(), namesIn(folder)]).toEqual(["folder", "a"]);
  });
});
