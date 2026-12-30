/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { ClosedPage, KeptTabGroup } from "@noldova/browser.protocol";
import { AppearanceFixture, PointerFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { ClosedGroupsComponent } from "../../../../src/app/components/closed-groups/closed-groups.component.ts";
import { KeptGroupEntry } from "../../../../src/app/models/kept-group-entry.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";

const ICON: string = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

describe("ClosedGroupsComponent", () => {
  let fixture: ComponentFixture<ClosedGroupsComponent>;
  let asked: string[];
  let answer: Promise<boolean>;
  let listed: readonly KeptGroupEntry[];
  let taken: readonly KeptGroupEntry[];
  let changes: Promise<void>[];

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function all(selector: string): readonly HTMLElement[] {
    return [...host().querySelectorAll<HTMLElement>(selector)];
  }

  function find(selector: string, index: number = 0): HTMLElement {
    const found: HTMLElement | undefined = all(selector).at(index);
    if (Object.isUndefined(found))
      throw new MissingPartError(`${selector} ${index}`);
    return found;
  }

  function texts(selector: string): readonly (string | undefined)[] {
    return all(selector).map(t => t.textContent?.trim());
  }

  function focused(): string | undefined {
    return document.activeElement instanceof HTMLElement ? document.activeElement.dataset["key"] : undefined;
  }

  // Groups named by their ids, the first one closed last, with the pages named.
  function groupsOf(groups: Readonly<Record<string, readonly string[]>>): readonly KeptGroupEntry[] {
    const now: number = Date.now();
    return Object.entries(groups).map(([name, pages], index) => new KeptGroupEntry(new KeptTabGroup(name, name, "Blue",
      pages.map((t, at) => new ClosedPage(`${name}/${t}`, `https://example.com/${t}`, t, at === 0 ? ICON : null)), now - index), new Map<string, string>()));
  }

  // What the runtime part has, the groups and the deleted ones that can come back.
  function list(groups: readonly KeptGroupEntry[], deleted: readonly KeptGroupEntry[]): void {
    listed = groups;
    taken = deleted;
    fixture.componentRef.setInput("groups", groups);
    fixture.componentRef.setInput("restorable", new Set(deleted.map(t => t.id)));
  }

  function change(kind: string, id: string): Promise<void> {
    const changing: Promise<void> = changeAsync(kind, id);
    changes.push(changing);
    return changing;
  }

  async function changeAsync(kind: string, id: string): Promise<void> {
    asked.push(`${kind} ${id}`);
    const isDone: boolean = await answer;
    if (isDone && kind === "delete")
      list(listed.filter(t => t.id !== id), [...listed.filter(t => t.id === id), ...taken]);
    else if (isDone)
      list([...listed, ...taken.filter(t => t.id === id)].sort((a, b) => b.keptAt - a.keptAt), taken.filter(t => t.id !== id));
  }

  async function showAsync(groups: readonly KeptGroupEntry[]): Promise<void> {
    list(groups, []);
    fixture.autoDetectChanges();
    await fixture.whenStable();
  }

  async function pressAsync(key: string, options: KeyboardEventInit = {}): Promise<boolean> {
    const event: KeyboardEvent = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
    document.activeElement?.dispatchEvent(event);
    await fixture.whenStable();
    return event.defaultPrevented;
  }

  async function clickAsync(selector: string, index: number = 0): Promise<void> {
    find(selector, index).click();
    await fixture.whenStable();
  }

  async function searchAsync(words: string): Promise<void> {
    const field: HTMLElement = find("input");
    if (field instanceof HTMLInputElement)
      field.value = words;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await fixture.whenStable();
  }

  beforeEach(() => {
    AppearanceFixture.apply();
    asked = [];
    changes = [];
    answer = Promise.resolve(true);
    fixture = TestBed.createComponent(ClosedGroupsComponent);
    host().style.width = `${AppearanceFixture.toPixels(36)}px`;
    fixture.componentRef.setInput("remove", (id: string) => change("delete", id));
    fixture.componentRef.setInput("restore", (id: string) => change("restore", id));
    fixture.componentInstance.opened.subscribe(t => asked.push(`open ${t}`));
    fixture.componentInstance.pageOpened.subscribe(t => asked.push(`page ${t}`));
  });

  afterEach(async () => {
    await ForcedColorsFixture.resetAsync();
    fixture.destroy();
    AppearanceFixture.reset();
  });

  it("says that there are none yet, without a field to search", async () => {
    await showAsync([]);

    expect([texts("h2"), texts(".none"), all("input").length]).toEqual([["Closed groups"], ["No closed groups yet"], 0]);
  });

  it("lists the groups, the one closed last first, each with its name, up to five icons and its number of tabs", async () => {
    const [today]: readonly KeptGroupEntry[] = groupsOf({ Garden: ["a", "b", "c", "d", "e", "f"] });
    if (Object.isUndefined(today))
      throw new MissingPartError("group");
    await showAsync([new KeptGroupEntry(new KeptTabGroup("Trip", "Trip", "Red", [], today.keptAt - 1), new Map<string, string>()), today]);
    const list: HTMLElement = find("ul");

    expect([texts(".look .name"), all(".group").map(t => t.querySelectorAll(".image").length), all(".group").map(t => t.querySelectorAll("img").length), texts(".count"),
      all(".look").map(t => t.getAttribute("aria-label")), document.getElementById(list.getAttribute("aria-labelledby") ?? "")?.textContent])
      .toEqual([["Garden", "Trip"], [5, 0], [1, 0], ["6", "0"], ["Garden, 6 tabs", "Trip, 0 tabs"], "Closed groups"]);
  });

  it("says the day a group was closed as Today, Yesterday, its weekday for a week, and its date before that", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 30, 8) });
    try {
      const closedOn = (day: number, hour: number): KeptGroupEntry => new KeptGroupEntry(new KeptTabGroup(`${day}`, "Garden", "Green", [], new Date(2026, 11, day, hour).getTime()), new Map<string, string>());
      await showAsync([closedOn(30, 0), closedOn(29, 23), closedOn(28, 9), closedOn(24, 1), closedOn(23, 23)]);

      expect(texts(".date")).toEqual(["Today", "Yesterday", "Monday", "Thursday", "Dec 23"]);
    }
    finally {
      vi.useRealTimers();
    }
  });

  it("looks inside a group and closes it again, and opens one page or all of it", async () => {
    await showAsync(groupsOf({ Garden: ["Beans", "Peas", "Corn"], Trip: ["Trains"] }));
    await clickAsync(".look");
    const inside: readonly unknown[] = [texts(".page .name"), find(".look").getAttribute("aria-expanded"), find(".group").querySelectorAll(".icons").length];
    await clickAsync(".page", 1);
    await clickAsync(".acts button");
    await clickAsync(".look");

    expect([inside, all(".page").length, find(".look").getAttribute("aria-expanded"), asked]).toEqual([[["Beans", "Peas", "Corn"], "true", 0], 0, "false", ["page Garden/Peas", "open Garden"]]);
  });

  it("puts the pages in two columns, down and then right, and in one in a narrow tab, where the name keeps its room", async () => {
    await showAsync(groupsOf({ "Garden in spring": ["1", "2", "3"] }));
    await clickAsync(".look");
    const placesOf = (): readonly (readonly number[])[] => all(".page").map(t => [Math.round((t.offsetLeft - find(".page").offsetLeft) / t.offsetWidth), Math.round((t.offsetTop - find(".page").offsetTop) / t.offsetHeight)]);
    const wide: readonly (readonly number[])[] = placesOf();
    host().style.width = `${AppearanceFixture.toPixels(20)}px`;
    await fixture.whenStable();
    const narrow: readonly (readonly number[])[] = placesOf();
    await clickAsync(".look");

    expect([wide, narrow, find(".icons").checkVisibility(), find(".look .name").scrollWidth <= find(".look .name").clientWidth]).toEqual([[[0, 0], [0, 1], [1, 0]], [[0, 0], [0, 1], [0, 2]], false, true]);
  });

  it("gives the date's place to Open all and Delete under the pointer, with the focus and while the group is open, and nothing moves", async () => {
    await showAsync(groupsOf({ Garden: ["Beans"], Trip: ["Trains"] }));
    const stateOf = (index: number): readonly unknown[] => [getComputedStyle(find(".acts", index)).opacity, getComputedStyle(find(".date", index)).visibility, getComputedStyle(find(".acts button", index * 2)).pointerEvents];
    const boxes = (): readonly number[] => [...all(".look"), ...all(".count"), ...all(".acts")].flatMap(t => [t.getBoundingClientRect().left, t.getBoundingClientRect().right, t.getBoundingClientRect().top]);
    const before: readonly number[] = boxes();
    const resting: readonly unknown[] = stateOf(0);
    await PointerFixture.hoverAsync(find(".look"));
    const hovered: readonly unknown[] = [stateOf(0), stateOf(1), boxes()];
    await PointerFixture.hoverAsync(find("h2"));
    find(".look", 1).focus();
    const withFocus: readonly unknown[] = [stateOf(0), stateOf(1), boxes()];
    find(".look", 1).blur();
    await clickAsync(".look");
    const [rest, shown] = [["0", "visible", "none"], ["1", "hidden", "auto"]];

    expect([resting, hovered, withFocus, stateOf(0)]).toEqual([rest, [shown, rest, before], [rest, shown, before], shown]);
    expect(find(".date", 1).getBoundingClientRect().right).toBeCloseTo(find(".look", 1).getBoundingClientRect().right - AppearanceFixture.toPixels(0.5), 1);
  });

  it("starts its heading, its arrows and its quiet line at one edge, and its tabs' icons under the groups' dots, and stands every row a kit row high", async () => {
    await showAsync([]);
    const quiet: number = find(".none").getBoundingClientRect().left + Number.parseFloat(getComputedStyle(find(".none")).paddingInlineStart);
    await showAsync(groupsOf({ Garden: ["Beans"], Trip: ["Trains"] }));
    await clickAsync(".look");
    await clickAsync(".bin", 1);
    const heading: number = find(".top").getBoundingClientRect().left + Number.parseFloat(getComputedStyle(find(".top")).paddingInlineStart);
    const heights: ReadonlySet<number> = new Set([...all(".head"), ...all(".page"), ...all(".deleted")].map(t => Math.round(t.getBoundingClientRect().height)));
    const names: readonly number[] = [find(".look .name").getBoundingClientRect().left, find(".deleted .name").getBoundingClientRect().left].map(t => Math.round(t));

    expect(find(".page .image").getBoundingClientRect().left).toBeCloseTo(find(".dot").getBoundingClientRect().left, 1);
    expect([Math.round(quiet), Math.round(find(".fold").getBoundingClientRect().left), heights, new Set(names).size]).toEqual([Math.round(heading), Math.round(heading), new Set([AppearanceFixture.toPixels(1.5)]), 1]);
  });

  it("deletes at once with an Undo in the row's place, which has the focus, and brings the group back without the row going", async () => {
    const groups: readonly KeptGroupEntry[] = groupsOf({ Garden: ["Beans"], Trip: ["Trains"], Work: ["Desk"] });
    await showAsync(groups);
    const top: number = find(".group", 1).getBoundingClientRect().top;
    await clickAsync(".bin", 1);
    const deleted: readonly unknown[] = [texts(".deleted .name"), focused(), Math.round(find(".deleted").getBoundingClientRect().top - top), texts(".look .name")];
    await clickAsync(".deleted button");
    const back: readonly unknown[] = [texts(".look .name"), focused()];
    await showAsync(groups.filter(t => t.id !== "Trip"));

    expect([deleted, back, texts(".look .name"), asked]).toEqual([[["Trip deleted"], "Trip", 0, ["Garden", "Work"]], [["Garden", "Trip", "Work"], "Trip"], ["Garden", "Work"], ["delete Trip", "restore Trip"]]);
  });

  it("shows nothing more of a deleted group once it can't come back, also when its Undo is on its way, and moves the focus to the first row", async () => {
    const groups: readonly KeptGroupEntry[] = groupsOf({ Garden: ["Beans"], Trip: ["Trains"], Work: ["Desk"] });
    await showAsync(groups);
    await clickAsync(".bin", 1);
    await showAsync(listed);
    const cleared: readonly unknown[] = [texts(".deleted .name"), texts(".look .name")];
    await showAsync(groups);
    await clickAsync(".bin", 1);
    const undoing: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
    answer = undoing.promise;
    await clickAsync(".deleted button");
    const whileUndoing: readonly unknown[] = [texts(".look .name"), focused()];
    list(listed, []);
    undoing.resolve(false);
    await fixture.whenStable();
    await vi.waitFor(() => expect(focused()).toBe("Garden"));

    expect([cleared, whileUndoing, texts(".deleted .name"), texts(".look .name")]).toEqual([[[], ["Garden", "Work"]], [["Garden", "Trip", "Work"], "Trip"], [], ["Garden", "Work"]]);
  });

  it.each([
    ["the deletion before them", [[1, true], [2, true], [0, false]], ["Garden deleted"], ["Trip"]],
    ["the Undo between them", [[0, true], [2, true], [1, false]], ["Garden deleted"], ["Trip"]],
    ["the last one", [[0, true], [1, true], [2, false]], [], ["Garden", "Trip"]]
  ] as const)("shows what the last of a deletion, its Undo and another deletion brought, with the focus on its row, when %s fails late", async (_name, order, deleted, shown) => {
    await showAsync(groupsOf({ Garden: ["Beans"], Trip: ["Trains"] }));
    const answers: readonly PromiseWithResolvers<boolean>[] = Array.from({ length: 3 }, () => Promise.withResolvers<boolean>());
    for (const [index, selector] of [".bin", ".deleted button", ".bin"].entries()) {
      answer = answers[index]?.promise ?? answer;
      await clickAsync(selector);
    }
    for (const [index, isDone] of order) {
      answers[index]?.resolve(isDone);
      await changes[index];
      await fixture.whenStable();
    }

    expect([texts(".deleted .name"), texts(".look .name"), focused(), asked]).toEqual([deleted, shown, "Garden", ["delete Garden", "restore Garden", "delete Garden"]]);
  });

  it("leaves the focus where the person went while an Undo was on its way that brought nothing back", async () => {
    await showAsync(groupsOf({ Garden: ["Beans"], Trip: ["Trains"] }));
    await clickAsync(".bin", 1);
    const undoing: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
    answer = undoing.promise;
    await clickAsync(".deleted button");
    find(".look", 1).blur();
    undoing.resolve(false);
    await vi.waitFor(() => expect(texts(".deleted .name")).toEqual(["Trip deleted"]));

    expect(focused()).toBeUndefined();
  });

  it("shows a group again that came back in another window", async () => {
    const groups: readonly KeptGroupEntry[] = groupsOf({ Garden: ["Beans"], Trip: ["Trains"] });
    await showAsync(groups);
    await clickAsync(".bin");
    const deleted: readonly unknown[] = texts(".deleted .name");
    await showAsync(groups);

    expect([deleted, texts(".deleted .name"), texts(".look .name")]).toEqual([["Garden deleted"], [], ["Garden", "Trip"]]);
  });

  it("shows the group again when it could not be deleted, and the Undo again when it could not come back", async () => {
    const groups: readonly KeptGroupEntry[] = groupsOf({ Garden: ["Beans"] });
    await showAsync(groups);
    answer = Promise.resolve(false);
    await clickAsync(".bin");
    await vi.waitFor(() => expect(texts(".look .name")).toEqual(["Garden"]));
    answer = Promise.resolve(true);
    await clickAsync(".bin");
    answer = Promise.resolve(false);
    await clickAsync(".deleted button");
    await vi.waitFor(() => expect(texts(".deleted .name")).toEqual(["Garden deleted"]));

    expect(asked).toEqual(["delete Garden", "delete Garden", "restore Garden"]);
  });

  it("is one Tab stop for the names, pages and Undos, at the one the focus was on last, with that row's buttons after it", async () => {
    await showAsync(groupsOf({ Garden: ["Beans", "Peas"], Trip: ["Trains"], Work: ["Desk"] }));
    const stops = (): readonly (string | null | undefined)[] => all("button").filter(t => t.tabIndex === 0).map(t => t.dataset["key"] ?? t.getAttribute("aria-label"));
    const first: readonly unknown[] = stops();
    await clickAsync(".look");
    find(".page", 1).focus();
    await fixture.whenStable();
    const onPage: readonly unknown[] = stops();
    find(".look", 1).focus();
    await fixture.whenStable();
    await userEvent.tab();
    const after: string | null | undefined = document.activeElement?.getAttribute("aria-label");
    await clickAsync(".bin", 1);

    expect([first, onPage, after, stops()]).toEqual([["Garden", "Open all tabs of the group Garden", "Delete the group Garden"], ["Open all tabs of the group Garden", "Delete the group Garden", "Garden/Peas"],
      "Open all tabs of the group Trip", ["Trip"]]);
  });

  it("moves with the arrow keys, Home and End, unfolds with Right, folds with Left from a page too, and deletes with Delete or Backspace", async () => {
    await showAsync(groupsOf({ Garden: ["Beans", "Peas"], Trip: ["Trains"], Work: ["Desk"] }));
    find(".look").focus();
    const reached: unknown[] = [];
    for (const key of ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowDown", "ArrowDown", "End", "ArrowDown", "Home", "ArrowDown", "ArrowLeft", "End", "Delete", "ArrowUp", "Backspace"]) {
      await pressAsync(key);
      reached.push([focused(), all(".page").length]);
    }

    expect(reached).toEqual([["Garden", 0], ["Garden", 2], ["Garden/Beans", 2], ["Garden/Peas", 2], ["Trip", 2], ["Work", 2], ["Work", 2], ["Garden", 2], ["Garden/Beans", 2], ["Garden", 0], ["Work", 0], ["Work", 0], ["Trip", 0], ["Trip", 0]]);
    expect([texts(".deleted .name"), asked]).toEqual([["Trip deleted", "Work deleted"], ["delete Work", "delete Trip"]]);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])("takes back the last deletion first with Z and %o", async modifier => {
    await showAsync(groupsOf({ Garden: ["Beans"], Trip: ["Trains"], Work: ["Desk"] }));
    await clickAsync(".bin", 2);
    await clickAsync(".bin", 0);
    const taken: boolean[] = [];
    for (const init of [{ shiftKey: true }, { altKey: true }, {}, {}, {}])
      taken.push(await pressAsync("z", { ...modifier, ...init }));

    expect([taken, asked, texts(".look .name")]).toEqual([[false, false, true, true, false], ["delete Work", "delete Garden", "restore Garden", "restore Work"], ["Garden", "Trip", "Work"]]);
  });

  it("leaves other keys, keys with a modifier, keys on its buttons, and Right, Left and Delete on a row without a use for them", async () => {
    await showAsync(groupsOf({ Garden: ["Beans"], Trip: ["Trains"] }));
    find(".look").focus();
    const taken: boolean[] = [await pressAsync("a"), await pressAsync("Enter")];
    for (const init of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }])
      taken.push(await pressAsync("ArrowDown", init));
    find(".acts button").focus();
    taken.push(await pressAsync("ArrowDown"));
    await clickAsync(".look");
    find(".page").focus();
    for (const key of ["ArrowRight", "Delete"])
      taken.push(await pressAsync(key));
    await clickAsync(".bin");
    for (const key of ["ArrowRight", "ArrowLeft", "Delete"])
      taken.push(await pressAsync(key));

    expect([taken.filter(t => t), taken.length, asked]).toEqual([[], 12, ["delete Garden"]]);
  });

  it("has a field to search from ten groups on, which finds groups by name and by the tabs in them, shows only those tabs and makes the letters bold", async () => {
    const many: Record<string, readonly string[]> = Object.fromEntries(Array.from({ length: 7 }, (_, index) => [`Group ${index}`, ["Page"]]));
    await showAsync(groupsOf({ ...many, Kitchen: ["Wooden worktops", "Lamps"], Woodwork: ["Glue"] }));
    const before: number = all("input").length;
    await showAsync(groupsOf({ ...many, Kitchen: ["Wooden worktops", "Lamps"], Woodwork: ["Glue"], Trip: ["Trains"] }));
    const [nothing, noCount]: readonly number[] = [all(".look").length, all(".found").length];
    await searchAsync("  WOOD ");
    const found: readonly unknown[] = [texts(".look .name"), texts(".page .name"), texts("b"), texts(".found"), find(".found").getAttribute("role"), all(".look").map(t => t.getAttribute("aria-expanded"))];
    await searchAsync("zebra");
    const none: readonly unknown[] = [texts(".none"), texts(".found")];
    await showAsync(groupsOf({ Kitchen: ["Wooden worktops"] }));
    const whileTyped: number = all("input").length;
    await searchAsync("");

    expect([before, nothing, noCount, found, none, whileTyped, all("input").length]).toEqual([0, 10, 0, [["Kitchen", "Woodwork"], ["Wooden worktops"], ["Wood", "Wood"], ["2 of 10"], "status", ["true", "false"]],
      [["No closed group or tab in one holds this."], ["0 of 10"]], 1, 0]);
  });

  it("counts neither a deleted group among those found nor among all, and counts it again once it is back", async () => {
    const many: Record<string, readonly string[]> = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [`Group ${index}`, ["Page"]]));
    await showAsync(groupsOf(many));
    await searchAsync("group");
    const counted: unknown[] = [texts(".found")];
    const deleting: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
    answer = deleting.promise;
    await clickAsync(".bin");
    counted.push(texts(".found"));
    deleting.resolve(true);
    await vi.waitFor(() => expect(listed).toHaveLength(9));
    await fixture.whenStable();
    counted.push(texts(".found"), all(".deleted").length);
    await clickAsync(".deleted button");
    counted.push(texts(".found"));

    expect(counted).toEqual([["10 of 10"], ["9 of 9"], ["9 of 9"], 1, ["10 of 10"]]);
  });

  it("folds a group the search opened, and opens it again, and what was open before is open after the search", async () => {
    const many: Record<string, readonly string[]> = Object.fromEntries(Array.from({ length: 9 }, (_, index) => [`Group ${index}`, ["Page"]]));
    await showAsync(groupsOf({ Kitchen: ["Wooden worktops", "Lamps"], ...many }));
    await clickAsync(".look");
    const pages: number[] = [all(".page").length];
    await searchAsync("wood");
    pages.push(all(".page").length);
    for (const _ of [1, 2, 3]) {
      await clickAsync(".look");
      pages.push(all(".page").length);
    }
    await searchAsync("woode");
    pages.push(all(".page").length);
    await searchAsync("");
    pages.push(all(".page").length);

    expect(pages).toEqual([2, 1, 0, 1, 0, 1, 2]);
  });

  it("keeps the dot's color and an outline for the focus in forced colors", async () => {
    await showAsync(groupsOf({ Garden: ["Beans"] }));
    const color: string = getComputedStyle(find(".dot")).backgroundColor;
    await ForcedColorsFixture.activateAsync();
    await userEvent.tab();

    expect([getComputedStyle(find(".dot")).backgroundColor, getComputedStyle(find(".look")).outlineStyle, focused()]).toEqual([color, "solid", "Garden"]);
  });
});
