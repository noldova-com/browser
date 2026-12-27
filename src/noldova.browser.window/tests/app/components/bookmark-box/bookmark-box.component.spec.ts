/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ErrorHandler } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { Bookmark, BrowserMethods } from "@noldova/browser.protocol";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { BookmarkBoxComponent } from "../../../../src/app/components/bookmark-box/bookmark-box.component.ts";
import { Bookmarks } from "../../../../src/app/services/bookmarks.ts";
import { BookmarkAnswers } from "../../../fixtures/bookmark-answers.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

describe("BookmarkBoxComponent", () => {
  let runtime: BookmarkAnswers;
  let bookmarks: Bookmarks;
  let fixture: ComponentFixture<BookmarkBoxComponent>;
  let errors: unknown[];
  let closed: number;

  function find<T extends HTMLElement = HTMLElement>(selector: string): T {
    const found: T | null = (fixture.nativeElement as HTMLElement).querySelector<T>(selector);
    if (Object.isNull(found))
      throw new MissingPartError(selector);
    return found;
  }

  function pressEnter(isComposing: boolean): void {
    find("input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing }));
  }

  beforeEach(async () => {
    errors = [];
    closed = 0;
    runtime = new BookmarkAnswers(new WindowContext(), [new Bookmark(1, null, "News", null, false), new Bookmark(2, 1, "Local", null, false), new Bookmark(3, null, "Page", "https://example.com/a", false)]);
    bookmarks = new Bookmarks(runtime.context);
    await vi.waitFor(() => expect(bookmarks.isRead()).toBe(true));
    TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: { handleError: (t: unknown) => errors.push(t) } }] });
    fixture = TestBed.createComponent(BookmarkBoxComponent);
    fixture.componentRef.setInput("label", "Bookmark");
    fixture.componentRef.setInput("bookmarks", bookmarks);
    fixture.componentRef.setInput("bookmark", bookmarks.tree().find(3));
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  it("shows the name, chosen, and the folder, and gives the name the focus the box gets", () => {
    const first: Element | null = document.activeElement;
    find<HTMLInputElement>("input").setSelectionRange(0, 0);
    find("input").blur();
    (fixture.nativeElement as HTMLElement).focus();
    const { value, selectionStart, selectionEnd } = find<HTMLInputElement>("input");

    expect([first, document.activeElement, value, selectionStart, selectionEnd, find(".nol-select-value").textContent?.trim()]).toEqual([find("input"), find("input"), "Page", 0, 4, "Bookmarks"]);
  });

  it("leaves the focus where a press in the box puts it, so the choice's words can be clicked", () => {
    const box: HTMLElement = fixture.nativeElement as HTMLElement;
    find(".favorite").dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    box.focus();

    expect(document.activeElement).toBe(box);
  });

  it("saves a changed name as it closes, and nothing for the same one", async () => {
    find<HTMLInputElement>("input").value = " My page ";
    pressEnter(true);
    const composing: number = closed;
    pressEnter(false);
    find(".done").click();
    fixture.destroy();
    await vi.waitFor(() => expect(runtime.names).toContain("My page"));

    expect([composing, closed, runtime.changes()]).toEqual([0, 2, [{ id: 3, name: "My page", url: "https://example.com/a", folder: null, isFavorite: false, known: { id: 3, folder: null, name: "Page", url: "https://example.com/a", isFavorite: false } }]]);
  });

  it("keeps the folder chosen just before it closes with a changed name", async () => {
    find<HTMLInputElement>("input").value = "My page";
    find(".nol-select-button").click();
    await fixture.whenStable();
    document.querySelectorAll<HTMLElement>(".nol-select-option")[1]?.click();
    fixture.destroy();
    await vi.waitFor(() => expect(runtime.names).toEqual(["News", "News/Local", "News/My page"]));

    expect(runtime.changes()).toEqual([{ id: 3, folder: 1, place: 1 }, { id: 3, name: "My page", url: "https://example.com/a", folder: 1, isFavorite: false, known: { id: 3, folder: 1, name: "Page", url: "https://example.com/a", isFavorite: false } }]);
  });

  it("puts the bookmark on the new tab page and takes it off at once, and keeps the mark with a changed name and folder", async () => {
    const box: HTMLInputElement = find<HTMLInputElement>(".favorite input");
    const label: string | undefined = find(".favorite").textContent?.trim();
    box.click();
    find<HTMLInputElement>("input").value = "My page";
    find(".nol-select-button").click();
    await fixture.whenStable();
    document.querySelectorAll<HTMLElement>(".nol-select-option")[1]?.click();
    fixture.destroy();
    await vi.waitFor(() => expect(runtime.names).toEqual(["News", "News/Local", "News/My page"]));

    expect([label, runtime.changes()]).toEqual(["Show on the new tab page", [{ id: 3, name: "Page", url: "https://example.com/a", folder: null, isFavorite: true, known: { id: 3, folder: null, name: "Page", url: "https://example.com/a", isFavorite: false } }, { id: 3, folder: 1, place: 1 },
      { id: 3, name: "My page", url: "https://example.com/a", folder: 1, isFavorite: true, known: { id: 3, folder: 1, name: "Page", url: "https://example.com/a", isFavorite: true } }]]);
  });

  it("shows whether the bookmark is on the new tab page, and marks none that another window removed", async () => {
    const box: HTMLInputElement = find<HTMLInputElement>(".favorite input");
    const before: boolean = box.checked;
    fixture.componentRef.setInput("bookmark", new Bookmark(3, null, "Page", "https://example.com/a", true));
    await fixture.whenStable();
    const marked: boolean = box.checked;
    runtime.bookmarks = [];
    await bookmarks.readAsync();
    box.click();
    await fixture.whenStable();

    expect([before, marked, runtime.changes()]).toEqual([false, true, []]);
  });

  it("shows each choice from the click on, so a second click before the first is saved takes it back, and the first one's save doesn't show in between", async () => {
    const box: HTMLInputElement = find<HTMLInputElement>(".favorite input");
    const { answerRequest } = runtime.context;
    const first: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const second: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    onTestFinished(() => [first, second].forEach(t => t.resolve()));
    const held: PromiseWithResolvers<void>[] = [first, second];
    runtime.context.answerRequest = async (method, parameters) => {
      if (method === BrowserMethods.editBookmark)
        await held.shift()?.promise;
      return answerRequest(method, parameters);
    };
    const shown: boolean[] = [];
    for (let click: number = 0; click < 2; click++) {
      box.click();
      await fixture.whenStable();
      shown.push(box.checked);
    }
    for (const save of [first, second]) {
      save.resolve();
      await vi.waitFor(() => expect([held.length, bookmarks.tree().find(3)?.isFavorite]).toEqual([0, save === first]));
      fixture.componentRef.setInput("bookmark", bookmarks.tree().find(3));
      await fixture.whenStable();
      shown.push(box.checked);
    }

    expect([shown, runtime.bookmarks.find(t => t.id === 3)?.isFavorite]).toEqual([[true, false, false, false], false]);
  });

  it("saves the second click also when the bookmarks couldn't be read after the first", async () => {
    const box: HTMLInputElement = find<HTMLInputElement>(".favorite input");
    const { answerRequest } = runtime.context;
    let reads: number = 0;
    runtime.context.answerRequest = (method, parameters) => method === BrowserMethods.readBookmarks && ++reads === 1 ? Promise.reject(new Error("busy")) : answerRequest(method, parameters);
    box.click();
    box.click();
    await vi.waitFor(() => expect(reads).toBe(2));
    await fixture.whenStable();

    expect([runtime.changes().length, runtime.bookmarks.find(t => t.id === 3)?.isFavorite, box.checked]).toEqual([2, false, false]);
  });

  it("shows the bookmark's own choice again after one that wasn't saved", async () => {
    const box: HTMLInputElement = find<HTMLInputElement>(".favorite input");
    runtime.failure = new Error("gone");
    box.click();
    await vi.waitFor(() => expect(errors).toEqual([runtime.failure]));
    await fixture.whenStable();

    expect(box.checked).toBe(false);
  });

  it("saves no name for a bookmark another window removed", async () => {
    find<HTMLInputElement>("input").value = "My page";
    runtime.bookmarks = [];
    await bookmarks.readAsync();
    fixture.destroy();
    await bookmarks.readAsync();

    expect(runtime.changes()).toEqual([]);
  });

  it("saves nothing for the same name", () => {
    fixture.destroy();

    expect(runtime.changes()).toEqual([]);
  });

  it("moves the bookmark to the chosen folder at once, and back to the top", async () => {
    find(".nol-select-button").click();
    await fixture.whenStable();
    const options: readonly HTMLElement[] = [...document.querySelectorAll<HTMLElement>(".nol-select-option")];
    const titles: readonly (string | undefined)[] = options.map(t => t.querySelector(".nol-select-option-title")?.textContent?.trim());
    options[2]?.click();
    await vi.waitFor(() => expect(bookmarks.tree().find(3)?.folder).toBe(2));
    fixture.componentRef.setInput("bookmark", bookmarks.tree().find(3));
    await fixture.whenStable();
    const shown: string | undefined = find(".nol-select-value").textContent?.trim();
    await vi.waitFor(() => expect(document.querySelector(".nol-select-option")).toBeNull());
    find(".nol-select-button").click();
    await vi.waitFor(() => expect(document.querySelector(".nol-select-option")).not.toBeNull());
    document.querySelector<HTMLElement>(".nol-select-option")?.click();
    await vi.waitFor(() => expect(runtime.names).toEqual(["News", "News/Local", "Page"]));

    expect([titles, shown]).toEqual([["Bookmarks", "News", "News / Local"], "News / Local"]);
  });

  it("removes the bookmark, without saving its name afterwards", async () => {
    find<HTMLInputElement>("input").value = "Changed";
    find(".remove").click();
    fixture.destroy();
    await vi.waitFor(() => expect(runtime.names).toEqual(["News", "News/Local"]));

    expect(runtime.changes()).toEqual([{ id: 3, inside: [] }]);
  });

  it("hands on a failure", async () => {
    runtime.failure = new Error("gone");
    find(".remove").click();

    await vi.waitFor(() => expect(errors).toEqual([runtime.failure]));
  });

  it("hands on the failure of a move once, and still saves the name", async () => {
    const failure: Error = new Error("gone");
    find<HTMLInputElement>("input").value = "My page";
    find(".nol-select-button").click();
    await fixture.whenStable();
    runtime.failure = failure;
    document.querySelectorAll<HTMLElement>(".nol-select-option")[1]?.click();
    await vi.waitFor(() => expect(errors).toEqual([failure]));
    runtime.failure = null;
    fixture.destroy();
    await vi.waitFor(() => expect(runtime.names).toEqual(["News", "News/Local", "My page"]));

    expect(errors).toEqual([failure]);
  });

  it("draws its field as wide as the folder below", () => {
    const width: number = find(".nol-select-button").getBoundingClientRect().width;

    expect(find("input").getBoundingClientRect().width).toBeCloseTo(width, 0);
  });
});
