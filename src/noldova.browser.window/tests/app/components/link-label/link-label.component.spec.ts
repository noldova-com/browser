/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeDetectorRef, Component, type WritableSignal, inject, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LinkLabelComponent } from "../../../../src/app/components/link-label/link-label.component.ts";
import { ContrastFixture } from "../../../fixtures/contrast.fixture.ts";
import { type FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";

const TEA: string = "https://shops.example/tea";
const LONG: string = `https://shops.example/tea/${"leaves/".repeat(40)}by-post?sort=near`;

@Component({
  imports: [LinkLabelComponent],
  template: `<div #page style="position: fixed; left: 40px; top: 30px; anchor-name: --page" [style.width.px]="width()" [style.height.px]="300"></div>
    <nol-browser-link-label [view]="view()" [page]="page" anchor="--page" />`
})
class HostComponent {
  public readonly changes: ChangeDetectorRef = inject(ChangeDetectorRef);
  public readonly view: WritableSignal<FakeWebView | null> = signal(null);
  public readonly width: WritableSignal<number> = signal(600);
}

describe("LinkLabelComponent", () => {
  let fixture: ComponentFixture<HostComponent>;
  let label: HTMLElement;
  let view: FakeWebView;

  function rem(): number {
    return Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  }

  function box(): readonly number[] {
    const drawn: DOMRect = label.getBoundingClientRect();
    return [drawn.left, drawn.right, drawn.bottom, drawn.height].map(t => Math.round(t * 100) / 100);
  }

  // What the label draws: its characters that show whole, the dots of a cut, and a "|" for one of which only a part shows.
  function drawn(): string {
    const around: DOMRect = label.getBoundingClientRect();
    return [...label.querySelectorAll("span")].map(part => {
      if (part.classList.contains("nol-browser-link-label-dots"))
        return part.getBoundingClientRect().width > 0 ? "\u2026" : "";
      const text: ChildNode | null = part.firstChild;
      if (!(text instanceof Text))
        return "";
      const own: DOMRect = part.getBoundingClientRect();
      const left: number = Math.max(own.left, around.left);
      const right: number = Math.min(own.right, around.right);
      return Array.from(text.data, (character, index) => {
        const range: Range = document.createRange();
        range.setStart(text, index);
        range.setEnd(text, index + 1);
        const at: DOMRect = range.getBoundingClientRect();
        if (at.left >= left - 0.25 && at.right <= right + 0.25)
          return character;
        return at.right <= left + 0.25 || at.left >= right - 0.25 ? "" : "|";
      }).join("");
    }).join("");
  }

  async function resizeAsync(width: number): Promise<void> {
    fixture.componentInstance.width.set(width);
    await fixture.whenStable();
    // The engine tells a new size once in each frame: the page's first, then the label's.
    for (let frame: number = 0; frame < 3; frame++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      await fixture.whenStable();
    }
  }

  function isShown(): boolean {
    return label.matches(":popover-open");
  }

  async function showAsync(address: string, x: number | null = null, y: number = 0): Promise<void> {
    view.pointAt(address, x, y);
    await fixture.whenStable();
    vi.advanceTimersByTime(100);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fixture = TestBed.createComponent(HostComponent);
    view = new FakeWebViews().open("workspace-1");
    fixture.componentInstance.view.set(view);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const found: HTMLElement | null = element.querySelector<HTMLElement>("nol-browser-link-label");
    if (found === null)
      throw new Error("There is no label.");
    label = found;
  });

  afterEach(async () => {
    vi.useRealTimers();
    await ForcedColorsFixture.resetAsync();
    AppearanceFixture.reset();
    view.close();
  });

  it("shows a link's address in the page's bottom left corner after a very short moment, and goes at once", async () => {
    view.pointAt(TEA);
    await fixture.whenStable();
    vi.advanceTimersByTime(99);
    await fixture.whenStable();
    const early: boolean = isShown();
    vi.advanceTimersByTime(1);
    await fixture.whenStable();
    const shown = [isShown(), label.textContent, box()[0], box()[2], box()[3]];
    view.pointAt(null);
    await fixture.whenStable();

    expect(early).toBe(false);
    expect(shown).toEqual([true, "shops.example/tea", 40 + 0.375 * rem(), 330 - 0.375 * rem(), 1.5 * rem()]);
    expect(isShown()).toBe(false);
  });

  it("shows none of the links the mouse only passes over, and the next one at once while it shows", async () => {
    const seen: boolean[] = [];
    for (const name of ["a", "b", "c"]) {
      view.pointAt(`https://shops.example/${name}`, 10, 10);
      await fixture.whenStable();
      vi.advanceTimersByTime(60);
      await fixture.whenStable();
      seen.push(isShown());
      view.pointAt(null);
      await fixture.whenStable();
    }
    await showAsync(TEA, 10, 10);
    view.pointAt("https://shops.example/coffee", 11, 10);
    await fixture.whenStable();

    expect(seen).toEqual([false, false, false]);
    expect([isShown(), label.textContent]).toEqual([true, "shops.example/coffee"]);
  });

  it("waits for its parts while its page isn't drawn, and shows the address once it is", async () => {
    view.pointAt(TEA);
    await fixture.whenStable();
    fixture.componentInstance.changes.detach();
    vi.advanceTimersByTime(100);
    await fixture.whenStable();
    const undrawn = [isShown(), label.textContent];
    fixture.componentInstance.changes.reattach();
    await fixture.whenStable();

    expect(undrawn).toEqual([false, ""]);
    expect([isShown(), label.textContent, box()[0]]).toEqual([true, "shops.example/tea", 40 + 0.375 * rem()]);
  });

  it("counts the moment from when the mouse came to the link, not from its last move over it", async () => {
    for (let x: number = 0; x < 10; x++) {
      view.pointAt(TEA, x, 10);
      await fixture.whenStable();
      vi.advanceTimersByTime(10);
    }
    await fixture.whenStable();

    expect(isShown()).toBe(true);
  });

  it("moves to the right corner while the mouse is near the left one, and back", async () => {
    await showAsync(TEA, 20, 290);
    const near: readonly number[] = box();
    view.pointAt(TEA, 20, 100);
    await fixture.whenStable();

    expect([near[1], near[2]]).toEqual([640 - rem(), 330 - 0.375 * rem()]);
    expect(box()[0]).toBe(40 + 0.375 * rem());
  });

  it("cuts a long address in the middle within the page, so the website's name and the end show whole", async () => {
    await showAsync(LONG);
    const parts: readonly HTMLElement[] = [...label.querySelectorAll("span")];

    const [left, right = 0] = box();
    expect([left, right <= 640 - rem(), right > 640 - 2 * rem()]).toEqual([40 + 0.375 * rem(), true, true]);
    expect(parts.map(t => t.textContent)).toEqual(["", "shops.example", LONG.slice(21, -16), "", "y-post?sort=near"]);
    expect(getComputedStyle(parts[3] ?? label, "::before").content).toBe("\"\u2026\"");
    expect(drawn()).toMatch(/^shops\.example\/tea\/[a-z/]+\u2026y-post\?sort=near$/);
  });

  it("cuts right after a whole character, so the dots follow it with no space, and shows no dots once the address fits", async () => {
    await showAsync(LONG);
    const [, , start, dots] = [...label.querySelectorAll("span")];
    const text: ChildNode | null | undefined = start?.firstChild;
    if (start === undefined || dots === undefined || !(text instanceof Text))
      throw new Error("The label has no parts.");
    const range: Range = document.createRange();
    range.setStart(text, 0);
    const spaces: number[] = [];
    for (let width: number = 340; width < 400; width += 3) {
      fixture.componentInstance.width.set(width);
      view.pointAt(LONG, width, 0);
      await fixture.whenStable();
      const room: number = dots.getBoundingClientRect().left - start.getBoundingClientRect().left;
      spaces.push(Math.min(...Array.from(text.data, (_, index) => {
        range.setEnd(text, index);
        return Math.abs(room - range.getBoundingClientRect().width);
      })));
    }
    view.pointAt(TEA, 0, 0);
    await fixture.whenStable();

    expect(spaces).toHaveLength(20);
    expect(spaces.filter(t => t > 0.25)).toEqual([]);
    expect(drawn()).toBe("shops.example/tea");
  });

  it("keeps the address's last characters where only a part of its end fits, then the website's name alone, and no part of a character", async () => {
    const address: string = "https://shops.example/tea/leaves/spring-harvest-list.pdf";
    fixture.componentInstance.width.set(240);
    await showAsync(address);
    const seen: string[] = [];
    for (let x: number = 10; x < 124; x += 3) {
      view.pointAt(address, x, 290);
      await fixture.whenStable();
      seen.push(drawn());
    }
    const cutNames: readonly string[] = seen.filter(t => !t.startsWith("shops.example"));
    const cutEnds: readonly string[] = seen.filter(t => (t.split("\u2026")[1]?.length ?? 16) < 16);

    expect(seen.filter(t => t.includes("|"))).toEqual([]);
    expect(seen.filter(t => !address.endsWith(t.split("\u2026")[1] ?? "") || !address.slice(8).startsWith(t.split("\u2026")[0] ?? ""))).toEqual([]);
    expect(seen).toEqual(expect.arrayContaining(["shops.example\u2026.pdf", "shops.example\u2026t.pdf"]));
    expect(cutEnds.filter(t => t.split("\u2026")[0] !== "shops.example" && !t.endsWith("\u2026"))).toEqual([]);
    expect([cutNames.length > 0, cutNames.filter(t => !t.endsWith("\u2026"))]).toEqual([true, []]);
  });

  it("finds its place and its cut again as the page gets narrower and wider under a link that stays", async () => {
    const address: string = `${TEA}/leaves/spring-harvest-list.pdf`;
    await showAsync(address);
    const whole: string = drawn();
    await resizeAsync(220);
    const cut: string = drawn();
    const [, cutRight] = box();
    await resizeAsync(600);

    expect(whole).toBe(address.slice(8));
    expect(cut).toMatch(/^shops\.example.*\u2026.*\.pdf$/);
    expect(cutRight).toBeLessThanOrEqual(40 + 220 - rem());
    expect(drawn()).toBe(whole);
  });

  it("finds its place again beside the mouse as the page gets wider", async () => {
    fixture.componentInstance.width.set(300);
    await showAsync(LONG, 120, 290);
    const narrow: readonly number[] = box();
    await resizeAsync(500);

    expect(narrow[1]).toBeLessThanOrEqual(340 - rem());
    expect([box()[1], (box()[0] ?? 0) >= 160 + rem(), drawn().endsWith("\u2026y-post?sort=near")]).toEqual([540 - rem(), true, true]);
  });

  it("finds its cut again as the text gets larger and smaller", async () => {
    const address: string = `${TEA}/leaves/spring-harvest-list.pdf`;
    fixture.componentInstance.width.set(380);
    await showAsync(address);
    expect(drawn()).toBe(address.slice(8));
    const root: HTMLElement = document.documentElement;
    const before: string = root.style.fontSize;
    try {
      root.style.fontSize = "24px";
      await vi.waitFor(() => expect(drawn()).toMatch(/^shops\.example.*\u2026.*\.pdf$/));
      root.style.fontSize = before;
      await vi.waitFor(() => expect(drawn()).toBe(address.slice(8)));
    }
    finally {
      root.style.fontSize = before;
    }
  });

  it("finds its cut again in full screen as the window changes its size", async () => {
    await showAsync(TEA);
    view.turnFullScreen(true);
    await fixture.whenStable();
    const [, , start] = [...label.querySelectorAll("span")];
    if (start === undefined)
      throw new Error("The label has no path.");
    start.style.maxWidth = "0px";

    window.dispatchEvent(new Event("resize"));
    await fixture.whenStable();

    expect(drawn()).toBe("shops.example/tea");
  });

  it("keeps the website's name longest where there is room for little, and stays beside the mouse", async () => {
    fixture.componentInstance.width.set(300);
    await showAsync(LONG, 120, 290);

    const [left = 0, right = 0] = box();
    expect([left >= 160 + rem(), right <= 340 - rem(), right > 340 - 2 * rem()]).toEqual([true, true, true]);
    expect(drawn()).toMatch(/^shops\.example\u2026/);
  });

  it("shows over a page in full screen in the window's corner, again after full screen began, and back in the page's after it", async () => {
    await showAsync(TEA);
    const toggles = vi.spyOn(label, "togglePopover");

    view.turnFullScreen(true);
    await fixture.whenStable();
    toggles.mockClear();
    document.dispatchEvent(new Event("fullscreenchange"));
    const again = toggles.mock.calls.map(t => t[0]);
    const full: readonly number[] = box();
    view.turnFullScreen(false);
    await fixture.whenStable();

    expect(again).toEqual([false, true]);
    expect([full[0], full[2]]).toEqual([0.375 * rem(), innerHeight - 0.375 * rem()]);
    expect([box()[0], box()[2]]).toEqual([40 + 0.375 * rem(), 330 - 0.375 * rem()]);
  });

  it("stays hidden when full screen changes without a link", () => {
    const toggles = vi.spyOn(label, "togglePopover");

    document.dispatchEvent(new Event("fullscreenchange"));

    expect(toggles).not.toHaveBeenCalled();
  });

  it("takes no press, no wheel and no pointer's shape, and says nothing to a screen reader", async () => {
    await showAsync(TEA);
    const [left = 0, right = 0, bottom = 0] = box();
    const under: Element | null = document.elementFromPoint((left + right) / 2, bottom - 4);

    expect([label.contains(under), getComputedStyle(label).pointerEvents, label.getAttribute("aria-hidden")]).toEqual([false, "none", "true"]);
  });

  it("follows the view whose page shows, and hears none once no page does", async () => {
    await showAsync(TEA);
    const other: FakeWebView = new FakeWebViews().open("workspace-1");

    fixture.componentInstance.view.set(other);
    await fixture.whenStable();
    const watches = [view.linkWatches, other.linkWatches, isShown()];
    fixture.componentInstance.view.set(null);
    await fixture.whenStable();
    other.close();

    expect(watches).toEqual([0, 1, false]);
    expect(other.linkWatches).toBe(0);
  });

  it("ends its watch and its wait as it goes", async () => {
    view.pointAt(TEA);
    await fixture.whenStable();

    fixture.destroy();
    vi.advanceTimersByTime(0);

    expect([view.linkWatches, vi.getTimerCount()]).toEqual([0, 0]);
  });

  it("has a line and the system's colors in high contrast, at the same height", async () => {
    await ForcedColorsFixture.activateAsync();
    await showAsync(TEA);
    const style: CSSStyleDeclaration = getComputedStyle(label);

    expect([style.borderTopStyle, style.borderTopColor, style.backgroundColor, box()[3]])
      .toEqual(["solid", ForcedColorsFixture.resolve("CanvasText"), ForcedColorsFixture.resolve("Canvas"), 1.5 * rem()]);
  });

  it("shows nothing for an address it can't read", async () => {
    await showAsync("tea");

    expect(isShown()).toBe(false);
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("is readable on its own solid surface, with a shadow and no line, in %s", async mode => {
    AppearanceFixture.apply(DefaultTheme.theme, mode);
    await showAsync("http://shops.example/tea");
    const style: CSSStyleDeclaration = getComputedStyle(label);
    const ratios: readonly number[] = [...label.querySelectorAll("span")].map(t => ContrastFixture.ofText(t));

    expect(ratios.filter(t => t < 4.5)).toEqual([]);
    expect([style.borderTopWidth, style.boxShadow === "none"]).toEqual(["0px", false]);
  });
});
