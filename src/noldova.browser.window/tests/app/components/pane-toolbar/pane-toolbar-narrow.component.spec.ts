/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BlockingState, PageBlocking } from "@noldova/browser.protocol";
import { WebViewDownloadState } from "@noldova/desktop.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PaneToolbarComponent } from "../../../../src/app/components/pane-toolbar/pane-toolbar.component.ts";
import { ViewStateEvent } from "../../../../src/app/models/view-state-event.ts";
import { Downloads } from "../../../../src/app/services/downloads.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { Resources } from "../../../../src/resources.ts";
import { DownloadValues } from "../../../fixtures/download-values.fixture.ts";
import { type FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [PaneToolbarComponent],
  template: `<div [style.width.px]="width()" [style.--nol-document-row-start.px]="rowStart()" [style.--nol-document-row-end.px]="rowEnd()"><nol-browser-toolbar [controller]="controller" [downloads]="downloads()" [blocking]="blocking" /></div>`
})
class HostComponent {
  public readonly width: WritableSignal<number> = signal(640);
  public readonly rowStart: WritableSignal<number | null> = signal(null);
  public readonly rowEnd: WritableSignal<number | null> = signal(null);
  public readonly downloads: WritableSignal<Downloads | null> = signal(null);
  public readonly blocking: PageBlocking = new PageBlocking("page", BlockingState.On, 0, [], BlockingState.On, false);
  public readonly view: FakeWebView = new FakeWebViews().open("workspace-1");
  public readonly controller: PaneController = new PaneController(this.view);
}

