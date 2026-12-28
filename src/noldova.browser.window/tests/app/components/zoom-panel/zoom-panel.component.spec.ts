/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ErrorHandler, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WebViewZooms } from "@noldova/desktop.protocol";
import { WebViewDismissal } from "@noldova/desktop.window";
import { AnnouncementPoliteness, Announcer, DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ZoomPanelComponent } from "../../../../src/app/components/zoom-panel/zoom-panel.component.ts";
import { ViewStateEvent } from "../../../../src/app/models/view-state-event.ts";
import { ViewZoomEvent } from "../../../../src/app/models/view-zoom-event.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { ContrastFixture } from "../../../fixtures/contrast.fixture.ts";
import { type FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";

@Component({
  imports: [ZoomPanelComponent],
  template: `<div class="page" tabindex="-1" style="position: fixed; left: 40px; top: 30px; height: 300px; anchor-name: --page" [style.width.px]="width()"></div>
    <nol-browser-zoom-panel [controller]="controller()" [isPageShown]="isPageShown()" anchor="--page" (focusLeaving)="left = left + 1" />`
})
class HostComponent {
  public readonly controller: WritableSignal<PaneController> = signal(new PaneController(null));
  public readonly isPageShown: WritableSignal<boolean> = signal(true);
  public readonly width: WritableSignal<number> = signal(600);
  public left: number = 0;
}

describe("ZoomPanelComponent", () => {
  let fixture: ComponentFixture<HostComponent>;
  let panel: HTMLElement;
  let view: FakeWebView;
  let controller: PaneController;
  let errors: unknown[];
  let said: [string, AnnouncementPoliteness, string | undefined][];

  function find(selector: string): HTMLElement {
    const found: HTMLElement | null = document.querySelector<HTMLElement>(selector);
    if (found === null)
      throw new Error(`The page has no ${selector}.`);
    return found;
  }

  function button(name: string): HTMLButtonElement {
    const found: HTMLButtonElement | undefined = [...panel.querySelectorAll("button")].find(t => (t.getAttribute("aria-label") ?? t.textContent.trim()) === name);
    if (found === undefined)
      throw new Error(`The panel has no ${name}.`);
    return found;
  }

  function isShown(): boolean {
    return panel.matches(":popover-open");
  }

  function percent(): string {
    return find(".nol-browser-zoom-percent").textContent.trim();
  }

  function unavailable(): readonly (string | null)[] {
    return ["Zoom out", "Zoom in"].map(t => button(t).getAttribute("aria-disabled"));
  }

  // A move of 0 is the one the engine makes up as something comes under a mouse that rests.
  function point(movementX: number): void {
    panel.dispatchEvent(new PointerEvent("pointermove", { movementX }));
  }

  // The wheel with the platform's zoom modifier, or without one; a turn down is a positive distance.
  function turnWheel(deltaY: number, isZoom: boolean = true): WheelEvent {
    const isMac: boolean = navigator.platform.startsWith("Mac");
    const turn: WheelEvent = new WheelEvent("wheel", { deltaY, ctrlKey: isZoom && !isMac, metaKey: isZoom && isMac, bubbles: true, cancelable: true });
    find(".nol-browser-zoom-percent").dispatchEvent(turn);
    return turn;
  }

  async function zoomAsync(factor: number, isBySite: boolean = false): Promise<void> {
    view.emit(new ViewZoomEvent(factor, isBySite));
    await fixture.whenStable();
  }

  async function passAsync(milliseconds: number): Promise<void> {
    vi.advanceTimersByTime(milliseconds);
    await fixture.whenStable();
  }

  async function loadAsync(address: string, isLoading: boolean = false): Promise<void> {
    view.emit(new ViewStateEvent(address, "Page", isLoading, false, false));
    await fixture.whenStable();
  }

  async function pressAsync(name: string): Promise<void> {
    button(name).click();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    errors = [];
    said = [];
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } }] });
    vi.spyOn(TestBed.inject(Announcer), "announce").mockImplementation((message, politeness, options) => {
      said.push([message, politeness, options?.group]);
    });
    view = new FakeWebViews().open("workspace-1");
    controller = new PaneController(view);
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.controller.set(controller);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    panel = find("nol-browser-zoom-panel");
    await loadAsync("https://one.example/");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    AppearanceFixture.reset();
    controller.close();
  });

  it("shows the zoom at each step by the keys or the wheel, stays open between them, and goes 2 seconds after the last", async () => {
    const before: boolean = isShown();
    const toggles: string[] = [];
    panel.addEventListener("toggle", t => toggles.push(t instanceof ToggleEvent ? t.newState : ""));

    await zoomAsync(1.1);
    const first: readonly unknown[] = [isShown(), percent()];
    await passAsync(1_999);
    await zoomAsync(1.25);
    await passAsync(1_999);
    const second: readonly unknown[] = [isShown(), percent()];
    await passAsync(1);
    await vi.waitFor(() => expect(toggles.at(-1)).toBe("closed"));

    expect([before, first, second, isShown(), toggles]).toEqual([false, [true, "110%"], [true, "125%"], false, ["open", "closed"]]);
  });

  it("shows the zoom at the browser's own controls, a reset too, also one that changes nothing", async () => {
    const seen: unknown[] = [];
    for (const step of [() => controller.zoomInAsync(), () => controller.zoomOutAsync(), () => controller.resetZoomAsync()]) {
      await step();
      await fixture.whenStable();
      seen.push([isShown(), percent()]);
      await passAsync(2_000);
    }

    expect([seen, isShown()]).toEqual([[[true, "110%"], [true, "100%"], [true, "100%"]], false]);
  });

  it("says the zoom politely half a second after the last step, only the last one of a row, a later one in place of an earlier one", async () => {
    for (const factor of [1.1, 1.25, 1.5]) {
      await zoomAsync(factor);
      await passAsync(499);
    }
    const early: number = said.length;
    await passAsync(1);
    await pressAsync("Reset");
    await passAsync(500);
    await passAsync(10_000);

    expect([early, said.map(t => t.slice(0, 2))]).toEqual([0, [["Zoom 150%.", AnnouncementPoliteness.Polite], ["Zoom 100%.", AnnouncementPoliteness.Polite]]]);
    expect(new Set(said.map(t => t[2])).size).toBe(1);
  });

  it("zooms the page from its buttons, stays open for the next press, and hands a zoom that failed to the error handler", async () => {
    const failure: Error = new Error("The host refused.");
    await zoomAsync(1.5);

    await pressAsync("Zoom in");
    const zoomedIn: string = percent();
    await pressAsync("Zoom out");
    const zoomedOut: string = percent();
    await pressAsync("Reset");
    view.failNextCall(failure);
    await pressAsync("Zoom in");

    expect([zoomedIn, zoomedOut, percent(), isShown(), errors]).toEqual(["175%", "150%", "100%", true, [failure]]);
    expect(view.calls.filter(t => t.toLowerCase().includes("zoom"))).toEqual(["zoomIn", "zoomOut", "setZoom 1"]);
  });

  it("makes a button unavailable at its end, and shows again for one more step there", async () => {
    await zoomAsync(5);
    const greatest: readonly unknown[] = [percent(), unavailable()];
    await passAsync(2_000);
    const gone: boolean = isShown();
    await zoomAsync(5);
    const again: boolean = isShown();
    await zoomAsync(0.25);

    expect([greatest, gone, again, percent(), unavailable()]).toEqual([["500%", [null, "true"]], false, true, "25%", ["true", null]]);
  });

  it("says no zoom of a page that went before the steps paused, and the next step on the new page once", async () => {
    await zoomAsync(1.5);
    await loadAsync("https://two.example/");
    await zoomAsync(1.25, true);
    await passAsync(10_000);
    const gone: number = said.length;
    await zoomAsync(1.5);
    await passAsync(10_000);

    expect([gone, said.map(t => t[0])]).toEqual([0, ["Zoom 150%."]]);
  });

  it("says no zoom of a page whose tab got another page before the steps paused", async () => {
    await zoomAsync(1.5);
    fixture.componentInstance.controller.set(new PaneController(new FakeWebViews().open("workspace-2")));
    await fixture.whenStable();
    await passAsync(10_000);

    expect(said).toEqual([]);
  });

  it("has Reset, with no fill or border, unavailable where the menu's is: at the default zoom, unless the page's site has that one as its own, and keeps the focus on it", async () => {
    const seen: unknown[] = [];
    const see = (): void => void seen.push(button("Reset").getAttribute("aria-disabled"));
    await zoomAsync(1.5);
    see();
    const style: CSSStyleDeclaration = getComputedStyle(button("Reset"));
    const [fill, border] = [ContrastFixture.parse(style.backgroundColor)[3], style.borderTopWidth];
    button("Reset").focus();
    await pressAsync("Reset");
    see();
    const focused: Element | null = document.activeElement;
    await pressAsync("Reset");
    await controller.useZoomsAsync(new WebViewZooms(1, new Map([["one.example", 1]])));
    await fixture.whenStable();
    see();
    await controller.useZoomsAsync(new WebViewZooms(1, new Map()));
    await fixture.whenStable();
    see();

    expect([seen, fill, border, focused]).toEqual([[null, "true", null, "true"], 0, "0px", button("Reset")]);
    expect(view.calls.filter(t => t.startsWith("setZoom "))).toEqual(["setZoom 1"]);
  });

  it("stays while the pointer or the keyboard's focus is on it, and goes 2 seconds after they leave", async () => {
    const seen: boolean[] = [];
    for (const [enter, leave] of [[(): void => point(1), (): void => void panel.dispatchEvent(new PointerEvent("pointerleave"))],
      [(): void => button("Zoom in").focus(), (): void => button("Zoom in").blur()]] as const) {
      await zoomAsync(controller.zoom === 1.5 ? 1.75 : 1.5);
      enter();
      await fixture.whenStable();
      await passAsync(10_000);
      seen.push(isShown());
      leave();
      await fixture.whenStable();
      await passAsync(1_999);
      seen.push(isShown());
      await passAsync(1);
      seen.push(isShown());
    }

    expect(seen).toEqual([true, true, false, true, true, false]);
  });

  it("goes though the mouse rests where it came, and stays once the mouse moves there, also only up or down", async () => {
    await zoomAsync(1.5);
    point(0);
    await fixture.whenStable();
    await passAsync(2_000);
    const rested: boolean = isShown();
    await zoomAsync(1.75);
    panel.dispatchEvent(new PointerEvent("pointermove", { movementY: -1 }));
    await fixture.whenStable();
    await passAsync(10_000);

    expect([rested, isShown()]).toEqual([false, true]);
  });

  it("zooms the page by the wheel over it with the zoom's modifier, and leaves any other turn alone", async () => {
    await zoomAsync(1.5);
    const turns: boolean[] = [];
    for (const [deltaY, isZoom] of [[-100, true], [-100, true], [100, true], [100, false], [-100, false], [0, true]] as const) {
      turns.push(turnWheel(deltaY, isZoom).defaultPrevented);
      await fixture.whenStable();
    }

    expect([turns, percent(), errors]).toEqual([[true, true, true, false, false, false], "175%", []]);
    expect(view.calls.filter(t => t.toLowerCase().includes("zoom"))).toEqual(["zoomIn", "zoomIn", "zoomOut"]);
  });

  it("leaves the focus where it is as it opens, as a button is pressed with the mouse and as it goes", async () => {
    find(".page").focus();
    await zoomAsync(1.5);
    const press: MouseEvent = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    button("Zoom in").dispatchEvent(press);
    await pressAsync("Zoom in");
    const pressed: Element | null = document.activeElement;
    await passAsync(2_000);

    expect([press.defaultPrevented, pressed, isShown(), document.activeElement, fixture.componentInstance.left]).toEqual([true, find(".page"), false, find(".page"), 0]);
  });

  it("gives the page the focus the engine took off it for a press on the panel, before the press ends or after, wherever it ends, and for no press elsewhere", async () => {
    const seen: number[] = [];
    const page: HTMLElement = find(".page");
    const mouse = (type: string, target: EventTarget): void => void target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    const see = (): void => void seen.push(fixture.componentInstance.left);
    const loseAsync = async (): Promise<void> => {
      page.blur();
      window.dispatchEvent(new FocusEvent("focus"));
      await passAsync(0);
    };
    await zoomAsync(1.5);

    page.focus();
    await loseAsync();
    mouse("mouseup", document);
    see();
    mouse("mousedown", button("Zoom in"));
    see();
    mouse("mouseup", document);
    see();
    page.focus();
    mouse("mousedown", button("Zoom in"));
    mouse("mouseup", button("Zoom in"));
    see();
    await loseAsync();
    see();
    page.focus();
    button("Reset").focus();
    window.dispatchEvent(new FocusEvent("focus"));
    await passAsync(0);
    see();
    page.focus();
    mouse("mousedown", page);
    mouse("mouseup", page);
    await loseAsync();
    see();

    expect(seen).toEqual([0, 0, 1, 1, 2, 2, 2]);
  });

  it("leaves the focus alone once it is gone, also after a press on it", async () => {
    await zoomAsync(1.5);
    find(".page").focus();
    button("Zoom in").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent("mouseup"));
    await passAsync(2_000);
    find(".page").blur();
    window.dispatchEvent(new FocusEvent("focus"));
    await passAsync(0);

    expect([isShown(), fixture.componentInstance.left]).toEqual([false, 0]);
  });

  it("forgets a press once it closes, so neither its end nor a later focus of the window moves the focus", async () => {
    await zoomAsync(1.5);
    find(".page").focus();
    button("Zoom in").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await passAsync(2_000);
    find(".page").blur();
    document.dispatchEvent(new MouseEvent("mouseup"));
    window.dispatchEvent(new FocusEvent("focus"));
    await passAsync(0);

    expect([isShown(), fixture.componentInstance.left]).toEqual([false, 0]);
  });

  it("gives the page the focus the engine took off it as it closes during a press", async () => {
    await zoomAsync(1.5);
    find(".page").focus();
    button("Zoom in").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    find(".page").blur();
    await passAsync(2_000);

    expect([isShown(), fixture.componentInstance.left]).toEqual([false, 1]);
  });

  it("gives the focus nowhere once its tab is gone, right after a press on it", async () => {
    await zoomAsync(1.5);
    find(".page").focus();
    button("Zoom in").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    document.dispatchEvent(new MouseEvent("mouseup"));
    find(".page").blur();
    window.dispatchEvent(new FocusEvent("focus"));
    fixture.destroy();
    vi.advanceTimersByTime(0);

    expect([errors, fixture.componentInstance.left]).toEqual([[], 0]);
  });

  it("gives the focus nowhere as it goes with its tab", async () => {
    const logged: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((...parts: unknown[]) => logged.push(...parts));
    await zoomAsync(1.5);
    button("Reset").focus();
    fixture.destroy();

    expect([logged, errors, fixture.componentInstance.left]).toEqual([[], [], 0]);
  });

  it("closes at once from Escape and from a click or Escape in the page, and gives the focus it held away", async () => {
    const seen: boolean[] = [];
    await zoomAsync(1.5);
    for (const reason of [WebViewDismissal.Click, WebViewDismissal.Escape]) {
      view.raiseDismissal(reason);
      await fixture.whenStable();
      seen.push(isShown());
      await zoomAsync(controller.zoom === 1.5 ? 1.75 : 1.5);
    }
    const unfocused: number = fixture.componentInstance.left;
    button("Reset").focus();
    button("Reset").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await fixture.whenStable();

    expect([seen, unfocused, isShown(), fixture.componentInstance.left, view.dismissalWatches]).toEqual([[false, false], 0, false, 1, 0]);
  });

  it("closes as another page loads, the page loads again, its tab goes behind or gets another page, and as something fills the screen", async () => {
    const seen: boolean[] = [];
    const checkAsync = async (change: () => unknown): Promise<void> => {
      await zoomAsync(controller.zoom === 1.5 ? 1.75 : 1.5);
      seen.push(isShown());
      change();
      await fixture.whenStable();
      seen.push(isShown());
    };

    await checkAsync(() => loadAsync("https://two.example/"));
    await checkAsync(() => loadAsync("https://two.example/", true));
    await checkAsync(() => fixture.componentInstance.isPageShown.set(false));
    fixture.componentInstance.isPageShown.set(true);
    await fixture.whenStable();
    await checkAsync(() => document.dispatchEvent(new Event("fullscreenchange")));
    await checkAsync(() => fixture.componentInstance.controller.set(new PaneController(new FakeWebViews().open("workspace-2"))));

    expect(seen).toEqual([true, false, true, false, true, false, true, false, true, false]);
  });

  it("stays as the page it shows ends loading", async () => {
    await loadAsync("https://one.example/", true);
    await zoomAsync(1.5);
    await loadAsync("https://one.example/");

    expect(isShown()).toBe(true);
  });

  it("shows for no zoom but the person's: not for a site's own, another tab's, a new default, a tab's from before it slept or one behind, which it only says", async () => {
    const seen: boolean[] = [];
    await zoomAsync(1.5, true);
    seen.push(isShown());
    await controller.useZoomsAsync(new WebViewZooms(1.25, new Map([["one.example", 2]])));
    await fixture.whenStable();
    seen.push(isShown());
    await controller.useZoomsAsync(new WebViewZooms(1.1, new Map()));
    await fixture.whenStable();
    seen.push(isShown());
    await controller.restoreZoomAsync(3);
    await fixture.whenStable();
    seen.push(isShown());
    await passAsync(500);
    const unsaid: number = said.length;
    fixture.componentInstance.isPageShown.set(false);
    await fixture.whenStable();
    await zoomAsync(4);
    await passAsync(500);

    expect([seen, unsaid, isShown(), said.map(t => t[0])]).toEqual([[false, false, false, false], 0, false, ["Zoom 400%."]]);
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    it(`lies 0.5rem inside the page's top right corner, keeps its size and place from 25% to 500%, and reads at 4.5:1, in ${mode}`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const rem: number = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      await zoomAsync(5);
      const widest: DOMRect = panel.getBoundingClientRect();
      const reset: DOMRect = button("Reset").getBoundingClientRect();
      await zoomAsync(0.25);
      const least: DOMRect = panel.getBoundingClientRect();
      const [out, number, zoomIn] = [button("Zoom out"), find(".nol-browser-zoom-percent"), button("Zoom in")].map(t => t.getBoundingClientRect());

      expect([widest.top, widest.right].map(t => Math.round(t * 100) / 100)).toEqual([30 + 0.5 * rem, 640 - 0.5 * rem]);
      expect([least.left, least.width, least.height]).toEqual([widest.left, widest.width, widest.height]);
      expect([out, number, zoomIn, reset].map(t => t?.left)).toEqual([out, number, zoomIn, reset].map(t => t?.left ?? 0).toSorted((a, b) => a - b));
      expect(new Set([out, zoomIn, reset].map(t => t === undefined ? 0 : Math.round((t.top + t.height / 2) * 10) / 10)).size).toBe(1);
      expect(ContrastFixture.ofText(find(".nol-browser-zoom-percent"))).toBeGreaterThanOrEqual(4.5);
    });

  for (const size of ["0.75rem", "1rem", "1.5rem"])
    it(`keeps its buttons in place at every zoom with text of ${size}`, async () => {
      panel.style.setProperty("--nol-text-panel", size);
      const places: Set<string> = new Set();
      for (const factor of [0.25, 1, 1.1, 1.75, 4, 5]) {
        await zoomAsync(factor);
        places.add(JSON.stringify([...panel.querySelectorAll("button")].map(t => t.getBoundingClientRect())));
        const number: HTMLElement = find(".nol-browser-zoom-percent");
        expect(number.scrollWidth).toBeLessThanOrEqual(number.clientWidth);
      }

      expect([getComputedStyle(find(".nol-browser-zoom-percent")).fontSize, places.size])
        .toEqual([`${String(Number.parseFloat(size) * Number.parseFloat(getComputedStyle(document.documentElement).fontSize))}px`, 1]);
    });

  it("stays inside a page 10rem wide, with its buttons whole", async () => {
    const rem: number = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    fixture.componentInstance.width.set(10 * rem);
    await zoomAsync(5);
    const drawn: DOMRect = panel.getBoundingClientRect();
    const buttons: readonly DOMRect[] = [...panel.querySelectorAll("button")].map(t => t.getBoundingClientRect());

    expect(button("Reset").getBoundingClientRect().left).toBe(button("Zoom out").getBoundingClientRect().left);
    expect([drawn.left >= 40, drawn.right <= 40 + 10 * rem]).toEqual([true, true]);
    expect(buttons.map(t => t.width > 0 && t.left >= drawn.left && t.right <= drawn.right && t.top >= drawn.top && t.bottom <= drawn.bottom)).toEqual([true, true, true]);
  });
});
