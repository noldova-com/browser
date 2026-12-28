/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ErrorHandler } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BrowserMethods } from "@noldova/browser.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { FakeTimeFormats } from "@noldova/desktop.window/testing";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HistoryComponent } from "../../../../src/app/components/history/history.component.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { Resources } from "../../../../src/resources.ts";
import { IconColorFixture } from "../../../fixtures/icon-color.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

const ICON: string = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

function visitOf(id: number, url: string, title: string, daysAgo: number): JsonObject {
  const now: Date = new Date();
  return { id, url, title, visitedAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime() };
}

describe("HistoryComponent", () => {
  let context: WindowContext;
  let pages: Pages;
  let kept: readonly JsonObject[];
  let hasMore: boolean;
  let errors: unknown[];
  let fixture: ComponentFixture<HistoryComponent>;

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function find<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = host()): T {
    const found: T | null = root.querySelector<T>(selector);
    if (Object.isNull(found))
      throw new MissingPartError(selector);
    return found;
  }

  function row(id: number): HTMLButtonElement {
    return find<HTMLButtonElement>(`[data-visit="${id}"]`);
  }

  function removeButton(id: number): HTMLButtonElement {
    return find<HTMLButtonElement>(".remove", row(id).parentElement ?? host());
  }

  function shown(): string[] {
    return [...host().querySelectorAll(".open")].map(t => t.getAttribute("data-visit") ?? "");
  }

  function requestsOf(method: string): JsonValue[] {
    return context.requests.filter(t => t.method === method).map(t => t.parameters);
  }

  function pressKey(id: number, key: string): KeyboardEvent {
    const event: KeyboardEvent = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    row(id).dispatchEvent(event);
    return event;
  }

  async function chooseAsync(id: number, label: string): Promise<void> {
    const box: DOMRect = row(id).getBoundingClientRect();
    row(id).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: box.left + 4, clientY: box.top + 4, button: 2 }));
    await fixture.whenStable();
    const item: HTMLButtonElement | undefined = [...document.querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")].find(t => t.textContent?.includes(label));
    if (Object.isUndefined(item))
      throw new MissingPartError(label);
    item.click();
    await fixture.whenStable();
  }

  async function openAsync(): Promise<void> {
    fixture = TestBed.createComponent(HistoryComponent);
    fixture.componentRef.setInput("instance", "history");
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(host().querySelector(".open") ?? host().querySelector(".state")?.textContent?.trim()).toBeTruthy());
    await fixture.whenStable();
  }

  beforeEach(() => {
    context = new WindowContext();
    context.answer("runCommandAsync", () => Promise.resolve(null));
    errors = [];
    hasMore = false;
    kept = [visitOf(1, "https://garden.example/roses", "Roses", 0), visitOf(2, "https://garden.example/", "", 0), visitOf(3, "https://other.example/a", "Other", 1), visitOf(4, "https://old.example/", "Old", 3)];
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => {
      if (method === BrowserMethods.allowTypedAddress)
        return Promise.resolve({ kind: "Allowed", origin: "https://garden.example" });
      if (method !== BrowserMethods.readHistory)
        return declared(method, parameters);
      const { text } = parameters as { text: string };
      return Promise.resolve({ visits: kept.filter(t => String(t["title"]).toLowerCase().includes(text.trim())), icons: [{ host: "garden.example", image: ICON }], hasMore });
    };
    pages = new Pages(context);
    TestBed.configureTestingModule({ providers: [new FakeTimeFormats().provider, { provide: WindowPartTokens.context, useValue: context }, { provide: ErrorHandler, useValue: { handleError: (t: unknown) => errors.push(t) } }] });
  });

  afterEach(() => {
    fixture.destroy();
    pages.close();
  });

  it("shows the days with their pages: icon, title or address, host and time", async () => {
    await openAsync();

    expect([...host().querySelectorAll(".day")].map(t => [t.querySelector("h2")?.textContent, t.querySelectorAll(".row").length])).toEqual([["Today", 2], ["Yesterday", 1], [expect.stringMatching(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/u), 1]]);
    expect([...host().querySelectorAll(".title")].map(t => t.textContent)).toEqual(["Roses", "garden.example", "Other", "Old"]);
    expect([find(".host", row(1)).textContent, find<HTMLImageElement>("img", row(1)).getAttribute("src"), row(3).querySelector("img"), find(".time", row(1)).textContent])
      .toEqual(["garden.example", ICON, null, "12:00 AM"]);
    expect([row(1).getBoundingClientRect().height, removeButton(1).getAttribute("aria-label")]).toEqual([24, "Remove Roses from history"]);
  });

  it("draws the globe of a page without a picture in the kit's icon color and size", async () => {
    await openAsync();

    await IconColorFixture.expectKitColorAsync(find("span.image", row(3)));
    IconColorFixture.expectKitSize(find("span.image", row(3)));
  });

  it("shares one left and one right edge between the search and the rows, and another between the day's name and the icons", async () => {
    await openAsync();
    const heading: Range = document.createRange();
    heading.selectNodeContents(find("h2"));
    const [field, clear, background, icon, name] = [find(".search"), find(".clear"), find(".row"), find("img", row(1)), heading].map(t => t.getBoundingClientRect());

    expect([field?.left, clear?.right]).toEqual([background?.left, background?.right]);
    expect(name?.left).toBeCloseTo(icon?.left ?? 0, 1);
  });

  it("cuts a long address in its tooltip", async () => {
    await openAsync();
    const address: string = `https://garden.example/${"r".repeat(400)}`;

    expect([address.slice(0, 300), address].map(t => Resources.formatTooltipAddress(t))).toEqual([address.slice(0, 300), `${address.slice(0, 300)}…`]);
  });

  it("opens a page in a new tab of the person's own, and behind for the middle button, Ctrl and Cmd", async () => {
    await openAsync();

    row(1).click();
    row(1).dispatchEvent(new MouseEvent("click", { ctrlKey: true }));
    row(1).dispatchEvent(new MouseEvent("click", { metaKey: true }));
    row(1).dispatchEvent(new MouseEvent("auxclick", { button: 1 }));
    row(1).dispatchEvent(new MouseEvent("auxclick", { button: 2 }));
    await vi.waitFor(() => expect(context.opened).toHaveLength(4));
    const scrolls: readonly boolean[] = [1, 0].map(button => row(1).dispatchEvent(new MouseEvent("mousedown", { button, cancelable: true })));

    expect(context.opened.map(t => [t.name, t.title, t.activate])).toEqual([["browser.page", "https://garden.example/roses", undefined], ...Array.from({ length: 3 }, () => ["browser.page", "https://garden.example/roses", false])]);
    expect([requestsOf(BrowserMethods.allowTypedAddress)[0], scrolls]).toEqual([{ profileKey: "links", url: "https://garden.example/roses" }, [false, true]]);
  });

  it("opens a page on this computer or its network as the person's own choice, in an app that is a browser itself", async () => {
    context.answer("isBrowserApp", true);
    kept = [visitOf(1, "http://192.168.1.20/", "Router", 0)];
    await openAsync();

    row(1).click();
    await vi.waitFor(() => expect(context.opened).toHaveLength(1));

    expect(requestsOf(BrowserMethods.allowTypedAddress)).toEqual([{ profileKey: "links", url: "http://192.168.1.20/", opensLocal: true }]);
  });

  it("is one Tab stop that the arrow keys, Home and End move, and leaves other keys", async () => {
    await openAsync();
    const stops = (): string[] => [...host().querySelectorAll<HTMLElement>(".open")].filter(t => t.tabIndex === 0).map(t => t.getAttribute("data-visit") ?? "");
    const seen: string[][] = [stops()];
    row(1).focus();
    for (const [from, key] of [[1, "ArrowDown"], [2, "End"], [4, "ArrowDown"], [4, "ArrowUp"], [3, "Home"], [1, "ArrowUp"]] as const) {
      pressKey(from, key);
      await fixture.whenStable();
      seen.push([...stops(), document.activeElement?.getAttribute("data-visit") ?? ""]);
    }

    expect(seen).toEqual([["1"], ["2", "2"], ["4", "4"], ["4", "4"], ["3", "3"], ["1", "1"], ["1", "1"]]);
    expect([pressKey(1, "a").defaultPrevented, pressKey(1, "ArrowDown").defaultPrevented]).toEqual([false, true]);
  });

  it("removes a page with its button or the Delete key, and the focus goes to the one beside it, or to the search field", async () => {
    await openAsync();
    removeButton(1).focus();
    removeButton(1).click();
    kept = kept.slice(1);
    await vi.waitFor(() => expect(document.activeElement).toBe(row(2)));
    row(4).focus();
    pressKey(4, "Delete");
    kept = kept.slice(0, 2);
    await vi.waitFor(() => expect(document.activeElement).toBe(row(3)));
    kept = [];
    pressKey(3, "Backspace");
    await vi.waitFor(() => expect(document.activeElement).toBe(row(2)));
    pressKey(2, "Delete");
    await vi.waitFor(() => expect(document.activeElement).toBe(find("input")));

    expect([requestsOf(BrowserMethods.removeVisit), shown(), find(".state").textContent?.trim()])
      .toEqual([[{ id: 1 }, { id: 4 }, { id: 3 }, { id: 2 }], [], "Pages you visit in tabs of your own appear here. Pages a teammate opens don't."]);
  });

  it("says without a word on teammates where an empty history's pages come from in an app that is a browser itself", async () => {
    context.answer("isBrowserApp", true);
    kept = [];
    await openAsync();

    expect(find(".state").textContent?.trim()).toBe("Pages you visit appear here.");
  });

  it("opens a page, copies its address and removes its whole site from the row's menu", async () => {
    await openAsync();
    const write = vi.spyOn(TestBed.inject(ClipboardWriter), "writeTextAsync").mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await chooseAsync(1, "Open in a new tab");
    await chooseAsync(1, "Copy address");
    await chooseAsync(1, "Copy address");
    kept = kept.slice(2);
    await chooseAsync(1, "Remove everything from garden.example");

    await vi.waitFor(() => expect(shown()).toEqual(["3", "4"]));
    expect([context.opened.length, write.mock.calls, requestsOf(BrowserMethods.removeSiteVisits)]).toEqual([1, [["https://garden.example/roses"], ["https://garden.example/roses"]], [{ host: "garden.example" }]]);
  });

  it("asks before it clears the history, and clears nothing on Cancel", async () => {
    await openAsync();
    const askAsync = async (answer: string): Promise<string | undefined> => {
      find(".clear").click();
      const dialog: HTMLElement = await vi.waitFor(() => find("nol-browser-clear-data-dialog", document));
      await fixture.whenStable();
      const text: string | undefined = dialog.textContent?.replace(/\s+/gu, " ").trim();
      find(`button.nol-browser-clear-data-${answer}`, dialog).click();
      await vi.waitFor(() => expect(document.querySelector("nol-browser-clear-data-dialog")).toBeNull());
      return text;
    };

    const text: string | undefined = await askAsync("cancel");
    const before: number = requestsOf(BrowserMethods.clearHistory).length;
    kept = [];
    await askAsync("clear");
    await vi.waitFor(() => expect(shown()).toEqual([]));

    expect([before, requestsOf(BrowserMethods.clearHistory)]).toEqual([0, [null]]);
    expect(text).toContain("Clear history?");
    expect(text).toContain("The address field stops suggesting their sites");
  });

  it.each([
    [true, true, [], 0],
    [false, true, [{ profileKey: "links", part: "History", since: null }], 0],
    [false, false, [], 1]
  ])("has a notification say that the history wasn't cleared only when the clearing failed after the page closed: cleared %s, closed %s", async (isCleared, isClosed, said, handled) => {
    await openAsync();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    const answered: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.clearHistory ? answered.promise : declared(method, parameters);
    find(".clear").click();
    const dialog: HTMLElement = await vi.waitFor(() => find("nol-browser-clear-data-dialog", document));
    await fixture.whenStable();
    find("button.nol-browser-clear-data-clear", dialog).click();
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.clearHistory)).toEqual([null]));
    if (isClosed)
      fixture.destroy();
    if (isCleared)
      answered.resolve(null);
    else
      answered.reject(new Error("The disk is full."));
    await vi.waitFor(() => expect([requestsOf(BrowserMethods.sayNotCleared), errors.length]).toEqual([said, handled]));
    await new Promise(resolve => requestAnimationFrame(resolve));

    expect([requestsOf(BrowserMethods.sayNotCleared), errors.length]).toEqual([said, handled]);
  });

  it("closes its question with the page", async () => {
    await openAsync();
    find(".clear").click();
    await vi.waitFor(() => find("nol-browser-clear-data-dialog", document));

    fixture.destroy();

    await vi.waitFor(() => expect(document.querySelector("nol-browser-clear-data-dialog")).toBeNull());
  });

  it("searches, says when nothing is found, and shows more on request", async () => {
    hasMore = true;
    await openAsync();
    const reads: number = requestsOf(BrowserMethods.readHistory).length;
    find(".more").click();
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.readHistory).length).toBeGreaterThan(reads));
    hasMore = false;
    const field: HTMLInputElement = find<HTMLInputElement>("input");
    field.value = "nowhere";
    field.dispatchEvent(new Event("input"));

    await vi.waitFor(() => expect(find(".state").textContent?.trim()).toBe("No page in the history holds “nowhere”."));
    expect([host().querySelector(".more"), requestsOf(BrowserMethods.readHistory).at(-1)]).toEqual([null, { text: "nowhere", before: null }]);
  });

  it("says that saving is off, with a way to the setting", async () => {
    context.settings.set("browser.saveHistory", false);
    await openAsync();

    find(".settings").click();

    expect(find(".off p").textContent).toBe("Saving is off, so pages you visit now aren't added.");
    expect(context.callsOf("runCommandAsync")).toEqual([["desktop.openSettings", { page: "Browser" }]]);
  });

  it("says that the history couldn't be read, and hands a removal that failed to the error handler", async () => {
    await openAsync();
    const failure: Error = new Error("The history is closed.");
    context.answerRequest = () => Promise.reject(failure);
    pressKey(1, "Delete");
    find<HTMLInputElement>("input").dispatchEvent(new Event("input"));

    await vi.waitFor(() => expect([errors, find(".state").textContent?.trim()]).toEqual([[failure], "The history couldn't be read. Start the app again, or clear the history."]));
    expect(shown()).toEqual(["1", "2", "3", "4"]);
  });

  it("leaves the focus alone when it's elsewhere, or when the page closed before the removal ended", async () => {
    await openAsync();
    const field: HTMLInputElement = find<HTMLInputElement>("input");
    field.focus();
    removeButton(1).click();
    await vi.waitFor(() => expect(shown()).not.toContain("1"));
    await fixture.whenStable();
    const focused: Element | null = document.activeElement;
    const { promise, resolve } = Promise.withResolvers<JsonValue>();
    context.answerRequest = () => promise;
    removeButton(2).click();
    fixture.destroy();
    resolve(null);
    await promise;

    expect([focused === field, errors]).toEqual([true, []]);
  });
});
