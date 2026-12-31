/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type Signal, type WritableSignal, signal, viewChild } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BrowserMethods } from "@noldova/browser.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { AddressRefusal } from "../../../../src/app/enums/address-refusal.ts";
import { PaneToolbarComponent } from "../../../../src/app/components/pane-toolbar/pane-toolbar.component.ts";
import { SuggestedSite } from "../../../../src/app/models/suggested-site.ts";
import { ViewStateEvent } from "../../../../src/app/models/view-state-event.ts";
import { CompletableSites } from "../../../../src/app/services/completable-sites.ts";
import { EntrySuggester } from "../../../../src/app/services/entry-suggester.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import type { FakeWebView } from "../../../fixtures/fake-web-views.fixture.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [PaneToolbarComponent],
  template: `<div [style.margin-block-start]="top()" [style.width.px]="width()"><nol-browser-toolbar [controller]="controller()" [suggester]="suggester()" (addressEntered)="events.push('go ' + $event)"
    (searchEntered)="events.push('search ' + $event)" (tabChosen)="events.push('tab ' + $event)" (entryLeft)="events.push('left')" /></div><button type="button" class="after">After</button>`
})
class HostComponent {
  public readonly top: WritableSignal<string> = signal("4rem");
  public readonly width: WritableSignal<number> = signal(640);
  public readonly controller: WritableSignal<PaneController> = signal(new PaneController(null));
  public readonly suggester: WritableSignal<EntrySuggester | null> = signal(null);
  public readonly events: string[] = [];
  public readonly toolbar: Signal<PaneToolbarComponent> = viewChild.required(PaneToolbarComponent);
}

