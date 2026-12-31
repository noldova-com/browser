/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { Bookmark, BookmarkTree, ClosedPage, KeptTabGroup } from "@noldova/browser.protocol";
import { AppearanceFixture, PointerFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";

import { NewPageComponent } from "../../../../src/app/components/new-page/new-page.component.ts";
import { KeptGroupEntry } from "../../../../src/app/models/kept-group-entry.ts";
import { NewPageEntry } from "../../../../src/app/models/new-page-entry.ts";
import { IconColorFixture } from "../../../fixtures/icon-color.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";

const ICON: string = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

describe("NewPageComponent", () => {
  let fixture: ComponentFixture<NewPageComponent>;
  let asked: string[];

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function buttons(kind: string): readonly HTMLButtonElement[] {
    return [...host().querySelectorAll<HTMLButtonElement>(kind)];
  }

  function button(kind: string, index: number): HTMLButtonElement {
    const found: HTMLButtonElement | undefined = buttons(kind).at(index);
    if (Object.isUndefined(found))
      throw new MissingPartError(`${kind} ${index}`);
    return found;
  }

  function stops(kind: string): readonly number[] {
    return buttons(kind).flatMap((t, index) => t.tabIndex === 0 ? [index] : []);
  }

  function focused(kind: string): number {
    return buttons(kind).findIndex(t => t === document.activeElement);
  }

  function favorites(count: number): readonly NewPageEntry[] {
    return NewPageEntry.favorites(new BookmarkTree(Array.from({ length: count }, (_, index) => new Bookmark(index + 1, null, `Page ${index}`, `https://f${index}.example/`, true))), new Map<string, string>([["f0.example", ICON]]));
  }

  function closed(count: number): readonly NewPageEntry[] {
    return NewPageEntry.closed(Array.from({ length: count }, (_, index) => new ClosedPage(`closed-${index}`, `https://c${index}.example/`, `Closed ${index}`, index === 0 ? ICON : null)), new Map<string, string>());
  }

  async function press(key: string, options: KeyboardEventInit = {}): Promise<boolean> {
    const event: KeyboardEvent = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
    document.activeElement?.dispatchEvent(event);
    await fixture.whenStable();
    return event.defaultPrevented;
  }

  async function showAsync(favoriteCount: number, closedCount: number): Promise<void> {
    fixture.componentRef.setInput("favorites", favorites(favoriteCount));
    fixture.componentRef.setInput("closed", closed(closedCount));
    fixture.autoDetectChanges();
    await fixture.whenStable();
  }

  beforeEach(() => {
    AppearanceFixture.apply();
    asked = [];
    fixture = TestBed.createComponent(NewPageComponent);
    fixture.componentRef.setInput("groups", []);
    fixture.componentRef.setInput("restorable", new Set(["1"]));
    fixture.componentRef.setInput("deleteGroup", (id: string) => {
      asked.push(`delete ${id}`);
      return Promise.resolve();
    });
    fixture.componentRef.setInput("restoreGroup", (id: string) => {
      asked.push(`restore ${id}`);
      return Promise.resolve();
    });
    host().style.width = `${AppearanceFixture.toPixels(26)}px`;
    fixture.componentInstance.opened.subscribe(t => asked.push(`open ${t.name}`));
    fixture.componentInstance.openedBehind.subscribe(t => asked.push(`behind ${t.name}`));
    fixture.componentInstance.reopened.subscribe(t => asked.push(`reopen ${t.key}`));
    fixture.componentInstance.groupOpened.subscribe(t => asked.push(`group ${t}`));
    fixture.componentInstance.groupPageOpened.subscribe(t => asked.push(`page ${t}`));
  });

  afterEach(() => {
    fixture.destroy();
    AppearanceFixture.reset();
  });

  it("names each section and shows only those with something in them, with icons that are pictures or a globe", async () => {
    await showAsync(2, 2);
    const names: readonly (string | null | undefined)[] = [...host().querySelectorAll("section")].map(t => document.getElementById(t.getAttribute("aria-labelledby") ?? "")?.textContent?.trim());
    const icons: readonly boolean[] = [...buttons(".tile"), ...buttons(".row")].map(t => !Object.isNull(t.querySelector("img")));
    const host1: string | undefined = button(".row", 1).querySelector(".host")?.textContent?.trim();
    await showAsync(0, 1);
    const onlyClosed: readonly number[] = [buttons(".tile").length, buttons(".row").length, host().querySelectorAll("section h2").length];
    await showAsync(1, 0);

    expect([names, icons, host1, onlyClosed, buttons(".tile").length, buttons(".row").length, host().querySelectorAll("section h2").length])
      .toEqual([["Favorites", "Recently closed"], [true, false, true, false], "c1.example", [0, 1, 1], 1, 0, 1]);
  });

  it("stands the closed groups beside the closed tabs, with their headings and first rows on one line, and above them over the full width in a narrow tab", async () => {
    fixture.componentRef.setInput("groups", [new KeptGroupEntry(new KeptTabGroup("1", "Garden", "Green", [], 5), new Map<string, string>())]);
    host().style.width = `${AppearanceFixture.toPixels(56)}px`;
    await showAsync(0, 2);
    const groups: HTMLElement | null = host().querySelector<HTMLElement>("nol-browser-closed-groups");
    const tabs: HTMLElement | null = host().querySelector<HTMLElement>("section");
    if (Object.isNull(groups) || Object.isNull(tabs))
      throw new MissingPartError("list");
    const middleOf = (element: Element | null): number => {
      const box: DOMRect | undefined = element?.getBoundingClientRect();
      return Object.isUndefined(box) ? Number.NaN : box.top + box.height / 2;
    };
    const lines: readonly number[] = ["h2", ".look, .row"].map(t => Math.round(middleOf(groups.querySelector(t)) - middleOf(tabs.querySelector(t))));
    const isBeside: boolean = tabs.getBoundingClientRect().left >= groups.getBoundingClientRect().right;
    host().style.width = `${AppearanceFixture.toPixels(26)}px`;
    await fixture.whenStable();

    expect([lines, isBeside, tabs.getBoundingClientRect().top > groups.getBoundingClientRect().bottom, tabs.offsetWidth, groups.offsetWidth]).toEqual([[0, 0], true, true, groups.offsetWidth, host().offsetWidth - AppearanceFixture.toPixels(1)]);
  });

  it("passes on what the person does with a closed group", async () => {
    const page: ClosedPage = new ClosedPage("a", "https://a.example/", "Apples", null);
    fixture.componentRef.setInput("groups", [new KeptGroupEntry(new KeptTabGroup("1", "Garden", "Green", [page], 5), new Map<string, string>())]);
    await showAsync(0, 0);
    for (const kind of [".look", ".page", ".acts button", ".bin", ".deleted button"]) {
      button(kind, 0).click();
      await fixture.whenStable();
    }

    expect(asked).toEqual(["page a", "group 1", "delete 1", "restore 1"]);
  });

  it("draws the globe of a page without a picture in the kit's icon color", async () => {
    await showAsync(2, 2);
    const icons: readonly HTMLElement[] = [...host().querySelectorAll<HTMLElement>("span.image")];

    expect(icons).toHaveLength(2);
    await PointerFixture.hoverAsync(button(".row", 1));
    await IconColorFixture.expectKitColorAsync(...icons);
  });

  it("draws the globe in the kit's icon size in both lists of a narrow tab, and larger in a wide tab's tile", async () => {
    await showAsync(2, 2);
    const [tile, row]: readonly HTMLElement[] = [...host().querySelectorAll<HTMLElement>(".tile span.image, .row span.image")];
    if (Object.isUndefined(tile) || Object.isUndefined(row))
      throw new MissingPartError("span.image");
    const wide: readonly string[] = [getComputedStyle(tile).width, getComputedStyle(tile).fontSize];
    IconColorFixture.expectKitSize(row);
    host().style.width = `${AppearanceFixture.toPixels(12)}px`;

    IconColorFixture.expectKitSize(tile, row);
    expect(wide).toEqual([`${AppearanceFixture.toPixels(1.5)}px`, `${AppearanceFixture.toPixels(1.5)}px`]);
  });

  it("starts the headings, the favorites' icons and names, the closed groups' quiet line and the closed tabs' icons at one edge", async () => {
    await showAsync(2, 2);
    const edges: readonly number[] = [...[...host().querySelectorAll("section h2, .top, .none")].map(t => t.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(t).paddingInlineStart)),
      ...[button(".tile", 0).querySelector(".image"), button(".tile", 0).querySelector(".name"), button(".row", 0).querySelector(".image")].map(t => t?.getBoundingClientRect().left ?? Number.NaN)];

    expect(new Set(edges.map(t => Math.round(t * 10))).size, edges.join(" ")).toBe(1);
  });

  it("shows the favorites as rows like the closed tabs where two tiles don't fit side by side, and as tiles else, and the closed tabs' hosts only beside tiles", async () => {
    await showAsync(3, 1);
    const kinds: string[] = [];
    const strays: string[] = [];
    for (let width: number = 10; width <= 20; width += 0.25) {
      host().style.width = `${AppearanceFixture.toPixels(width)}px`;
      const [first, second]: readonly HTMLButtonElement[] = buttons(".tile");
      const isRow: boolean = first?.offsetHeight === button(".row", 0).offsetHeight;
      const isBeside: boolean = first?.offsetTop === second?.offsetTop;
      const hasHost: boolean = button(".row", 0).querySelector<HTMLElement>(".host")?.checkVisibility() ?? false;
      kinds.push(isRow ? "rows" : "tiles");
      if (isRow === isBeside || isRow === hasHost)
        strays.push(`${width}rem: row ${isRow}, beside ${isBeside}, host ${hasHost}`);
    }

    expect([strays, kinds.at(0), kinds.at(-1), kinds.filter((t, index) => index > 0 && t !== kinds[index - 1])]).toEqual([[], "rows", "tiles", ["tiles"]]);
  });

  it("gives a long name the full width of its row in a narrow tab, in both lists", async () => {
    host().style.width = `${AppearanceFixture.toPixels(12)}px`;
    const long: string = "A long name that goes on until it no longer fits".repeat(3);
    fixture.componentRef.setInput("favorites", NewPageEntry.favorites(new BookmarkTree([new Bookmark(1, null, long, "https://f.example/", true)]), new Map<string, string>()));
    fixture.componentRef.setInput("closed", NewPageEntry.closed([new ClosedPage("closed", "https://c.example/", long, null)], new Map<string, string>()));
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const gaps: readonly number[] = [button(".tile", 0), button(".row", 0)].map(t => {
      const end: number = t.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(t).paddingInlineEnd);
      return Math.round(end - (t.querySelector(".name")?.getBoundingClientRect().right ?? Number.NaN));
    });

    expect(gaps).toEqual([0, 0]);
  });

  it("shows no second address beside a closed tab without a name", async () => {
    fixture.componentRef.setInput("favorites", []);
    fixture.componentRef.setInput("closed", NewPageEntry.closed([new ClosedPage("closed", "https://c.example/a", "", null)], new Map<string, string>()));
    fixture.autoDetectChanges();
    await fixture.whenStable();

    expect([button(".row", 0).querySelector(".name")?.textContent, button(".row", 0).querySelector(".host")]).toEqual(["c.example/a", null]);
  });

  it("tells two closed tabs with the same name apart in every width, also under a long host, and keeps the name in sight", async () => {
    const site: string = `https://${"long-name-of-a-site.".repeat(4)}example`;
    fixture.componentRef.setInput("favorites", []);
    fixture.componentRef.setInput("closed", NewPageEntry.closed([new ClosedPage("one", `${site}/home`, "Home", null), new ClosedPage("two", `${site}/explore`, "Home", null),
      new ClosedPage("three", `${site}/last?q=${"a".repeat(300)}`, "Home", null)], new Map<string, string>()));
    fixture.autoDetectChanges();
    const shown: string[] = [];
    for (const width of [10, 14, 26, 46]) {
      host().style.width = `${AppearanceFixture.toPixels(width)}px`;
      await fixture.whenStable();
      const rows: readonly string[] = buttons(".row").map(t => {
        const part: HTMLElement | null = t.querySelector<HTMLElement>(".part");
        const isWhole: boolean = !Object.isNull(part) && part.scrollWidth <= part.clientWidth;
        const hasHost: boolean = t.querySelector<HTMLElement>(".host")?.checkVisibility() ?? false;
        return `${part?.textContent?.slice(0, 8)} ${isWhole} ${hasHost} ${t.scrollWidth <= t.clientWidth} ${(t.querySelector<HTMLElement>(".name")?.offsetWidth ?? 0) > 20}`;
      });
      shown.push(rows.join(", "));
    }
    const rowsOf = (hasHost: boolean): string => `/home true ${hasHost} true true, /explore true ${hasHost} true true, /last true ${hasHost} true true`;

    expect(shown).toEqual([rowsOf(false), rowsOf(false), rowsOf(true), rowsOf(true)]);
  });

  it("gives a closed tab's name its room first and the address what is left, and shows no address where too little is left", async () => {
    const names: readonly string[] = ["Your cart", "Plans and pricing - Example Docs", "A long name that goes on until it no longer fits ".repeat(4).trim()];
    fixture.componentRef.setInput("favorites", []);
    fixture.componentRef.setInput("closed", NewPageEntry.closed([...names.map((t, index) => new ClosedPage(`${index}`, `https://a-long-name-of-a-site-${index}.example/page`, t, null)),
      ...["one", "two"].map(t => new ClosedPage(t, `https://alike.example/${t}`, "Plans and pricing - Example", null))], new Map<string, string>()));
    fixture.autoDetectChanges();
    const strays: string[] = [];
    const seen: Set<string> = new Set<string>();
    for (let width: number = 10; width <= 46; width += 0.5) {
      host().style.width = `${AppearanceFixture.toPixels(width)}px`;
      await fixture.whenStable();
      for (const [index, row] of buttons(".row").entries()) {
        const [name, place] = [row.querySelector<HTMLElement>(".name"), row.querySelector<HTMLElement>(".place")];
        if (Object.isNull(name) || Object.isNull(place))
          throw new MissingPartError(`.row ${index}`);
        const [line, title, address] = [row, name, place].map(t => t.getBoundingClientRect());
        const end: number = (line?.right ?? Number.NaN) - Number.parseFloat(getComputedStyle(row).paddingInlineEnd);
        const left: number = end - (title?.right ?? Number.NaN) - Number.parseFloat(getComputedStyle(name.parentElement ?? name).columnGap);
        const isAllowed: boolean = place.checkVisibility();
        const isShown: boolean = isAllowed && (address?.top ?? Number.NaN) < (line?.bottom ?? Number.NaN) - 1;
        const isCut: boolean = name.scrollWidth > name.clientWidth;
        const hasRoom: boolean = left >= AppearanceFixture.toPixels(4);
        const isRight: boolean = isShown === (isAllowed && hasRoom) && (!isShown || !isCut && Math.abs((address?.right ?? Number.NaN) - end) < 1) && (!isCut || Math.abs((title?.right ?? Number.NaN) - end) < 1)
          && Math.abs((title?.height ?? Number.NaN) - (line?.height ?? Number.NaN)) < 1 && line?.height === AppearanceFixture.toPixels(1.5) && row.scrollWidth <= row.clientWidth;
        seen.add(`${index} ${isShown}`);
        if (!isRight)
          strays.push(`${width}rem, row ${index}: shown ${isShown}, cut ${isCut}, left ${left}`);
      }
    }

    expect(strays).toEqual([]);
    expect([...seen].toSorted()).toEqual(["0 false", "0 true", "1 false", "1 true", "2 false", "3 false", "3 true", "4 false", "4 true"]);
  });

  it("cuts a long part at its end", async () => {
    fixture.componentRef.setInput("favorites", []);
    fixture.componentRef.setInput("closed", NewPageEntry.closed(["1", "2"].map(t => new ClosedPage(t, `https://x.example/?q=${t}${"a".repeat(300)}`, "Home", null)), new Map<string, string>()));
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const cuts: readonly boolean[] = buttons(".row").map(t => {
      const part: HTMLElement | null = t.querySelector<HTMLElement>(".part");
      return !Object.isNull(part) && part.scrollWidth > part.clientWidth && getComputedStyle(part).textOverflow === "ellipsis" && t.scrollWidth <= t.clientWidth;
    });

    expect(cuts).toEqual([true, true]);
  });

  it("moves through the favorites row by row in a narrow tab", async () => {
    host().style.width = `${AppearanceFixture.toPixels(12)}px`;
    await showAsync(3, 0);
    const reached: number[] = [];
    button(".tile", 0).focus();
    for (const key of ["ArrowDown", "ArrowDown", "ArrowUp", "End", "Home"]) {
      await press(key);
      reached.push(focused(".tile"));
    }

    expect(reached).toEqual([1, 2, 1, 2, 0]);
  });

  it("opens a favorite here, or behind with Ctrl, Cmd or the middle button, which doesn't scroll, and a closed tab again", async () => {
    await showAsync(2, 2);
    button(".tile", 1).click();
    for (const init of [{ ctrlKey: true }, { metaKey: true }])
      button(".tile", 0).dispatchEvent(new MouseEvent("click", { bubbles: true, ...init }));
    const middle: MouseEvent = new MouseEvent("mousedown", { button: 1, bubbles: true, cancelable: true });
    const right: MouseEvent = new MouseEvent("mousedown", { button: 2, bubbles: true, cancelable: true });
    for (const event of [middle, right, new MouseEvent("auxclick", { button: 1, bubbles: true }), new MouseEvent("auxclick", { button: 2, bubbles: true })])
      button(".tile", 1).dispatchEvent(event);
    button(".row", 1).click();

    expect([asked, middle.defaultPrevented, right.defaultPrevented]).toEqual([["open Page 1", "behind Page 0", "behind Page 0", "behind Page 1", "reopen closed-1"], true, false]);
  });

  it("is one Tab stop for each section, at the entry the focus was on last, or the first once that is gone", async () => {
    await showAsync(3, 3);
    const first: readonly (readonly number[])[] = [stops(".tile"), stops(".row")];
    button(".tile", 2).focus();
    await fixture.whenStable();
    await userEvent.tab();
    const inRows: number = focused(".row");
    button(".row", 1).focus();
    await fixture.whenStable();
    const moved: readonly (readonly number[])[] = [stops(".tile"), stops(".row")];
    await userEvent.tab({ shift: true });
    const back: number = focused(".tile");
    await showAsync(2, 1);

    expect([first, inRows, moved, back, stops(".tile"), stops(".row")]).toEqual([[[0], [0]], 0, [[2], [1]], 2, [0], [0]]);
  });

  it("moves through the favorites by tile and by line, and through the closed tabs by row, and stays at the ends", async () => {
    await showAsync(6, 3);
    const columns: number = buttons(".tile").filter(t => t.offsetTop === button(".tile", 0).offsetTop).length;
    const tiles: number[] = [];
    button(".tile", 0).focus();
    for (const key of ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", "End", "ArrowRight", "Home"]) {
      await press(key);
      tiles.push(focused(".tile"));
    }
    const rows: number[] = [];
    button(".row", 0).focus();
    for (const key of ["ArrowUp", "ArrowDown", "End", "ArrowDown", "Home"]) {
      await press(key);
      rows.push(focused(".row"));
    }

    expect([columns > 1 && columns < 5, tiles, rows]).toEqual([true, [0, 1, 1 + columns, 1, 5, 5, 0], [0, 1, 2, 2, 0]]);
  });

  it("takes only the keys that move, and none with a modifier", async () => {
    await showAsync(3, 0);
    button(".tile", 0).focus();
    const taken: boolean[] = [await press("Enter"), await press("a")];
    for (const init of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }])
      taken.push(await press("ArrowRight", init));

    expect([taken, focused(".tile"), await press("ArrowRight")]).toEqual([[false, false, false, false, false, false], 0, true]);
  });
});
