/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DialogRef } from "@angular/cdk/dialog";
import { ApplicationRef, ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Bookmark } from "@noldova/browser.protocol";
import type { JsonObject } from "@noldova/context.json";
import { DialogService } from "@noldova/ui.components.angular";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BookmarkDialogComponent } from "../../../../src/app/components/bookmark-dialog/bookmark-dialog.component.ts";
import { Bookmarks } from "../../../../src/app/services/bookmarks.ts";
import { BookmarkAnswers } from "../../../fixtures/bookmark-answers.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

describe("BookmarkDialogComponent", () => {
  // The page as it stands before each change.
  const known: JsonObject = new Bookmark(2, 1, "Page", "https://example.com/a", false).toJson();
  let runtime: BookmarkAnswers;
  let bookmarks: Bookmarks;
  let dialog: DialogRef<unknown, BookmarkDialogComponent> | null = null;
  let errors: unknown[];
  let answers: (number | null)[];

  function host(): HTMLElement {
    const shown: HTMLElement | null = document.querySelector<HTMLElement>("nol-browser-bookmark-dialog");
    if (Object.isNull(shown))
      throw new MissingPartError("dialog");
    return shown;
  }

  function stableAsync(): Promise<void> {
    return TestBed.inject(ApplicationRef).whenStable();
  }

  function find<T extends HTMLElement = HTMLElement>(selector: string): T {
    const found: T | null = host().querySelector<T>(selector);
    if (Object.isNull(found))
      throw new MissingPartError(selector);
    return found;
  }

  function type(selector: string, text: string): void {
    find<HTMLInputElement>(selector).value = text;
    find(selector).dispatchEvent(new Event("input"));
  }

  function press(selector: string, isComposing: boolean = false): void {
    find(selector).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing }));
  }

  async function chooseFolderAsync(title: string): Promise<void> {
    find(".nol-select-button").click();
    await stableAsync();
    [...document.querySelectorAll<HTMLElement>(".nol-select-option")].find(t => t.querySelector(".nol-select-option-title")?.textContent?.trim() === title)?.click();
    await stableAsync();
  }

  async function saveAsync(): Promise<string | undefined> {
    find(".nol-browser-bookmark-save").click();
    await stableAsync();
    return host().querySelector(".problem")?.textContent?.trim();
  }

  async function openAsync(id: number | null, folder: number | null): Promise<void> {
    dialog?.close();
    const opened: DialogRef<unknown, BookmarkDialogComponent> = TestBed.inject(DialogService).open(BookmarkDialogComponent, "input");
    dialog = opened;
    opened.componentRef?.setInput("bookmarks", bookmarks);
    opened.componentRef?.setInput("bookmark", Object.isNull(id) ? null : bookmarks.tree().find(id));
    opened.componentRef?.setInput("folder", folder);
    opened.componentInstance?.answered.subscribe(t => answers.push(t));
    await stableAsync();
  }

  beforeEach(async () => {
    errors = [];
    answers = [];
    runtime = new BookmarkAnswers(new WindowContext(), [new Bookmark(1, null, "News", null, false), new Bookmark(2, 1, "Page", "https://example.com/a", false), new Bookmark(3, null, "Other", "https://other.example/", false)]);
    bookmarks = new Bookmarks(runtime.context);
    await vi.waitFor(() => expect(bookmarks.isRead()).toBe(true));
    TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: { handleError: (t: unknown) => errors.push(t) } }] });
  });

  afterEach(() => {
    dialog?.close();
    dialog = null;
  });

  it("changes a page's name, address and folder", async () => {
    await openAsync(2, 1);
    const shown: readonly unknown[] = [find("h2").textContent?.trim(), find<HTMLInputElement>(".nol-browser-bookmark-name").value, find<HTMLInputElement>(".nol-browser-bookmark-url").value, find(".nol-select-value").textContent?.trim()];
    type(".nol-browser-bookmark-name", " Better ");
    type(".nol-browser-bookmark-url", " https://example.com/b ");
    await chooseFolderAsync("Bookmarks");
    press(".nol-browser-bookmark-url", true);
    press(".nol-browser-bookmark-url");
    await vi.waitFor(() => expect(answers).toEqual([2]));

    expect(shown).toEqual(["Edit bookmark", "Page", "https://example.com/a", "News"]);
    expect([runtime.names, runtime.changes()]).toEqual([["News", "Other", "Better"], [{ id: 2, name: "Better", url: "https://example.com/b", folder: null, isFavorite: false, known }]]);
  });

  it("keeps the folder and the address another window gave the page while its name was changed here", async () => {
    await openAsync(2, 1);
    type(".nol-browser-bookmark-name", "Better");
    runtime.bookmarks = runtime.bookmarks.map(t => t.id === 2 ? new Bookmark(2, null, "Theirs", "https://example.com/theirs", true) : t);
    await bookmarks.readAsync();
    await saveAsync();
    await vi.waitFor(() => expect(answers).toEqual([2]));

    expect(bookmarks.tree().find(2)).toEqual(new Bookmark(2, null, "Better", "https://example.com/theirs", true));
  });

  it("saves another name for a page whose old address another window gave to another page meanwhile", async () => {
    await openAsync(2, 1);
    type(".nol-browser-bookmark-name", "Better");
    runtime.bookmarks = [...runtime.bookmarks.map(t => t.id === 2 ? new Bookmark(2, 1, "Page", "https://example.com/new", false) : t), new Bookmark(4, null, "Again", "https://example.com/a", false)];
    await bookmarks.readAsync();
    const problem: string | undefined = await saveAsync();
    await vi.waitFor(() => expect(answers).toEqual([2]));

    expect(problem).toBeUndefined();
    expect([bookmarks.tree().find(2), bookmarks.tree().find(4)]).toEqual([new Bookmark(2, 1, "Better", "https://example.com/new", false), new Bookmark(4, null, "Again", "https://example.com/a", false)]);
  });

  it("puts a page on the new tab page once it's saved, and has no such choice for a folder", async () => {
    await openAsync(2, 1);
    const box: HTMLInputElement = find<HTMLInputElement>(".favorite input");
    const before: boolean = box.checked;
    box.click();
    await stableAsync();
    const unsaved: number = runtime.changes().length;
    await saveAsync();
    await vi.waitFor(() => expect(answers).toEqual([2]));
    await openAsync(2, 1);
    const kept: boolean = find<HTMLInputElement>(".favorite input").checked;
    await openAsync(1, null);

    expect([before, unsaved, runtime.changes(), kept, host().querySelector(".favorite")]).toEqual([false, 0, [{ id: 2, name: "Page", url: "https://example.com/a", folder: 1, isFavorite: true, known }], true, null]);
  });

  it("says why an address can't be saved, at its field, and sends nothing", async () => {
    await openAsync(2, 1);
    const seen: (string | undefined)[] = [];
    for (const url of ["example.com", "ftp://example.com/", "https://other.example/"]) {
      type(".nol-browser-bookmark-url", url);
      seen.push(await saveAsync());
    }
    const field: HTMLElement = find(".nol-browser-bookmark-url");

    expect(seen).toEqual(["Enter the whole address, starting with https:// or http://.", "Enter the whole address, starting with https:// or http://.", "Another bookmark has this address."]);
    expect([field.getAttribute("aria-invalid"), field.getAttribute("aria-describedby"), runtime.changes(), answers]).toEqual(["true", find(".problem").id, [], []]);
  });

  it("names a folder without an address, which needs a name, and keeps it where it is", async () => {
    await openAsync(1, null);
    const parts: readonly unknown[] = [find("h2").textContent?.trim(), host().querySelector(".nol-browser-bookmark-url")];
    type(".nol-browser-bookmark-name", " ");
    await stableAsync();
    press(".nol-browser-bookmark-name");
    const isDisabled: boolean = find<HTMLButtonElement>(".nol-browser-bookmark-save").disabled;
    type(".nol-browser-bookmark-name", "Reading");
    await stableAsync();
    await saveAsync();
    await vi.waitFor(() => expect(answers).toEqual([1]));

    expect([parts, isDisabled, runtime.changes()]).toEqual([["Edit folder", null], true, [{ id: 1, name: "Reading", url: null, folder: null, isFavorite: false, known: { id: 1, folder: null, name: "News", url: null, isFavorite: false } }]]);
  });

  it("adds a new folder in the one it opened for", async () => {
    await openAsync(null, 1);
    const title: string | undefined = find("h2").textContent?.trim();
    type(".nol-browser-bookmark-name", "Local");
    await stableAsync();
    await saveAsync();
    await vi.waitFor(() => expect(answers).toEqual([100]));

    expect([title, runtime.names]).toEqual(["New folder", ["News", "News/Page", "News/Local", "Other"]]);
  });

  it("stays open and says so when a change is refused or fails", async () => {
    const problem: string = "This wasn't saved. The bookmark may be gone, its address may be too long, or the bookmarks are full.";
    runtime.isRefusing = true;
    await openAsync(null, null);
    type(".nol-browser-bookmark-name", "Local");
    await stableAsync();
    await saveAsync();
    await vi.waitFor(() => expect(find(".problem").textContent?.trim()).toBe(problem));
    await openAsync(2, 1);
    await saveAsync();
    await vi.waitFor(() => expect(find(".problem").textContent?.trim()).toBe(problem));
    runtime.failure = new Error("gone");
    await openAsync(2, 1);
    await saveAsync();
    await vi.waitFor(() => expect(find(".problem").textContent?.trim()).toBe(problem));

    expect([answers, errors]).toEqual([[], [runtime.failure]]);
  });

  it("stays open when the folder it should go to went meanwhile, and saves no name either", async () => {
    await openAsync(3, null);
    type(".nol-browser-bookmark-name", "Renamed");
    await chooseFolderAsync("News");
    runtime.isRefusing = true;
    await saveAsync();

    await vi.waitFor(() => expect(find(".problem").textContent?.trim()).toBe("This wasn't saved. The bookmark may be gone, its address may be too long, or the bookmarks are full."));
    expect([answers, runtime.changes(), bookmarks.tree().find(3)?.name]).toEqual([[], [{ id: 3, name: "Renamed", url: "https://other.example/", folder: 1, isFavorite: false, known: { id: 3, folder: null, name: "Other", url: "https://other.example/", isFavorite: false } }], "Other"]);
  });

  it("leaves on Cancel and at its close button", async () => {
    await openAsync(2, 1);
    find(".nol-browser-bookmark-cancel").click();
    find(".nol-dialog-close").click();

    expect([answers, runtime.changes()]).toEqual([[null, null], []]);
  });

  it("draws each field as wide as the folder below", async () => {
    await openAsync(2, 1);
    find("nol-select").style.setProperty("--nol-select-width", "5rem");
    const width: number = find(".nol-select-button").getBoundingClientRect().width;

    expect(find(".nol-browser-bookmark-url").getBoundingClientRect().width).toBeCloseTo(width, 0);
  });
});