describe("PaneToolbarComponent's suggestions", () => {
  const PAGE: string = "https://one.example/";
  let context: WindowContext;
  let fixture: ComponentFixture<HostComponent>;
  let controller: PaneController;

  function find<T extends HTMLElement = HTMLElement>(selector: string): T {
    const found: T | null = document.querySelector<T>(selector);
    if (Object.isNull(found))
      throw new MissingPartError(selector);
    return found;
  }

  function field(): HTMLInputElement {
    return find<HTMLInputElement>("input.nol-browser-toolbar-field");
  }

  function options(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>(".nol-browser-toolbar-suggestions [role=option]")];
  }

  function labels(): (string | undefined)[] {
    return options().map(t => t.querySelector(".nol-completion-label")?.textContent?.trim());
  }

  async function pressAsync(keys: string): Promise<void> {
    await userEvent.keyboard(keys);
    await fixture.whenStable();
  }

  async function typeAsync(text: string): Promise<void> {
    await userEvent.click(field());
    field().select();
    await pressAsync(text);
  }

  // The page's toolbar at the window's lower edge, with room for the list only above it.
  function moveToBottom(): void {
    Object.assign(find("nol-browser-toolbar").style, { position: "fixed", insetBlockEnd: "0", inlineSize: "40rem" });
  }

  // The styles of the address, of the list and of what goes around both.
  function surface(): CSSStyleDeclaration[] {
    return [getComputedStyle(find(".nol-browser-toolbar-address")), getComputedStyle(find(".nol-browser-toolbar-suggestions")),
      getComputedStyle(find(".nol-browser-toolbar-surface"), "::before")];
  }

  function cornersOf(style: CSSStyleDeclaration | undefined): (string | undefined)[] {
    return [style?.borderTopLeftRadius, style?.borderTopRightRadius, style?.borderBottomLeftRadius, style?.borderBottomRightRadius];
  }

  beforeEach(async () => {
    context = new WindowContext();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readTypedSites ? Promise.resolve({ hosts: ["github.com"] }) : declared(method, parameters);
    AppearanceFixture.apply();
    const view: FakeWebView = context.views.open("links");
    controller = new PaneController(view);
    view.emit(new ViewStateEvent(PAGE, "One", false, false, false));
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.controller.set(controller);
    fixture.componentInstance.suggester.set(new EntrySuggester(context, [{ find: typed => [SuggestedSite.match(typed, "https://github.com/noldova", "Noldova", "tab-2")].filter(t => !Object.isNull(t)) }],
      () => false, new CompletableSites(context)));
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  it("shows the list right under the field, as wide as its box, and tells a screen reader its chosen row", async () => {
    await userEvent.click(field());
    const closed: (string | null)[] = ["role", "aria-expanded", "aria-controls", "aria-activedescendant"].map(t => field().getAttribute(t));
    await pressAsync("nold");

    const [list, box]: [DOMRect, DOMRect] = [find(".nol-browser-toolbar-suggestions").getBoundingClientRect(), find(".nol-browser-toolbar-address").getBoundingClientRect()];
    expect([closed, labels()]).toEqual([["combobox", "false", null, null], ["Search for “nold”", "github.com · Noldova"]]);
    expect([Math.round(list.left - box.left), Math.round(list.width - box.width), Math.round(list.top - box.bottom)]).toEqual([0, 0, 0]);
    expect([field().getAttribute("aria-expanded"), field().getAttribute("aria-controls"), field().getAttribute("aria-activedescendant")])
      .toEqual(["true", find(".nol-browser-toolbar-suggestions").id, options()[0]?.id]);
  });

  // With the tabs on top the page starts below the window's row; with the tabs at the side its toolbar is that row.
  for (const [tabs, top] of [["on top", "2.5rem"], ["at the side", "0"]] as const)
    for (const count of [1, 4])
      it(`draws its frame exactly around the field and the list with the tabs ${tabs}, at every zoom, in a wide and a narrow window, with ${count} of a site's pages`, async () => {
        fixture.componentInstance.top.set(top);
        fixture.componentInstance.suggester.set(new EntrySuggester(context, [{
          find: typed => Array.from({ length: count }, (_, index) => SuggestedSite.match(typed, `https://github.com/noldova/${index}`, `Noldova ${index}`, null)).filter(t => !Object.isNull(t))
        }], () => false, new CompletableSites(context)));
        const off: string[] = [];
        try {
          for (const zoom of [0.8, 1, 1.25, 1.5])
            for (const width of [280, 640]) {
              document.documentElement.style.fontSize = `${16 * zoom}px`;
              fixture.componentInstance.width.set(width * zoom);
              await fixture.whenStable();
              await typeAsync("nold");
              const [box, list]: [DOMRect, DOMRect] = [find(".nol-browser-toolbar-address").getBoundingClientRect(), find(".nol-browser-toolbar-surface").getBoundingClientRect()];
              const frame: CSSStyleDeclaration = getComputedStyle(find(".nol-browser-toolbar-surface"), "::before");
              const apart: number[] = [list.top + Number.parseFloat(frame.top) - box.top, list.left - box.left, list.right - box.right, list.top - box.bottom];
              if (options().length !== count + 1 || apart.some(t => Math.abs(t) > 0.5))
                off.push(`${zoom} ${width}: ${options().length} rows, ${apart.join(" ")}`);
              await pressAsync("{Escape}");
            }
        }
        finally {
          document.documentElement.style.fontSize = "";
        }

        expect(off).toEqual([]);
      });

  it.each([["under", false], ["above", true]])("is one surface with the field while it is open %s it: one background, no line between them, round only outside, and one line and one shadow around both", async (_place, isAbove) => {
    if (isAbove)
      moveToBottom();
    await userEvent.click(field());
    const box: HTMLElement = find(".nol-browser-toolbar-address");
    const [round, line]: [string, string] = [getComputedStyle(box).borderBottomLeftRadius, getComputedStyle(box).borderTopColor];
    await pressAsync("nold");
    const [address, list, shade]: CSSStyleDeclaration[] = surface();
    const [around, under]: [DOMRect, DOMRect] = [box.getBoundingClientRect(), find(".nol-browser-toolbar-suggestions").getBoundingClientRect()];
    const [clear, upper, lower]: [string, readonly string[], readonly string[]] = ["rgba(0, 0, 0, 0)", [round, round, "0px", "0px"], ["0px", "0px", round, round]];

    expect(Math.round(isAbove ? under.bottom - around.top : under.top - around.bottom)).toBe(0);
    expect(address?.backgroundColor).toBe(list?.backgroundColor);
    expect([address?.borderTopColor, address?.borderBottomColor, list?.borderLeftColor, list?.boxShadow]).toEqual([clear, clear, clear, "none"]);
    expect([list?.borderTopWidth, list?.borderBottomWidth]).toEqual(isAbove ? ["1px", "0px"] : ["0px", "1px"]);
    expect([cornersOf(address), cornersOf(list), cornersOf(shade)]).toEqual([...isAbove ? [lower, upper] : [upper, lower], [round, round, round, round]]);
    expect([shade?.outlineStyle, shade?.outlineWidth, shade?.outlineColor === clear, shade?.boxShadow === "none"]).toEqual(["solid", "1px", false, false]);
    expect([shade?.top, shade?.bottom].map(t => Math.round(Number.parseFloat(t ?? "")))).toEqual(isAbove ? [0, -Math.round(around.height)] : [-Math.round(around.height), 0]);
    await pressAsync("{Escape}");
    expect([cornersOf(getComputedStyle(box)), line === clear]).toEqual([[round, round, round, round], false]);
  });

  it.each([["under", false], ["above", true]])("has one line around the field and the list %s it in a contrast theme, which shows no shadow", async (_place, isAbove) => {
    await ForcedColorsFixture.activateAsync();
    try {
      if (isAbove)
        moveToBottom();
      await typeAsync("nold");
      const [address, list, shade]: CSSStyleDeclaration[] = surface();
      const [canvas, highlight]: [string, string] = [ForcedColorsFixture.resolve("Canvas"), ForcedColorsFixture.resolve("Highlight")];

      expect([shade?.outlineStyle, shade?.outlineWidth, shade?.outlineColor, shade?.boxShadow]).toEqual(["solid", "2px", highlight, "none"]);
      expect([address?.outlineStyle, address?.borderTopColor, address?.borderBottomColor]).toEqual(["none", canvas, canvas]);
      expect([list?.outlineStyle, list?.borderLeftColor, list?.borderRightColor]).toEqual(["none", canvas, canvas]);
    }
    finally {
      await ForcedColorsFixture.resetAsync();
    }
  });

  it.each([["under", false, false], ["above", true, false], ["under", false, true], ["above", true, true]])(
    "is the same surface with the list %s the field when one types on after a refused address (above: %s, contrast theme: %s)", async (_place, isAbove, isForced) => {
      if (isForced)
        await ForcedColorsFixture.activateAsync();
      try {
        if (isAbove)
          moveToBottom();
        const box: HTMLElement = find(".nol-browser-toolbar-address");
        const lineOf = (): string[] => {
          const style: CSSStyleDeclaration = getComputedStyle(box);
          return [style.borderWidth, style.borderStyle, style.borderColor, style.paddingInline, style.outlineStyle, style.outlineWidth, style.outlineOffset, style.boxShadow];
        };
        await typeAsync("nold");
        const plain: string[] = lineOf();
        await typeAsync("file:///etc/hosts");
        await pressAsync("{Enter}");
        controller.refuseAddress(AddressRefusal.Failed);
        await fixture.whenStable();
        const refused: string[] = lineOf();
        await typeAsync("nold");

        expect([box.classList.contains("nol-browser-toolbar-address-invalid"), options().length > 0]).toEqual([true, true]);
        expect(refused).not.toEqual(plain);
        expect(lineOf()).toEqual(plain);
      }
      finally {
        if (isForced)
          await ForcedColorsFixture.resetAsync();
      }
    });

  it("searches or opens with Enter, moves with Up and Down, and closes the list with it", async () => {
    await typeAsync("nold{Enter}");
    const after: number = options().length;
    await typeAsync("node.js{Enter}");
    await typeAsync("node.js{ArrowDown}{Enter}");
    await typeAsync("nold{ArrowUp}{Enter}");

    expect([fixture.componentInstance.events, after, options().length, field().value]).toEqual([["search nold", "go node.js", "search node.js", "tab tab-2"], 0, 0, PAGE]);
  });

  it("puts the page's address back when the keys come faster than the toolbar renders", async () => {
    await userEvent.click(field());
    field().value = "nold";
    field().dispatchEvent(new InputEvent("input", { inputType: "insertText", data: "d", bubbles: true }));
    for (let i: number = 0; i < 2; i++)
      field().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect([field().value, fixture.componentInstance.events]).toEqual([PAGE, ["left"]]);
  });

  it("closes the list at once with the keys that end it, before the toolbar renders, as a tab the search opens hides it", async () => {
    const counts: number[] = [];
    for (const key of ["Enter", "Escape"]) {
      await typeAsync("nold");
      counts.push(options().length);
      field().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      counts.push(options().length);
      await fixture.whenStable();
    }

    expect(counts).toEqual([2, 0, 2, 0]);
  });

  it("chooses a row with a press, which leaves the focus in the field", async () => {
    await typeAsync("node.js");

    await userEvent.click(options()[1] ?? field());

    expect([fixture.componentInstance.events, document.activeElement === field()]).toEqual([["search node.js"], true]);
  });

  it("chooses the pressed row when an answer renewed the rows before the toolbar rendered", async () => {
    await typeAsync("nold");
    const pressed: HTMLElement | undefined = options()[1];

    fixture.componentInstance.suggester()?.findAgain();
    pressed?.click();
    await fixture.whenStable();

    expect(fixture.componentInstance.events).toEqual(["tab tab-2"]);
  });

  it("does nothing for a press on a row that typing replaced before the toolbar rendered", async () => {
    await typeAsync("node.js");
    const pressed: HTMLElement | undefined = options()[1];
    const before: (string | undefined)[] = labels();

    field().value = "nold";
    field().dispatchEvent(new InputEvent("input", { inputType: "insertText", data: "d", bubbles: true }));
    pressed?.click();
    await fixture.whenStable();

    expect([before[1], fixture.componentInstance.events, labels()]).toEqual(["Search for “node.js”", [], ["Search for “nold”", "github.com · Noldova"]]);
  });

  it("completes a known host with the rest selected, which Tab and Right take, typing goes on over and Backspace drops", async () => {
    await typeAsync("gi");
    await vi.waitFor(() => expect(context.requests.some(t => t.method === BrowserMethods.readTypedSites)).toBe(true));
    const selection = (): [string, number | null, number | null] => [field().value, field().selectionStart, field().selectionEnd];
    await pressAsync("t");
    const seen: [string, number | null, number | null][] = [selection()];
    await pressAsync("h");
    seen.push(selection());
    await pressAsync("{Backspace}");
    seen.push(selection());
    await pressAsync("u{Tab}");
    seen.push(selection());
    const isKept: boolean = document.activeElement === field();
    await typeAsync("git{Enter}");
    await typeAsync("git{ArrowRight}{Enter}");
    await typeAsync("git{Tab}{Escape}{Enter}");

    expect(seen).toEqual([["github.com", 3, 10], ["github.com", 4, 10], ["gith", 4, 4], ["github.com", 10, 10]]);
    expect([isKept, fixture.componentInstance.events]).toEqual([true, ["go https://github.com/", "go https://github.com/", "go https://github.com/"]]);
  });

  it("closes the list with the first Escape, leaving what was typed, and puts back the page's address with the next", async () => {
    await typeAsync("git");
    await pressAsync("{Escape}");
    const first: [string, number, readonly string[]] = [field().value, options().length, [...fixture.componentInstance.events]];
    await pressAsync("{Escape}");

    expect([first, field().value, fixture.componentInstance.events]).toEqual([["git", 0, []], PAGE, ["left"]]);
  });

  it("closes the list and drops the completion when the focus leaves", async () => {
    await typeAsync("git");

    find(".after").focus();
    await fixture.whenStable();

    expect([options().length, field().value]).toEqual([0, "git"]);
  });

  it("closes the list, and leaves only what was typed, when the page scrolls the field away from it", async () => {
    await typeAsync("nold");
    const shown: number = options().length;
    // Its own element, since the body can keep an empty style after a change, which the next file's tests read.
    const tall: HTMLElement = document.body.appendChild(document.createElement("div"));
    tall.style.blockSize = "300vh";

    try {
      window.scrollTo({ top: 40, behavior: "instant" });
      await vi.waitFor(() => expect(options()).toEqual([]));

      expect([shown, field().value, document.activeElement === field(), fixture.componentInstance.events]).toEqual([2, "nold", true, []]);
    }
    finally {
      tall.remove();
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  });

  it("shows no list while an input method composes, and one after it", async () => {
    await userEvent.click(field());
    field().value = "node";
    field().dispatchEvent(new InputEvent("input", { inputType: "insertCompositionText", data: "node", isComposing: true }));
    await fixture.whenStable();
    const composing: number = options().length;
    field().dispatchEvent(new CompositionEvent("compositionend", { data: "node" }));
    await fixture.whenStable();

    expect([composing, options().length]).toEqual([0, 1]);
  });

  it("works without a list when it has nothing to suggest with", async () => {
    fixture.componentInstance.suggester.set(null);
    await fixture.whenStable();

    await typeAsync("nova{ArrowDown}");
    field().dispatchEvent(new CompositionEvent("compositionend", { data: "nova" }));
    await pressAsync("{Enter}");

    expect([options().length, fixture.componentInstance.events]).toEqual([0, ["go nova"]]);
  });
});
