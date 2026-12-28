/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ErrorHandler } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { Bookmark, BrowserMethods, SiteIcon } from "@noldova/browser.protocol";
import type { JsonObject } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Announcer, ClipboardWriter, DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BookmarksComponent } from "../../../../src/app/components/bookmarks/bookmarks.component.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { BookmarkAnswers } from "../../../fixtures/bookmark-answers.fixture.ts";
import { IconColorFixture } from "../../../fixtures/icon-color.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

const ICON: string = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

describe("BookmarksComponent", () => {
  let context: WindowContext;
  let runtime: BookmarkAnswers;
  let pages: Pages;
  let errors: unknown[];
  let said: string[];
  let fixture: ComponentFixture<BookmarksComponent>;

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function find<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = host()): T {
    const found: T | null = root.querySelector<T>(selector);
    if (Object.isNull(found))
      throw new MissingPartError(selector);
    return found;
  }

  function row(id: number): HTMLElement {
    return find(`[data-bookmark="${id}"]`);
  }

  function shown(): readonly string[] {
    return [...host().querySelectorAll<HTMLElement>(".row")].map(t => `${"-".repeat(Number(t.getAttribute("aria-level")) - 1)}${t.getAttribute("aria-label") ?? ""}`);
  }

  function focused(): string | null | undefined {
    return document.activeElement?.getAttribute("data-bookmark");
  }

  function opened(): readonly unknown[] {
    return context.opened.map(t => [t.title, t.activate]);
  }

  async function pressAsync(id: number, key: string, options: KeyboardEventInit = {}): Promise<boolean> {
    row(id).focus();
    const event: KeyboardEvent = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
    row(id).dispatchEvent(event);
    await fixture.whenStable();
    return event.defaultPrevented;
  }

  function menuItems(): readonly HTMLButtonElement[] {
    return [...document.querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")];
  }

  async function chooseAsync(id: number, label: string): Promise<void> {
    find(".more", row(id)).click();
    await fixture.whenStable();
    const item: HTMLButtonElement | undefined = menuItems().find(t => t.textContent?.includes(label));
    if (Object.isUndefined(item))
      throw new MissingPartError(label);
    item.click();
    await fixture.whenStable();
  }

  async function searchAsync(words: string): Promise<void> {
    find<HTMLInputElement>("input").value = words;
    find("input").dispatchEvent(new Event("input"));
    await fixture.whenStable();
  }

  // Drags a row to the height of another, the fraction being how far down it.
  function pointer(type: string, x: number, y: number): PointerEvent {
    return new PointerEvent(type, { pointerId: 1, pointerType: "mouse", buttons: 1, clientX: x, clientY: y, bubbles: true, cancelable: true });
  }

  function press(id: number): DOMRect {
    const box: DOMRect = row(id).getBoundingClientRect();
    vi.spyOn(row(id), "setPointerCapture").mockImplementation(() => undefined);
    row(id).dispatchEvent(pointer("pointerdown", box.left + 40, box.top + 12));
    return box;
  }

  async function dragAsync(id: number, over: number, fraction: number): Promise<readonly string[]> {
    const from: DOMRect = press(id);
    const to: DOMRect = row(over).getBoundingClientRect();
    for (const y of [to.top + to.height / 2, to.top + to.height * fraction])
      document.dispatchEvent(pointer("pointermove", from.left + 40, y));
    await fixture.whenStable();
    return [...host().querySelectorAll<HTMLElement>(".row")].flatMap(t => ["moved", "before", "into", "after"].filter(u => t.classList.contains(u)).map(u => `${t.getAttribute("aria-label") ?? ""} ${u}`));
  }

  async function dropAsync(id: number): Promise<void> {
    document.dispatchEvent(pointer("pointerup", 0, 0));
    row(id).dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await fixture.whenStable();
  }

  async function openAsync(): Promise<void> {
    fixture = TestBed.createComponent(BookmarksComponent);
    fixture.componentRef.setInput("instance", "bookmarks");
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(host().querySelector(".row") ?? host().querySelector(".state")?.textContent?.trim()).toBeTruthy());
    await fixture.whenStable();
  }

  // One bookmark more than the page shows at first.
  async function openManyAsync(): Promise<void> {
    runtime.bookmarks = Array.from({ length: 501 }, (_, index) => new Bookmark(index + 1001, null, "Page", `https://many.example/${index}`, false));
    await pages.bookmarks.readAsync();
    await openAsync();
    // The rows scroll inside the page, as in the app. In a page taller than its window, a dialog that closes would leave an empty style on the body.
    host().style.height = "40rem";
  }

  async function saveNameAsync(name: string): Promise<void> {
    await fixture.whenStable();
    const field: HTMLInputElement = find<HTMLInputElement>(".nol-browser-bookmark-name", document);
    field.value = name;
    field.dispatchEvent(new Event("input"));
    await fixture.whenStable();
    find(".nol-browser-bookmark-save", document).click();
  }

  async function addFolderAsync(name: string): Promise<void> {
    find(".add").click();
    await saveNameAsync(name);
  }

  async function renameAsync(id: number, name: string): Promise<void> {
    await pressAsync(id, "F2");
    await saveNameAsync(name);
  }

  beforeEach(() => {
    context = new WindowContext();
    errors = [];
    said = [];
    runtime = new BookmarkAnswers(context, [new Bookmark(1, null, "Home", null, false), new Bookmark(2, 1, "Garden", null, false), new Bookmark(3, 2, "Roses", "https://garden.example/roses", false), new Bookmark(4, 1, "Tools", "https://tools.example/", false),
      new Bookmark(5, null, "News", "https://news.example/", false), new Bookmark(6, null, "", "https://other.example/a", false)]);
    runtime.icons = [new SiteIcon("garden.example", ICON)];
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? Promise.resolve({ kind: "Allowed", origin: "https://garden.example" }) : declared(method, parameters);
    pages = new Pages(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClipboardWriter, useValue: new ClipboardWriterFixture() },
      { provide: ErrorHandler, useValue: { handleError: (t: unknown) => errors.push(t) } }] });
    vi.spyOn(TestBed.inject(Announcer), "announce").mockImplementation(t => void said.push(t));
  });

  afterEach(() => {
    fixture.destroy();
    pages.close();
    AppearanceFixture.reset();
    document.querySelectorAll(".cdk-overlay-container").forEach(t => t.replaceChildren());
  });

  it("shows the folders closed, with each page's name or address and host, in rows as high as the app's", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await openAsync();
    const closed: readonly string[] = shown();
    row(1).click();
    await fixture.whenStable();
    row(2).click();
    await fixture.whenStable();

    expect([closed, shown()]).toEqual([["Home", "News", "other.example/a"], ["Home", "-Garden", "--Roses", "-Tools", "News", "other.example/a"]]);
    expect([find(".host", row(3)).textContent, find<HTMLImageElement>("img", row(3)).getAttribute("src"), find(".image", row(4)).textContent, find(".image", row(1)).textContent, row(1).getAttribute("aria-expanded"), row(3).getAttribute("aria-expanded")])
      .toEqual(["garden.example", ICON, "public", "folder_open", "true", null]);
    expect([row(5).getBoundingClientRect().height, row(5).getBoundingClientRect().top - row(4).getBoundingClientRect().bottom, find("img", row(3)).getBoundingClientRect().left - find(".image", row(2)).getBoundingClientRect().left > 8]).toEqual([24, 2, true]);
    row(1).click();
    await fixture.whenStable();
    expect(shown()).toEqual(closed);
  });

  it("draws a folder and its arrow in the kit's icon color and size", async () => {
    await openAsync();

    await IconColorFixture.expectKitColorAsync(find(".arrow", row(1)), find(".image", row(1)));
    IconColorFixture.expectKitSize(find(".arrow", row(1)), find(".image", row(1)));
  });

  it("opens a page on this computer or its network as the person's own choice, alone and with its folder, in an app that is a browser itself", async () => {
    context.answer("isBrowserApp", true);
    runtime.bookmarks = [new Bookmark(1, null, "Home", null, false), new Bookmark(2, 1, "Router", "http://192.168.1.20/", false), new Bookmark(3, null, "Server", "http://localhost:3000/", false)];
    await pages.bookmarks.readAsync();
    await openAsync();
    row(3).click();
    await chooseAsync(1, "Open all");
    await vi.waitFor(() => expect(context.opened).toHaveLength(2));

    expect(context.requests.filter(t => t.method === BrowserMethods.allowTypedAddress).map(t => t.parameters))
      .toEqual([{ profileKey: "links", url: "http://localhost:3000/", opensLocal: true }, { profileKey: "links", url: "http://192.168.1.20/", opensLocal: true }]);
  });

  it("opens a page in a new tab, behind with Ctrl or the middle button", async () => {
    await openAsync();
    row(5).click();
    row(5).dispatchEvent(new MouseEvent("click", { ctrlKey: true, bubbles: true }));
    row(5).dispatchEvent(new MouseEvent("auxclick", { button: 1, bubbles: true }));
    row(5).dispatchEvent(new MouseEvent("auxclick", { button: 2, bubbles: true }));
    row(1).dispatchEvent(new MouseEvent("auxclick", { button: 1, bubbles: true }));
    const middle: MouseEvent = new MouseEvent("mousedown", { button: 1, cancelable: true });
    const left: MouseEvent = new MouseEvent("mousedown", { button: 0, cancelable: true });
    row(5).dispatchEvent(middle);
    row(5).dispatchEvent(left);
    await vi.waitFor(() => expect(context.opened.length).toBe(3));

    expect([opened(), middle.defaultPrevented, left.defaultPrevented]).toEqual([[["https://news.example/", undefined], ["https://news.example/", false], ["https://news.example/", false]], true, false]);
  });

  it("goes through the rows with the arrow keys, into folders and out of them, as one Tab stop", async () => {
    await openAsync();
    const seen: (string | null | undefined)[] = [];
    for (const [id, key] of [[1, "ArrowRight"], [1, "ArrowRight"], [2, "ArrowRight"], [2, "ArrowRight"], [3, "ArrowRight"], [3, "ArrowLeft"], [2, "ArrowLeft"], [2, "ArrowLeft"], [1, "End"], [6, "ArrowLeft"], [6, "ArrowDown"], [6, "ArrowUp"], [5, "Home"]] as const) {
      await pressAsync(id, key);
      seen.push(focused());
    }

    expect(seen).toEqual(["1", "2", "2", "3", "3", "2", "2", "1", "6", "6", "6", "5", "1"]);
    expect([...host().querySelectorAll<HTMLElement>(".row")].filter(t => t.tabIndex === 0).map(t => t.getAttribute("data-bookmark"))).toEqual(["1"]);
    expect([await pressAsync(1, "a"), await pressAsync(1, "Enter"), shown()[1], await pressAsync(5, " ")]).toEqual([false, true, "News", true]);
    expect(opened()).toEqual([["https://news.example/", undefined]]);
  });

  it("stays at a folder that is open and empty", async () => {
    runtime.bookmarks = [new Bookmark(1, null, "Empty", null, false), new Bookmark(5, null, "News", "https://news.example/", false)];
    await pages.bookmarks.readAsync();
    await openAsync();
    await pressAsync(1, "ArrowRight");
    await pressAsync(1, "ArrowRight");

    expect(focused()).toBe("1");
  });

  it("leaves the keys of a row's button and handled ones alone", async () => {
    await openAsync();
    const event: KeyboardEvent = new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true });
    find(".more", row(5)).dispatchEvent(event);

    expect([event.defaultPrevented, runtime.changes()]).toEqual([false, []]);
  });

  it("removes a page at once with Delete and goes to the next row, or the one before, and to the search after the last", async () => {
    await openAsync();
    await pressAsync(5, "Delete");
    await vi.waitFor(() => expect(focused()).toBe("6"));
    await pressAsync(6, "Delete");
    await vi.waitFor(() => expect(focused()).toBe("1"));
    runtime.bookmarks = [new Bookmark(5, null, "News", "https://news.example/", false)];
    await pages.bookmarks.readAsync();
    await fixture.whenStable();
    await pressAsync(5, "Backspace");
    await vi.waitFor(() => expect(document.activeElement).toBe(find("input")));

    expect([shown(), find(".state").textContent?.trim()]).toEqual([[], "Press the star in the address field to keep a page here."]);
  });

  it("asks before it removes a folder with something in it, and names what goes", async () => {
    await openAsync();
    await chooseAsync(1, "Remove");
    const dialog: HTMLElement = find("nol-browser-clear-data-dialog", document);
    const text: readonly unknown[] = [find("h2", dialog).textContent?.trim(), find("p", dialog).textContent?.trim(), find(".nol-browser-clear-data-clear", dialog).textContent?.trim()];
    find(".nol-browser-clear-data-cancel", dialog).click();
    await fixture.whenStable();
    const kept: number = runtime.changes().length;
    await chooseAsync(1, "Remove");
    find(".nol-browser-clear-data-clear", document).click();
    await vi.waitFor(() => expect(shown()).toEqual(["News", "other.example/a"]));

    expect([text, kept, runtime.changes()]).toEqual([["Remove folder?", "“Home” and the 2 bookmarks and the folder in it are removed.", "Remove"], 0, [{ id: 1, inside: [2, 3, 4] }]]);
  });

  it("asks again with what lies in the folder now when another window changed it before the answer, and removes nothing until then", async () => {
    await openAsync();
    await chooseAsync(1, "Remove");
    runtime.bookmarks = [...runtime.bookmarks, new Bookmark(9, 1, "New", "https://new.example/", false)];
    find(".nol-browser-clear-data-clear", document).click();
    await vi.waitFor(() => expect(find("nol-browser-clear-data-dialog p", document).textContent?.trim()).toBe("“Home” and the 3 bookmarks and the folder in it are removed."));
    const kept: number = runtime.bookmarks.length;
    find(".nol-browser-clear-data-clear", document).click();
    await vi.waitFor(() => expect(shown()).toEqual(["News", "other.example/a"]));

    expect([kept, runtime.bookmarks.length]).toEqual([7, 2]);
  });

  it("asks about a folder it showed as empty when another window put something into it", async () => {
    runtime.bookmarks = [new Bookmark(7, null, "Many", null, false)];
    await pages.bookmarks.readAsync();
    await openAsync();
    runtime.bookmarks = [...runtime.bookmarks, new Bookmark(8, 7, "Roses", "https://roses.example/", false)];
    await pressAsync(7, "Delete");
    await vi.waitFor(() => expect(document.querySelector("nol-browser-clear-data-dialog p")?.textContent?.trim()).toBe("“Many” and the bookmark in it are removed."));
    find(".nol-browser-clear-data-cancel", document).click();
    await fixture.whenStable();

    expect(runtime.bookmarks.length).toBe(2);
  });

  it("asks nothing more about a folder that another window removed or that can't be removed", async () => {
    await openAsync();
    await chooseAsync(1, "Remove");
    runtime.isRefusing = true;
    find(".nol-browser-clear-data-clear", document).click();
    await vi.waitFor(() => expect(focused()).toBe("5"));
    const refused: Element | null = document.querySelector("nol-browser-clear-data-dialog");
    runtime.isRefusing = false;
    await chooseAsync(1, "Remove");
    runtime.bookmarks = runtime.bookmarks.filter(t => t.id === 5);
    find(".nol-browser-clear-data-clear", document).click();
    await vi.waitFor(() => expect(shown()).toEqual(["News"]));

    expect([refused, document.querySelector("nol-browser-clear-data-dialog")]).toEqual([null, null]);
  });

  it.each([
    ["“Many” and the bookmark in it are removed.", [new Bookmark(8, 7, "Roses", "https://roses.example/", false)]],
    ["“Many” and the 2 folders in it are removed.", [new Bookmark(8, 7, "Inner", null, false), new Bookmark(9, 8, "Innermost", null, false)]]
  ])("names what lies in a folder it removes: %s", async (text, inside) => {
    runtime.bookmarks = [new Bookmark(7, null, "Many", null, false), ...inside];
    await pages.bookmarks.readAsync();
    await openAsync();
    await chooseAsync(7, "Remove");

    expect(find("nol-browser-clear-data-dialog p", document).textContent?.trim()).toBe(text);
  });

  it("opens all pages that lie in a folder itself, behind, and asks above ten", async () => {
    runtime.bookmarks = [...runtime.bookmarks, new Bookmark(7, null, "Many", null, false), ...Array.from({ length: 11 }, (_, index) => new Bookmark(20 + index, 7, "Page", `https://many.example/${index}`, false)), new Bookmark(8, null, "Empty", null, false)];
    await pages.bookmarks.readAsync();
    await openAsync();
    await chooseAsync(1, "Open all in new tabs");
    await vi.waitFor(() => expect(opened()).toEqual([["https://tools.example/", false]]));
    await chooseAsync(7, "Open all in new tabs");
    const dialog: HTMLElement = find("nol-browser-clear-data-dialog", document);
    const text: readonly unknown[] = [find("h2", dialog).textContent?.trim(), find("p", dialog).textContent?.trim(), context.opened.length];
    find(".nol-browser-clear-data-clear", dialog).click();
    await vi.waitFor(() => expect(context.opened.length).toBe(12));
    find(".more", row(8)).click();
    await fixture.whenStable();

    expect([text, menuItems()[0]?.getAttribute("aria-disabled")]).toEqual([["Open 11 tabs?", "Every page in “Many” opens in a tab of its own.", 1], "true"]);
  });

  it("puts a page on the new tab page and takes it off from its menu, which shows it checked meanwhile, and keeps the focus on its row", async () => {
    await openAsync();
    const checked: (string | null | undefined)[] = [];
    for (const isFavorite of [true, false]) {
      find(".more", row(5)).click();
      await fixture.whenStable();
      const item: HTMLButtonElement | undefined = menuItems().find(t => t.textContent?.includes("Show on the new tab page"));
      checked.push(item?.getAttribute("aria-checked"));
      item?.click();
      await vi.waitFor(() => expect(pages.bookmarks.tree().find(5)?.isFavorite).toBe(isFavorite));
      await vi.waitFor(() => expect(focused()).toBe("5"));
    }

    const edit: JsonObject = { id: 5, name: "News", url: "https://news.example/", folder: null };
    expect([checked, runtime.changes()]).toEqual([["false", "true"], [{ ...edit, isFavorite: true, known: { ...edit, isFavorite: false } }, { ...edit, isFavorite: false, known: { ...edit, isFavorite: true } }]]);
  });

  it("copies a page's address and says so, also when it couldn't", async () => {
    await openAsync();
    const clipboard: ClipboardWriter = TestBed.inject(ClipboardWriter);
    const write = vi.spyOn(clipboard, "writeTextAsync").mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await chooseAsync(5, "Copy address");
    await chooseAsync(5, "Copy address");
    await vi.waitFor(() => expect(said).toEqual(["Address copied.", "The address wasn't copied."]));

    expect(write.mock.calls).toEqual([["https://news.example/"], ["https://news.example/"]]);
  });

  it("adds a folder at the top or in another, opens the folders around it and goes to it", async () => {
    await openAsync();
    await chooseAsync(1, "New folder inside");
    const dialog: HTMLElement = find("nol-browser-bookmark-dialog", document);
    await vi.waitFor(() => expect(document.activeElement).toBe(find(".nol-browser-bookmark-name", dialog)));
    const place: string | undefined = find(".nol-select-value", dialog).textContent?.trim();
    find<HTMLInputElement>(".nol-browser-bookmark-name", dialog).value = "Added";
    find(".nol-browser-bookmark-name", dialog).dispatchEvent(new Event("input"));
    await fixture.whenStable();
    find(".nol-browser-bookmark-save", dialog).click();
    await vi.waitFor(() => expect(focused()).toBe("100"));
    const added: readonly string[] = shown();
    find(".add").click();
    await fixture.whenStable();

    expect([place, added, find("nol-browser-bookmark-dialog .nol-select-value", document).textContent?.trim()]).toEqual(["Home", ["Home", "-Garden", "-Tools", "-Added", "News", "other.example/a"], "Bookmarks"]);
  });

  it("edits a bookmark with F2 or from the menu, and changes nothing on Cancel", async () => {
    await openAsync();
    await pressAsync(5, "F2");
    const title: string | undefined = find("nol-browser-bookmark-dialog h2", document).textContent?.trim();
    find(".nol-browser-bookmark-cancel", document).click();
    await fixture.whenStable();
    await chooseAsync(1, "Edit");

    expect([title, find("nol-browser-bookmark-dialog h2", document).textContent?.trim(), runtime.changes()]).toEqual(["Edit bookmark", "Edit folder", []]);
  });

  it("moves a bookmark up and down in its folder with Alt and the arrows, keeps the focus on it and says so", async () => {
    await openAsync();
    await pressAsync(5, "ArrowUp", { altKey: true });
    await vi.waitFor(() => expect(shown()).toEqual(["News", "Home", "other.example/a"]));
    await vi.waitFor(() => expect(focused()).toBe("5"));
    const isTaken: readonly boolean[] = [await pressAsync(5, "ArrowUp", { altKey: true }), await pressAsync(5, "ArrowLeft", { altKey: true })];
    runtime.isRefusing = true;
    await pressAsync(5, "ArrowDown", { altKey: true });
    await vi.waitFor(() => expect(said.length).toBe(2));

    expect([isTaken, said, runtime.changes()]).toEqual([[true, false], ["Moved to Bookmarks.", "The bookmark wasn't moved."], [{ id: 5, folder: null, place: 0 }, { id: 5, folder: null, place: 1 }]]);
  });

  it("drags a bookmark beside another or into a folder, shows where it would go, goes to the closed folder that took it, and opens nothing at its release", async () => {
    await openAsync();
    const seen: readonly string[] = await dragAsync(5, 1, 0.5);
    await dropAsync(5);
    await vi.waitFor(() => expect(runtime.names).toEqual(["Home", "Home/Garden", "Home/Garden/Roses", "Home/Tools", "Home/News", ""]));
    await vi.waitFor(() => expect(focused()).toBe("1"));
    const before: readonly string[] = await dragAsync(6, 1, 0.1);
    await dropAsync(6);
    await vi.waitFor(() => expect(shown()).toEqual(["other.example/a", "Home"]));

    expect([seen, before, said, opened()]).toEqual([["Home into", "News moved"], ["Home before", "other.example/a moved"], ["Moved to Home.", "Moved to Bookmarks."], []]);
  });

  it("says so when the folder a bookmark is dragged into went meanwhile", async () => {
    await openAsync();
    await dragAsync(5, 1, 0.5);
    runtime.isRefusing = true;
    runtime.bookmarks = [new Bookmark(5, null, "News", "https://news.example/", false)];
    await pages.bookmarks.readAsync();
    await dropAsync(5);

    await vi.waitFor(() => expect(said).toEqual(["The bookmark wasn't moved."]));
  });

  it("drops below the last row at the end of the top, and nowhere on itself or after Escape", async () => {
    await openAsync();
    const itself: readonly string[] = await dragAsync(5, 5, 0.9);
    await dropAsync(5);
    await dragAsync(5, 1, 0.5);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await dropAsync(5);
    const refused: number = runtime.changes().length;
    const below: readonly string[] = await dragAsync(5, 6, 2);
    await dropAsync(5);
    await vi.waitFor(() => expect(shown()).toEqual(["Home", "other.example/a", "News"]));

    expect([itself, refused, below]).toEqual([["News moved"], 0, ["News moved", "other.example/a after"]]);
  });

  it("takes a press that hardly moves as a press, and drags with no other button, no finger and not in a search", async () => {
    await openAsync();
    const box: DOMRect = press(5);
    document.dispatchEvent(pointer("pointermove", box.left + 41, box.top + 13));
    await dropAsync(5);
    await vi.waitFor(() => expect(context.opened.length).toBe(1));
    row(5).dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, pointerType: "touch", button: 0, bubbles: true }));
    row(5).dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, pointerType: "mouse", button: 2, bubbles: true }));
    await searchAsync("news");
    press(5);
    document.dispatchEvent(pointer("pointermove", box.left + 90, box.top + 90));
    await fixture.whenStable();

    expect([host().querySelector(".moved"), runtime.changes()]).toEqual([null, []]);
  });

  it("drags nothing once the last row went meanwhile", async () => {
    await openAsync();
    press(5);
    runtime.bookmarks = [];
    await pages.bookmarks.readAsync();
    await fixture.whenStable();
    document.dispatchEvent(pointer("pointermove", 300, 300));
    document.dispatchEvent(pointer("pointerup", 300, 300));

    expect(runtime.changes()).toEqual([]);
  });

  it("searches pages in every folder, shows where they lie, moves none, and says when nothing is found", async () => {
    await openAsync();
    await searchAsync(" home ");
    const found: readonly unknown[] = [shown(), [...host().querySelectorAll(".path")].map(t => t.textContent)];
    await pressAsync(4, "ArrowUp", { altKey: true });
    await searchAsync("missing");

    expect([found, find(".state").textContent?.trim(), runtime.changes()]).toEqual([[["Roses", "Tools"], ["Home / Garden", "Home"]], "No bookmark holds “missing”.", []]);
  });

  it("shows 500 rows, and more on request", async () => {
    await openManyAsync();
    const first: number = shown().length;
    find(".further").click();
    await fixture.whenStable();

    expect([first, shown().length, host().querySelector(".further")]).toEqual([500, 501, null]);
  });

  it("shows more rows for a bookmark that moves below the last one shown, and goes to it", async () => {
    await openManyAsync();
    await pressAsync(1500, "ArrowDown", { altKey: true });
    await vi.waitFor(() => expect([focused(), shown().length]).toEqual(["1500", 501]));

    expect([shown().length, row(1500).previousElementSibling?.getAttribute("data-bookmark"), runtime.changes()]).toEqual([501, "1501", [{ id: 1500, folder: null, place: 500 }]]);
  });

  it("keeps a moved bookmark in view when its row holds the focus all along", async () => {
    await openManyAsync();
    host().style.height = "20rem";
    const area: HTMLElement = find(".content");
    row(1500).focus();
    row(1500).scrollIntoView({ block: "end" });
    const isAtEnd: boolean = Math.abs(row(1500).getBoundingClientRect().bottom - area.getBoundingClientRect().bottom) < 1;
    await pressAsync(1500, "ArrowDown", { altKey: true });
    await vi.waitFor(() => expect([focused(), shown().length]).toEqual(["1500", 501]));

    const [box, view] = [row(1500).getBoundingClientRect(), area.getBoundingClientRect()] as const;
    expect([isAtEnd, box.top >= view.top, box.bottom <= view.bottom + 1]).toEqual([true, true, true]);
  });

  it("shows more rows for a new folder below the last one shown, and goes to it", async () => {
    await openManyAsync();
    await addFolderAsync("Added");
    await vi.waitFor(() => expect(focused()).toBe("100"));

    expect([shown().length, shown().at(-1)]).toEqual([502, "Added"]);
  });

  it("leaves a search for a folder added meanwhile, and goes to it", async () => {
    await openAsync();
    await searchAsync("home");
    await addFolderAsync("Added");
    await vi.waitFor(() => expect(focused()).toBe("100"));

    expect([find<HTMLInputElement>("input").value, shown()]).toEqual(["", ["Home", "News", "other.example/a", "Added"]]);
  });

  it("stays in a search that still shows the edited page, and leaves it for one it no longer shows", async () => {
    await openAsync();
    await searchAsync("news");
    await renameAsync(5, "News of today");
    await vi.waitFor(() => expect([focused(), shown()]).toEqual(["5", ["News of today"]]));
    const kept: string = find<HTMLInputElement>("input").value;
    await searchAsync("today");
    await renameAsync(5, "Paper");
    await vi.waitFor(() => expect([focused(), shown()]).toEqual(["5", ["Home", "Paper", "other.example/a"]]));

    expect([kept, find<HTMLInputElement>("input").value]).toEqual(["news", ""]);
  });

  it("says when the bookmarks can't be read, and hands on a failed change", async () => {
    runtime.failure = new Error("gone");
    await pages.bookmarks.readAsync();
    await openAsync();
    const text: string | undefined = find(".state").textContent?.trim();
    runtime.failure = null;
    await pages.bookmarks.readAsync();
    await fixture.whenStable();
    runtime.failure = new Error("gone again");
    await pressAsync(5, "Delete");
    await vi.waitFor(() => expect(errors).toEqual([runtime.failure]));

    expect(text).toBe("The bookmarks couldn't be read. Start the app again.");
  });

  it("closes its dialog and takes no focus once it is gone", async () => {
    await openAsync();
    await pressAsync(5, "F2");
    const removed: Promise<unknown> = pressAsync(6, "Delete");
    fixture.destroy();
    await removed;
    await vi.waitFor(() => expect(runtime.changes()).toEqual([{ id: 6, inside: [] }]));

    expect(document.querySelector("nol-browser-bookmark-dialog")).toBeNull();
  });
});