describe("PaneToolbarComponent in a very narrow pane", () => {
  const SHIELD: string = Resources.formatShield(new PageBlocking("page", BlockingState.On, 0, [], BlockingState.On, false));
  let context: WindowContext;
  let fixture: ComponentFixture<HostComponent>;
  let element: HTMLElement;

  function controls(): HTMLElement[] {
    return [...element.querySelectorAll<HTMLElement>(".nol-browser-toolbar-row button, .nol-browser-toolbar-mark")].filter(t => t.getClientRects().length > 0);
  }

  function names(): (string | null)[] {
    return controls().map(t => t.getAttribute("aria-label"));
  }

  function button(name: string): HTMLElement {
    const found: HTMLElement | undefined = controls().find(t => t.getAttribute("aria-label") === name);
    if (Object.isUndefined(found))
      throw new MissingPartError(name);
    return found;
  }

  function rows(): HTMLButtonElement[] {
    return [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-toolbar-menu button[nol-menu-item]")];
  }

  function nameOf(row: HTMLElement): string | undefined {
    return row.querySelector(".nol-menu-item-label")?.textContent?.trim();
  }

  async function pressRowAsync(name: string): Promise<void> {
    button("More").click();
    await vi.waitFor(() => expect(rows().length).toBeGreaterThan(0));
    rows().find(t => nameOf(t) === name)?.click();
    await fixture.whenStable();
  }

  async function loadAsync(url: string, canGoBack: boolean = true, canGoForward: boolean = true): Promise<void> {
    fixture.componentInstance.view.emit(new ViewStateEvent(url, "Page", true, canGoBack, canGoForward));
    fixture.componentInstance.view.emit(new ViewStateEvent(url, "Page", false, canGoBack, canGoForward));
    await fixture.whenStable();
  }

  async function downloadAsync(): Promise<void> {
    context.webViews.raiseDownload(DownloadValues.of(WebViewDownloadState.Completed));
    await fixture.whenStable();
  }

  async function offerPopupAsync(): Promise<void> {
    fixture.componentInstance.controller.offerPopup("https://ads.example.com/", null);
    await fixture.whenStable();
  }

  async function sizeAsync(width: number, panelSize?: number): Promise<void> {
    fixture.componentInstance.width.set(AppearanceFixture.toPixels(width, panelSize));
    // Without this, the sizes of a frame that is already being drawn can still be the old ones.
    await fixture.whenStable();
    await vi.waitFor(() => expect(element.querySelector(".nol-browser-toolbar-narrow") !== null).toBe(width < 16));
    await new Promise<void>(resolve => {
      const observer: ResizeObserver = new ResizeObserver(() => {
        observer.disconnect();
        resolve();
      });
      observer.observe(element);
    });
    await fixture.whenStable();
  }

  function expectInside(): void {
    const row: DOMRect = element.querySelector(".nol-browser-toolbar-row")?.getBoundingClientRect() ?? new DOMRect();
    const boxes: readonly DOMRect[] = controls().map(t => t.getBoundingClientRect());
    expect([boxes.every(t => t.left >= row.left && t.right <= row.right + 0.5), boxes.every((t, i) => i === 0 || t.left >= (boxes[i - 1]?.right ?? 0) - 0.5)]).toEqual([true, true]);
  }

  beforeEach(async () => {
    context = new WindowContext();
    AppearanceFixture.apply();
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.downloads.set(new Downloads(context, () => DownloadValues.page, () => undefined));
    fixture.autoDetectChanges();
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    fixture.destroy();
    AppearanceFixture.reset();
  });

  it("moves Forward into More, then Back, while the other controls leave no room for them, and brings them back with the room", async () => {
    await loadAsync("https://docs.example.com/");
    await sizeAsync(10);
    const plain: readonly unknown[] = names();
    await downloadAsync();
    const one: readonly unknown[] = names();
    await offerPopupAsync();
    const two: readonly unknown[] = names();
    expectInside();
    await sizeAsync(15.75);

    expect([plain, one, two, names()]).toEqual([
      ["Back", "Forward", "Reload", SHIELD, "More"],
      ["Back", "Reload", "Downloads", SHIELD, "More"],
      ["Reload", "Downloads", SHIELD, "Pop-up blocked", "More"],
      ["Back", "Forward", "Reload", "Downloads", SHIELD, "Pop-up blocked", "More"]
    ]);
  });

  for (const panelSize of [12, 13, 18])
    it(`keeps every control inside the row and clear of the others at each width from 10rem up, at the panel text size ${panelSize}`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light, panelSize);
      await loadAsync("http://docs.example.com/");
      await downloadAsync();
      await offerPopupAsync();

      for (const width of [10, 10.5, 11.5, 12, 13, 13.5, 15.75]) {
        await sizeAsync(width, panelSize);
        expectInside();
        expect(names().slice(-5)).toEqual(["Downloads", "Not secure", SHIELD, "Pop-up blocked", "More"]);
      }
    });

  it("keeps the room of the window's buttons free at both ends as the window's row, takes no room for them without it, and leaves only its empty parts to drag the window", async () => {
    await loadAsync("https://docs.example.com/");
    const insets = (): readonly number[] => {
      const [toolbar, boxes]: [DOMRect, readonly DOMRect[]] = [element.querySelector("nol-browser-toolbar")?.getBoundingClientRect() ?? new DOMRect(), controls().map(t => t.getBoundingClientRect())];
      return [(boxes[0]?.left ?? 0) - toolbar.left, toolbar.right - (boxes.at(-1)?.right ?? 0), toolbar.height].map(t => Math.round(t * 100) / 100);
    };
    const plain: readonly number[] = insets();
    fixture.componentInstance.rowStart.set(78);
    fixture.componentInstance.rowEnd.set(138);
    await fixture.whenStable();

    expect(insets()).toEqual([(plain[0] ?? 0) + 78, (plain[1] ?? 0) + 138, plain[2]]);
    expect(plain).toEqual([AppearanceFixture.toPixels(0.375), AppearanceFixture.toPixels(0.375), AppearanceFixture.toPixels(2.5)]);
    expect([...element.querySelectorAll(".nol-browser-toolbar-row > *")].filter(t => getComputedStyle(t).getPropertyValue("app-region") !== "no-drag")).toEqual([]);
  });

  for (const [at, start, end] of [["at its start", 138, 0], ["at its end", 0, 138], ["at both ends", 78, 138], ["at its start, wider than the pane,", 280, 0], ["at its end, wider than the pane,", 0, 280], ["at both ends, together wider than the pane,", 140, 140]] as const)
    it(`stands below the window's buttons ${at} with the pane's whole width where they leave it less than 16rem, every control and the opened field inside it, and beside them again once there is room or they go`, async () => {
      const place = (): readonly number[] => {
        const [pane, row]: [DOMRect, DOMRect] = [element.querySelector("nol-browser-toolbar")?.parentElement?.getBoundingClientRect() ?? new DOMRect(), element.querySelector(".nol-browser-toolbar-row")?.getBoundingClientRect() ?? new DOMRect()];
        return [row.top - pane.top, row.left - pane.left, pane.right - row.right].map(t => Math.round(t * 100) / 100);
      };
      const below: readonly number[] = [AppearanceFixture.toPixels(2.5), 0, 0];
      const field = (): DOMRect => element.querySelector(".nol-browser-toolbar-address")?.getBoundingClientRect() ?? new DOMRect();
      await loadAsync("http://docs.example.com/");
      await downloadAsync();
      await offerPopupAsync();
      fixture.componentInstance.rowStart.set(start);
      fixture.componentInstance.rowEnd.set(end);

      await sizeAsync(13.75);
      await vi.waitFor(() => expect(place()).toEqual(below));
      expectInside();
      expect(names().slice(-5)).toEqual(["Downloads", "Not secure", SHIELD, "Pop-up blocked", "More"]);
      await pressRowAsync("Edit address");
      await vi.waitFor(() => expect(field().width).toBeGreaterThan(AppearanceFixture.toPixels(12)));
      expect([field().top >= (element.querySelector("nol-browser-toolbar")?.getBoundingClientRect().top ?? 0) + AppearanceFixture.toPixels(2.5), place()]).toEqual([true, below]);
      await userEvent.keyboard("{Escape}");

      await sizeAsync(18);
      await vi.waitFor(() => expect(place()).toEqual(below));
      expect(field().width).toBeGreaterThan(0);
      await sizeAsync(40);
      await vi.waitFor(() => expect(place()).toEqual([0, start, end]));
      await sizeAsync(18);
      await vi.waitFor(() => expect(place()).toEqual(below));
      fixture.componentInstance.rowStart.set(0);
      fixture.componentInstance.rowEnd.set(0);
      await vi.waitFor(() => expect(place()).toEqual([0, 0, 0]));
      expectInside();
    });

  it("goes back and forward from More's rows, which come after Edit address and are unavailable without history there", async () => {
    await loadAsync("https://docs.example.com/");
    await downloadAsync();
    await offerPopupAsync();
    await sizeAsync(10);
    await pressRowAsync("Back");
    await pressRowAsync("Forward");
    const calls: readonly string[] = [...fixture.componentInstance.view.calls];
    await loadAsync("https://docs.example.com/", false, false);
    // The load took the page's blocked pop-up away.
    await offerPopupAsync();
    await pressRowAsync("");

    expect([calls, rows().slice(0, 4).map(t => [nameOf(t), t.getAttribute("aria-disabled")])])
      .toEqual([["back", "forward"], [["Edit address", null], ["Back", "true"], ["Forward", "true"], ["Copy address", null]]]);
    await userEvent.keyboard("{Escape}");
  });

  it("leaves the focus to Reload as the focused button goes into More, and elsewhere where it is", async () => {
    await loadAsync("https://docs.example.com/");
    await sizeAsync(10);
    button("Back").focus();
    await downloadAsync();
    const kept: Element | null = document.activeElement;
    const back: HTMLElement = button("Back");
    await offerPopupAsync();

    expect([kept === back, document.activeElement === button("Reload")]).toEqual([true, true]);
  });

  it("keeps the buttons' places while the address field shows across the row", async () => {
    await loadAsync("https://docs.example.com/");
    await downloadAsync();
    await sizeAsync(10);
    const before: readonly unknown[] = names();
    await pressRowAsync("Edit address");
    await vi.waitFor(() => expect(document.activeElement?.matches(".nol-browser-toolbar-field")).toBe(true));
    const during: readonly unknown[] = names();
    await userEvent.keyboard("{Escape}");
    await fixture.whenStable();

    expect([before, during, names()]).toEqual([["Back", "Reload", "Downloads", SHIELD, "More"], [], before]);
  });
});
