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

import { PaneToolbarComponent } from "../../../../src/app/components/pane-toolbar/pane-toolbar.component.ts";
import { SuggestedSite } from "../../../../src/app/models/suggested-site.ts";
import { ViewStateEvent } from "../../../../src/app/models/view-state-event.ts";
import { EntrySuggester } from "../../../../src/app/services/entry-suggester.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import type { FakeWebView } from "../../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [PaneToolbarComponent],
  template: `<div style="margin-block-start: 4rem" [style.width.px]="width()"><nol-browser-toolbar [controller]="controller()" [suggester]="suggester()" (addressEntered)="events.push('go ' + $event)"
    (searchEntered)="events.push('search ' + $event)" (tabChosen)="events.push('tab ' + $event)" (entryLeft)="events.push('left')" /></div><button type="button" class="after">After</button>`
})
class HostComponent {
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
      () => false));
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

  it("is one surface with the field while it is open: one background, no line between them, round only outside, and one line and one shadow around both", async () => {
    await userEvent.click(field());
    const box: HTMLElement = find(".nol-browser-toolbar-address");
    const alone: readonly string[] = [getComputedStyle(box).borderBottomLeftRadius, getComputedStyle(box).borderTopColor];
    await pressAsync("nold");
    const [address, list, shade]: [CSSStyleDeclaration, CSSStyleDeclaration, CSSStyleDeclaration] = [getComputedStyle(box), getComputedStyle(find(".nol-browser-toolbar-suggestions")),
      getComputedStyle(find(".nol-browser-toolbar-surface"), "::before")];
    const clear: string = "rgba(0, 0, 0, 0)";

    expect(address.backgroundColor).toBe(list.backgroundColor);
    expect([address.borderTopColor, address.borderBottomColor, list.borderTopWidth, list.borderLeftColor, list.boxShadow]).toEqual([clear, clear, "0px", clear, "none"]);
    expect([address.borderBottomLeftRadius, address.borderBottomRightRadius, list.borderTopLeftRadius, list.borderTopRightRadius]).toEqual(["0px", "0px", "0px", "0px"]);
    expect([address.borderTopLeftRadius, list.borderBottomLeftRadius, shade.borderTopLeftRadius]).toEqual([alone[0], alone[0], alone[0]]);
    expect([shade.outlineStyle, shade.outlineColor === clear]).toEqual(["solid", false]);
    expect([shade.boxShadow === "none", Math.round(Number.parseFloat(shade.height))]).toEqual([false, Math.round(box.getBoundingClientRect().height + find(".nol-browser-toolbar-suggestions").getBoundingClientRect().height)]);
    await pressAsync("{Escape}");
    expect([getComputedStyle(box).borderBottomLeftRadius, alone[1] === clear]).toEqual([alone[0], false]);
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
    await typeAsync("git{ArrowRight}{Enter}");

    expect(seen).toEqual([["github.com", 3, 10], ["github.com", 4, 10], ["gith", 4, 4], ["github.com", 10, 10]]);
    expect([isKept, fixture.componentInstance.events]).toEqual([true, ["go github.com"]]);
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
    document.body.style.minBlockSize = "300vh";

    try {
      window.scrollTo({ top: 40, behavior: "instant" });
      await vi.waitFor(() => expect(options()).toEqual([]));

      expect([shown, field().value, document.activeElement === field(), fixture.componentInstance.events]).toEqual([2, "nold", true, []]);
    }
    finally {
      document.body.style.minBlockSize = "";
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
