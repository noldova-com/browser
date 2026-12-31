/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ErrorHandler, type Signal, type WritableSignal, signal, viewChild } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BlockedHost, BlockingState, Bookmark, ClosedPage, KeptTabGroup, PageBlocking, TypedAddressRefusal } from "@noldova/browser.protocol";
import { type WebViewNavigation, WebViewPermission, WebViewPermissionSetting, WebViewZooms } from "@noldova/desktop.protocol";
import { AnnouncementPoliteness, Announcer, ClipboardWriter, DefaultTheme, TextFieldComponent, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, ClipboardWriterFixture, PointerFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { PaneToolbarComponent } from "../../../../src/app/components/pane-toolbar/pane-toolbar.component.ts";
import { SiteDetail } from "../../../../src/app/models/site-detail.ts";
import { KeptGroupEntry } from "../../../../src/app/models/kept-group-entry.ts";
import { NewPageEntry } from "../../../../src/app/models/new-page-entry.ts";
import type { ViewEvent } from "../../../../src/app/models/view-event.ts";
import { ViewLoadFailureEvent } from "../../../../src/app/models/view-load-failure-event.ts";
import { ViewRefusalEvent } from "../../../../src/app/models/view-refusal-event.ts";
import { ViewStateEvent } from "../../../../src/app/models/view-state-event.ts";
import { ViewZoomEvent } from "../../../../src/app/models/view-zoom-event.ts";
import { Bookmarks } from "../../../../src/app/services/bookmarks.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { BookmarkAnswers } from "../../../fixtures/bookmark-answers.fixture.ts";
import { ContrastFixture } from "../../../fixtures/contrast.fixture.ts";
import { FakeWebView, FakeWebViews, WebViewValues } from "../../../fixtures/fake-web-views.fixture.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";
import { IconColorFixture } from "../../../fixtures/icon-color.fixture.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";
import { ZoomFixture } from "../../../fixtures/zoom.fixture.ts";

@Component({
  imports: [PaneToolbarComponent],
  template: `<div class="frame" style="margin-top: 20rem" [style.width.px]="width()"><nol-browser-toolbar [controller]="controller()" [openLink]="openLink()" [isBrowserApp]="isBrowserApp()" noticeId="notice-1" refusalId="refusal-1" [shownAddress]="shownAddress()" (addressEntered)="entered.push($event)"
    (entryLeft)="left = left + 1" (historyRequested)="histories = histories + 1" [bookmarks]="bookmarks()" [addBookmark]="addBookmark()" (bookmarksRequested)="shownBookmarks = shownBookmarks + 1" (clearBrowsingData)="cleared = cleared + 1" (findRequested)="findings = findings + 1" (popupOpened)="opened.push($event)"
    (popupsAllowed)="allowed.push($event)" [blocking]="blocking()" (blockingTurned)="turned.push($event)" (trackingTurned)="trackingTurned.push($event)" [listsClosed]="listsClosed()" [closedPages]="closedPages()" [closedGroups]="closedGroups()" [offersAllGroups]="offersAllGroups()"
    (closedPageRequested)="reopened.push($event.key)" (closedGroupRequested)="reopened.push($event)" (closedGroupsRequested)="reopened.push('all')" /></div>
    <div class="probe" style="background: var(--nol-input); border: 1px solid var(--nol-input-border); color: var(--nol-text-strong); outline: 1px solid var(--nol-accent)"></div>
    <div class="muted" style="color: var(--nol-text-muted); border-radius: var(--nol-radius-small); height: var(--nol-field-height)"></div>
    <div class="error" style="border: 1px solid var(--nol-error)"></div><div class="calm" style="background: var(--nol-hover); outline: 1px solid var(--nol-selected)"></div><h2 id="refusal-1">This workspace doesn't allow refused.example</h2>`
})
class HostComponent {
  public readonly width: WritableSignal<number> = signal(640);
  public readonly controller: WritableSignal<PaneController> = signal(new PaneController(null));
  public readonly isBrowserApp: WritableSignal<boolean> = signal(false);
  public readonly openLink: WritableSignal<((url: string) => Promise<void>) | null> = signal(null);
  public readonly shownAddress: WritableSignal<string | null> = signal(null);
  public readonly blocking: WritableSignal<PageBlocking | null> = signal(null);
  public readonly turned: boolean[] = [];
  public readonly trackingTurned: boolean[] = [];
  public readonly entered: string[] = [];
  public readonly opened: string[] = [];
  public readonly listsClosed: WritableSignal<boolean> = signal(false);
  public readonly offersAllGroups: WritableSignal<boolean> = signal(true);
  public readonly closedPages: WritableSignal<readonly NewPageEntry[]> = signal([]);
  public readonly closedGroups: WritableSignal<readonly KeptGroupEntry[]> = signal([]);
  public readonly reopened: string[] = [];
  public readonly allowed: string[] = [];
  public readonly bookmarks: WritableSignal<Bookmarks | null> = signal(null);
  public readonly addBookmark: WritableSignal<(() => Promise<Bookmark | null>) | null> = signal(null);
  public shownBookmarks: number = 0;
  public histories: number = 0;
  public cleared: number = 0;
  public left: number = 0;
  public findings: number = 0;
  public readonly toolbar: Signal<PaneToolbarComponent> = viewChild.required(PaneToolbarComponent);
}

@Component({ imports: [TextFieldComponent], template: `<input class="kit-field" nol-text-field type="text"><input class="kit-refused" nol-text-field type="text" aria-invalid="true">` })
class KitFieldsComponent {
}

describe("PaneToolbarComponent", () => {
  const LONG = `https://example.test/${"long-path/".repeat(40)}`;
  let fixture: ComponentFixture<HostComponent>;
  let element: HTMLElement;
  let views: FakeWebViews;
  let view: FakeWebView;
  let controller: PaneController;
  let errors: unknown[];
  let checkedErrors: number;
  let said: [string, AnnouncementPoliteness][];
  let groups: (string | undefined)[];
  let clipboard: ClipboardWriterFixture;

  function state(address: string, isLoading: boolean = false, canGoBack: boolean = false, canGoForward: boolean = false): ViewEvent {
    return new ViewStateEvent(address, "Page", isLoading, canGoBack, canGoForward);
  }

  function button(...names: string[]): HTMLButtonElement {
    const found: HTMLButtonElement | undefined = [...element.querySelectorAll<HTMLButtonElement>("button")]
      .find(t => names.includes(t.getAttribute("aria-label") ?? ""));
    if (found === undefined)
      throw new Error(`The toolbar has no ${names.join(" or ")} button.`);
    return found;
  }

  function field(): HTMLInputElement {
    const found: HTMLInputElement | null = element.querySelector<HTMLInputElement>("input.nol-browser-toolbar-field");
    if (found === null)
      throw new Error("The toolbar has no address field.");
    return found;
  }

  function expectErrors(expected: readonly unknown[]): void {
    expect(errors).toEqual(expected);
    checkedErrors = errors.length;
  }

  function tooltipNamed(name: string): HTMLElement {
    const shown: HTMLElement | undefined = [...document.querySelectorAll<HTMLElement>(".cdk-overlay-container nol-tooltip")].find(t => t.textContent?.trim() === name);
    if (shown === undefined)
      throw new Error(`No tooltip shows ${name}.`);
    return shown;
  }

  // Loads the address through the view, mounted as a view loads only once it is, so its history holds the page and a reload finds it, as in
  // Noldova Desktop.
  async function commitAsync(url: string): Promise<void> {
    view.mount(document.createElement("div"));
    await controller.navigateAsync(url);
    await fixture.whenStable();
    view.calls.length = 0;
  }

  async function showAsync(event: ViewEvent): Promise<void> {
    view.emit(event);
    await fixture.whenStable();
  }

  async function loadAsync(address: string): Promise<void> {
    view.emit(state(address, true));
    await showAsync(state(address));
  }

  function find(selector: string): HTMLElement {
    const found: HTMLElement | null = document.querySelector<HTMLElement>(selector);
    if (found === null)
      throw new Error(`The page has no ${selector}.`);
    return found;
  }

  function rem(pixels: number): number {
    return Math.round(pixels / AppearanceFixture.toPixels(1) * 10000) / 10000;
  }

  function labels(opened: readonly HTMLButtonElement[]): [string | undefined, string | undefined, string | null][] {
    return opened.map(t => [t.querySelector(".nol-menu-item-icon")?.textContent?.trim(), t.querySelector(".nol-menu-item-label")?.textContent?.trim(), t.getAttribute("aria-disabled")]);
  }

  function items(): HTMLButtonElement[] {
    return [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-toolbar-menu button[nol-menu-item]")];
  }

  function menuGroups(): string[][] {
    const found: string[][] = [[]];
    for (const part of document.querySelectorAll(".nol-browser-toolbar-menu :is(nol-menu-separator, .nol-menu-item-label)"))
      if (part.matches("nol-menu-separator"))
        found.push([]);
      else
        found.at(-1)?.push(part.textContent?.trim() ?? "");
    return found;
  }

  async function openMenuAsync(): Promise<HTMLButtonElement[]> {
    button("More").click();
    await fixture.whenStable();
    return items();
  }

  function zoomItems(): HTMLButtonElement[] {
    return [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-toolbar-zoom-menu button[nol-menu-item]")];
  }

  function trail(row: Element | undefined): string | undefined {
    return row?.querySelector(".nol-menu-item-shortcut")?.textContent?.trim();
  }

  function percent(row: Element | undefined): string | undefined {
    return row?.querySelector(".nol-menu-item-value")?.textContent?.trim();
  }

  async function openZoomAsync(): Promise<HTMLButtonElement[]> {
    (await openMenuAsync())[3]?.click();
    await fixture.whenStable();
    await vi.waitFor(() => expect(zoomItems().length).toBe(3));
    return zoomItems();
  }

  async function closeMenusAsync(): Promise<void> {
    for (let press = 0; press < 2 && items().length > 0; press++) {
      await userEvent.keyboard("{Escape}");
      await fixture.whenStable();
    }
    expect([items(), zoomItems()]).toEqual([[], []]);
  }

  async function shownZoomAsync(): Promise<string | undefined> {
    const shown: string | undefined = percent((await openMenuAsync())[3]);
    await closeMenusAsync();
    return shown;
  }

  async function measuredAsync(): Promise<void> {
    await new Promise<void>(resolve => {
      const observer: ResizeObserver = new ResizeObserver(() => {
        observer.disconnect();
        resolve();
      });
      observer.observe(find("nol-browser-toolbar"));
    });
    await fixture.whenStable();
  }

  function overlaps(first: DOMRect, second: DOMRect): boolean {
    return first.left < second.right - 0.5 && second.left < first.right - 0.5 && first.top < second.bottom - 0.5 && second.top < first.bottom - 0.5;
  }

  function hasTargetSize(target: DOMRect, others: readonly DOMRect[]): boolean {
    const size = 24;
    const isSmall = (box: DOMRect): boolean => box.width < size - 0.5 || box.height < size - 0.5;
    const centre = (box: DOMRect): [number, number] => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
    const [x, y] = centre(target);
    return !isSmall(target) || others.every(t => Math.hypot(Math.max(t.left - x, 0, x - t.right), Math.max(t.top - y, 0, y - t.bottom)) >= size / 2 &&
      (!isSmall(t) || Math.hypot(centre(t)[0] - x, centre(t)[1] - y) >= size));
  }

  beforeEach(async () => {
    errors = [];
    checkedErrors = 0;
    said = [];
    groups = [];
    clipboard = new ClipboardWriterFixture();
    AppearanceFixture.apply();
    TestBed.configureTestingModule({
      providers: [
        { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
        { provide: ClipboardWriter, useValue: clipboard }
      ]
    });
    const announcer: Announcer = TestBed.inject(Announcer);
    const announce = announcer.announce.bind(announcer);
    vi.spyOn(announcer, "announce").mockImplementation((message, politeness, options) => {
      said.push([message, politeness]);
      groups.push(options?.group);
      announce(message, politeness, options);
    });
    views = new FakeWebViews();
    view = views.open("workspace-1");
    controller = new PaneController(view);
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.controller.set(controller);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const native: unknown = fixture.nativeElement;
    if (!(native instanceof HTMLElement))
      throw new Error("The fixture has no element.");
    element = native;
  });

  afterEach(async () => {
    try {
      vi.restoreAllMocks();
      (await AppearanceFixture.parkPointerAsync()).remove();
    }
    finally {
      // Vitest skips Angular's own reset after a hook that rejects, so the next test could not configure its module.
      fixture.destroy();
      TestBed.resetTestingModule();
      AppearanceFixture.reset();
      await Promise.all([ForcedColorsFixture.resetAsync(), ZoomFixture.resetAsync()]);
    }
    expect(errors.slice(checkedErrors)).toEqual([]);
  });

  it("names its buttons and leaves the ones with nothing to do focusable but unavailable", () => {
    expect([button("Back"), button("Forward"), button("Reload", "Stop")].map(t => [t.getAttribute("aria-label"), t.getAttribute("aria-disabled"), t.disabled]))
      .toEqual([["Back", "true", false], ["Forward", "true", false], ["Reload", "true", false]]);
    expect(element.querySelector("[role=toolbar]")?.getAttribute("aria-label")).toBe("Page");
    expect([field().value, field().getAttribute("aria-label")]).toEqual(["", "Address"]);
  });

  it("does nothing for an unavailable button", async () => {
    button("Back").click();
    button("Forward").click();
    button("Reload", "Stop").click();
    await fixture.whenStable();

    expect([view.calls, errors]).toEqual([[], []]);
  });

  it("does nothing for the reload key without a page", async () => {
    fixture.componentInstance.toolbar().reloadPage();
    await fixture.whenStable();

    expect([view.calls, errors]).toEqual([[], []]);
  });

  it("does nothing for back and forward asked for without its buttons, where the page has no history", async () => {
    fixture.componentInstance.toolbar().goBack();
    fixture.componentInstance.toolbar().goForward();
    await fixture.whenStable();

    expect([view.calls, errors]).toEqual([[], []]);
  });

  it("goes back and forward while the page has history there", async () => {
    await showAsync(state("https://one.example/", false, true, true));

    button("Back").click();
    button("Forward").click();
    await fixture.whenStable();

    expect([button("Back").getAttribute("aria-disabled"), button("Forward").getAttribute("aria-disabled")]).toEqual([null, null]);
    expect(view.calls).toEqual(["back", "forward"]);
  });

  it("turns Reload into Stop in the same place while the page loads, with no progress bar", async () => {
    await commitAsync("https://one.example/");
    const reload = button("Reload", "Stop");
    await showAsync(state("https://one.example/", true));

    expect([button("Reload", "Stop"), reload.getAttribute("aria-label"), reload.textContent?.trim(), reload.getAttribute("aria-disabled"), element.querySelector("nol-progress")])
      .toEqual([reload, "Stop", "close", null, null]);
    reload.click();
    await showAsync(state("https://one.example/"));

    expect([reload.getAttribute("aria-label"), reload.textContent?.trim()]).toEqual(["Reload", "refresh"]);
    reload.click();
    await fixture.whenStable();

    expect(view.calls).toEqual(["stop", "reload"]);
  });

  it("says politely once that the page is loading and once that it has loaded, by its title or else its address, without taking focus", async () => {
    const before = document.activeElement;
    view.emit(state("https://one.example/", true));
    await showAsync(state("https://one.example/", true));
    await showAsync(state("https://one.example/"));
    await showAsync(state("https://one.example/"));
    view.emit(new ViewStateEvent("https://two.example/", "", true, true, false));
    await showAsync(new ViewStateEvent("https://two.example/", "", false, true, false));

    expect([said, document.activeElement]).toEqual([[
      ["Loading the page.", AnnouncementPoliteness.Polite], ["Page loaded.", AnnouncementPoliteness.Polite],
      ["Loading the page.", AnnouncementPoliteness.Polite], ["https://two.example/ loaded.", AnnouncementPoliteness.Polite]
    ], before]);
    expect([new Set(groups).size, groups[0]?.endsWith("-load")]).toEqual([1, true]);
  });

  it("says the load stopped when the person stops it, and that the next load's page loaded", async () => {
    await showAsync(state("https://one.example/", true));

    button("Reload", "Stop").click();
    await showAsync(state("https://one.example/"));
    await showAsync(state("https://two.example/", true));
    await showAsync(state("https://two.example/"));

    expect([view.calls, said.map(t => t[0])]).toEqual([["stop"], ["Loading the page.", "Stopped loading the page.", "Loading the page.", "Page loaded."]]);
  });

  it("says the load stopped when a new tab's first load ends without a page", async () => {
    await showAsync(new ViewStateEvent("about:blank", "", true, false, false));
    await showAsync(new ViewStateEvent("about:blank", "", false, false, false));

    expect(said.map(t => t[0])).toEqual(["Loading the page.", "Stopped loading the page."]);
  });

  for (const from of ["about:blank", "https://one.example/"])
    it(`keeps Stop and says nothing between a load and the one it led to, from ${from}, and says the stop once when the person presses it there`, async () => {
      controller.onRefusedRedirect(() => true);
      await showAsync(new ViewStateEvent(from, "", false, false, false));
      await controller.navigateAsync("https://two.example/");
      said.length = 0;
      const leadAsync = async (): Promise<string | null> => {
        await showAsync(new ViewStateEvent(from, "", true, false, false));
        view.emit(new ViewRefusalEvent("https://www.two.example/", "https://www.two.example", true));
        await showAsync(new ViewStateEvent(from, "", false, false, false));
        return button("Reload", "Stop").getAttribute("aria-label");
      };

      const between: readonly unknown[] = [await leadAsync(), said.map(t => t[0])];
      await showAsync(state("https://www.two.example/", true));
      await showAsync(state("https://www.two.example/"));
      const whole: readonly string[] = said.map(t => t[0]);
      said.length = 0;
      await showAsync(new ViewStateEvent(from, "", false, false, false));
      await controller.navigateAsync("https://two.example/");
      said.length = 0;
      await leadAsync();
      button("Reload", "Stop").click();
      await showAsync(new ViewStateEvent(from, "", false, false, false));

      expect([between, whole]).toEqual([["Stop", ["Loading the page."]], ["Loading the page.", "Page loaded."]]);
      expect([said.map(t => t[0]), view.calls.at(-1), button("Reload", "Stop").getAttribute("aria-label")]).toEqual([["Loading the page.", "Stopped loading the page."], "stop", "Reload"]);
    });

  it("keeps Stop and says nothing between a load and the one it led to while the page before still loaded as the first one started, over two such steps", async () => {
    for (const url of ["https://two.example/", "https://three.example/", "https://four.example/"])
      views.script(url, { kind: "unheard" });
    controller.onRefusedRedirect(() => true);
    await showAsync(state("https://one.example/", true));
    const waits: (string | null)[] = [];

    await controller.navigateAsync("https://two.example/");
    view.emit(new ViewRefusalEvent("https://three.example/", "https://three.example", true));
    await showAsync(state("https://one.example/"));
    waits.push(button("Reload", "Stop").getAttribute("aria-label"));
    await controller.navigateAsync("https://three.example/");
    await showAsync(state("https://one.example/", true));
    view.emit(new ViewRefusalEvent("https://four.example/", "https://four.example", true));
    await controller.navigateAsync("https://four.example/");
    await showAsync(state("https://one.example/"));
    waits.push(button("Reload", "Stop").getAttribute("aria-label"));
    const between: readonly string[] = said.map(t => t[0]);
    await showAsync(state("https://four.example/", true));
    await showAsync(state("https://four.example/"));

    expect([waits, between, said.map(t => t[0])]).toEqual([["Stop", "Stop"], ["Loading the page."], ["Loading the page.", "Page loaded."]]);
  });

  it("says the page loaded when a Stop the person pressed failed, and hands the failure to the error handler", async () => {
    const failure = new Error("The bridge is gone.");
    await showAsync(state("https://one.example/", true));
    view.failNextCall(failure);

    button("Reload", "Stop").click();
    await vi.waitFor(() => expectErrors([failure]));
    await showAsync(state("https://one.example/"));

    expect(said.map(t => t[0])).toEqual(["Loading the page.", "Page loaded."]);
  });

  it("keeps a later Stop standing when an earlier one fails after it", async () => {
    const failure = new Error("The bridge is gone.");
    const first = Promise.withResolvers<WebViewNavigation>();
    const second = Promise.withResolvers<WebViewNavigation>();
    vi.spyOn(controller, "stopAsync").mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await showAsync(state("https://one.example/", true));

    button("Reload", "Stop").click();
    button("Reload", "Stop").click();
    first.reject(failure);
    await vi.waitFor(() => expectErrors([failure]));
    await showAsync(state("https://one.example/"));
    second.resolve(WebViewValues.started);

    expect(said.map(t => t[0])).toEqual(["Loading the page.", "Stopped loading the page."]);
  });

  it("forgets a Stop pressed in another tab once the controller changes", async () => {
    await showAsync(state("https://one.example/", true));
    button("Reload", "Stop").click();
    const next = new FakeWebViews().open("workspace-2");
    const following = new PaneController(next);
    next.emit(state("https://two.example/", true));
    fixture.componentInstance.controller.set(following);
    await fixture.whenStable();
    said.length = 0;

    next.emit(state("https://two.example/"));
    await fixture.whenStable();

    expect(said.map(t => t[0])).toEqual(["Page loaded."]);
  });

  it("says nothing of a load that fails, or of another tab's page that is already loading", async () => {
    view.emit(state("https://one.example/", true));
    await showAsync(new ViewLoadFailureEvent("https://one.example/", -105, "The server's address wasn't found."));
    said.length = 0;
    const next = new FakeWebViews().open("workspace-2");
    const following = new PaneController(next);
    next.emit(state("https://two.example/", true));
    fixture.componentInstance.controller.set(following);
    await fixture.whenStable();

    expect([said, button("Reload", "Stop").getAttribute("aria-label")]).toEqual([[], "Stop"]);
  });

  it("reloads a page whose load failed", async () => {
    await commitAsync("https://one.example/");
    await showAsync(new ViewLoadFailureEvent("https://one.example/", -105, "No answer"));
    button("Reload", "Stop").click();
    await fixture.whenStable();

    expect([button("Reload", "Stop").getAttribute("aria-disabled"), view.calls]).toEqual([null, ["reload"]]);
  });

  it("loads a crashed page's address again, which the view doesn't reload", async () => {
    await showAsync(state("https://one.example/", false));
    view.crash();
    await fixture.whenStable();
    button("Reload", "Stop").click();

    await vi.waitFor(() => expect(view.calls).toEqual(["reload", "navigate https://one.example/"]));
  });

  it("hands a failed call to the error handler", async () => {
    const failure = new Error("The bridge is gone.");
    await showAsync(state("https://one.example/", false, true));
    view.failNextCall(failure);

    button("Back").click();
    await vi.waitFor(() => expectErrors([failure]));
  });

  it("draws an https page's host and path over the field, after a lock, without the scheme, and the whole address once the person edits it", async () => {
    await showAsync(state("https://docs.example.com/pricing?plan=team"));
    const glyph = (): string | undefined => element.querySelector(".nol-browser-toolbar-address > .nol-browser-toolbar-glyph")?.textContent?.trim();
    const drawn = (): (string | undefined)[] => [element.querySelector(".nol-browser-toolbar-host")?.textContent, element.querySelector(".nol-browser-toolbar-path")?.textContent];

    expect([glyph(), drawn(), field().value, getComputedStyle(field()).color]).toEqual(["lock", ["docs.example.com", "/pricing?plan=team"], "https://docs.example.com/pricing?plan=team", "rgba(0, 0, 0, 0)"]);
    await userEvent.click(field());
    await fixture.whenStable();

    expect([drawn(), field().selectionStart, field().selectionEnd, getComputedStyle(field()).color]).toEqual([[undefined, undefined], 0, field().value.length, getComputedStyle(find(".probe")).color]);
    await userEvent.click(field());

    expect(field().selectionStart).toBe(field().selectionEnd);
    field().blur();
    await showAsync(state("about:srcdoc"));

    expect([glyph(), drawn(), field().value, element.querySelector(".nol-browser-toolbar-security")]).toEqual([undefined, [undefined, undefined], "about:srcdoc", null]);
  });

  it("shows just the decoded name of a saved page in the address field and its label", async () => {
    await showAsync(state("file:///A%20page%23one.html#section"));
    expect([field().value, field().getAttribute("aria-label")]).toEqual(["A page#one.html#section", "A page#one.html#section"]);
    expect(element.querySelector(".nol-browser-toolbar-security")).toBeNull();
  });

  it("selects the whole address again when the page's own comes into a field the person is in, and leaves a text they already typed", async () => {
    await showAsync(state("https://one.example/"));
    await userEvent.click(field());
    const long: string = `https://two.example/${"page/".repeat(80)}`;
    await showAsync(state(long));

    expect([field().value, field().selectionStart, field().selectionEnd, field().scrollLeft]).toEqual([long, 0, long.length, 0]);
    field().scrollLeft = field().scrollWidth;
    await showAsync(state(`${long}end`));

    expect([field().value, field().selectionStart, field().selectionEnd, field().scrollLeft]).toEqual([`${long}end`, 0, long.length + 3, 0]);
    await userEvent.keyboard("rust book");
    await showAsync(state("https://three.example/"));

    expect([field().value, field().selectionStart, field().selectionEnd]).toEqual(["rust book", 9, 9]);
  });

  it("leaves the field empty for a new view's start at about:blank, as when it never heard that start", async () => {
    const unheard: string = field().value;
    await showAsync(new ViewStateEvent("about:blank", "about:blank", false, false, false));

    expect([unheard, field().value, field().getAttribute("aria-label")]).toEqual(["", "", "Address"]);
  });

  it("shows the address, and marks an http page as not secure", async () => {
    await showAsync(state("http://plain.example/page"));
    const mark: HTMLElement = find(".nol-browser-toolbar-security");

    expect([field().value, field().getAttribute("aria-label"), mark.lastChild?.textContent?.trim()]).toEqual(["http://plain.example/page", "http://plain.example/page", "Not secure"]);
    expect(field().getAttribute("aria-describedby")).toBe(mark.id);
    const markBox = mark.getBoundingClientRect();
    const fieldBox = field().getBoundingClientRect();
    const middle = (markBox.top + markBox.bottom) / 2;

    expect([markBox.right <= fieldBox.left, middle > fieldBox.top && middle < fieldBox.bottom]).toEqual([true, true]);
    await showAsync(state("https://secure.example/page"));

    expect([field().value, element.querySelector(".nol-browser-toolbar-security"), field().hasAttribute("aria-describedby")]).toEqual(["https://secure.example/page", null, false]);
  });

  it("cuts a long address with an ellipsis and shows all of it in a tooltip below the field", async () => {
    await showAsync(state(LONG));
    await measuredAsync();

    const path = find(".nol-browser-toolbar-path");
    const style = getComputedStyle(path);

    expect([path.hasAttribute("data-truncates"), style.textOverflow, style.whiteSpace, path.scrollWidth > path.clientWidth, getComputedStyle(field()).textOverflow])
      .toEqual([true, "ellipsis", "nowrap", true, "ellipsis"]);
    expect(field().getAttribute("aria-label")).toBe(LONG);
    await PointerFixture.hoverAsync(field());
    const tooltip: HTMLElement = await vi.waitFor(() => tooltipNamed(LONG));

    expect(tooltip.getBoundingClientRect().top).toBeGreaterThanOrEqual(find(".nol-browser-toolbar-address").getBoundingClientRect().bottom - 0.5);
  });

  it("is one tab stop that the arrow keys move along", async () => {
    await showAsync(state("https://one.example/", false, true, true));
    const buttons = [button("Back"), button("Forward"), button("Reload", "Stop")];

    expect(buttons.map(t => t.tabIndex)).toEqual([0, -1, -1]);
    button("Back").focus();
    await userEvent.keyboard("{ArrowRight}");
    await fixture.whenStable();

    expect([document.activeElement, buttons.map(t => t.tabIndex)]).toEqual([button("Forward"), [-1, 0, -1]]);
  });

  it("ends the row with More, its own tab stop after the address field, with a tooltip below it", async () => {
    await showAsync(state("https://one.example/"));
    field().focus();
    await userEvent.tab();
    await fixture.whenStable();

    expect([document.activeElement, button("More").getAttribute("aria-label"), button("More").tabIndex, button("More").getAttribute("aria-haspopup")]).toEqual([button("More"), "More", 0, "menu"]);
    await PointerFixture.hoverAsync(button("More"));
    const tip: HTMLElement = await vi.waitFor(() => tooltipNamed("More"));

    expect([tip.textContent?.trim(), tip.getBoundingClientRect().top >= button("More").getBoundingClientRect().bottom - 0.5, button("More").textContent?.trim()]).toEqual(["More", true, "more_horiz"]);
  });

  it("opens Copy address, Open in external browser, Find on page, Zoom, Developer tools, Bookmarks, History, Clear browsing data and Settings under More, each with its glyph", async () => {
    fixture.componentInstance.openLink.set(() => Promise.resolve());
    await loadAsync("https://one.example/");

    const opened = await openMenuAsync();

    expect(labels(opened)).toEqual([
      ["content_copy", "Copy address", null],
      ["open_in_new", "Open in external browser", null],
      ["find_in_page", "Find on page", null],
      ["zoom_in", "Zoom", null],
      ["code", "Developer tools", null],
      ["bookmarks", "Bookmarks", null],
      ["history", "History", null],
      ["delete_sweep", "Clear browsing data…", null],
      ["settings", "Settings", null]
    ]);
    const panel = find(".nol-browser-toolbar-menu").getBoundingClientRect();
    expect(panel.top).toBeGreaterThanOrEqual(button("More").getBoundingClientRect().bottom - 0.5);
    AppearanceFixture.expectPixels(panel.right, button("More").getBoundingClientRect().right);
    await userEvent.keyboard("{Escape}");
    await fixture.whenStable();

    expect([items(), document.activeElement]).toEqual([[], button("More")]);
  });

  it("parts More into the page's own rows, what the person saved and the browser's, in one order at each width and in each app, and names no other browser in an app that is one", async () => {
    const seen: string[][][] = [];
    fixture.componentInstance.openLink.set(() => Promise.resolve());
    fixture.componentInstance.addBookmark.set(() => Promise.resolve(null));
    await loadAsync("https://one.example/");

    for (const [isBrowserApp, width] of [[false, 16], [false, 15.75], [true, 16], [true, 15.75]] as const) {
      fixture.componentInstance.isBrowserApp.set(isBrowserApp);
      await sizeAsync(width);
      await openMenuAsync();
      seen.push(menuGroups());
      await closeMenusAsync();
    }

    const saved: string[] = ["Bookmarks", "History"];
    const browser: string[] = ["Clear browsing data…", "Settings"];
    expect(seen).toEqual([
      [["Copy address", "Open in external browser", "Find on page", "Zoom", "Developer tools"], saved, browser],
      [["Edit address", "Copy address", "Open in external browser", "Find on page", "Zoom", "Add to bookmarks", "Developer tools"], saved, browser],
      [["Copy address", "Find on page", "Zoom", "Developer tools"], saved, browser],
      [["Edit address", "Copy address", "Find on page", "Zoom", "Add to bookmarks", "Developer tools"], saved, browser]
    ]);
  });

  it("lists Recently closed in the person's own tabs, unavailable with nothing in it, with the groups by their colors and numbers, All closed groups and the tabs, each of which it asks for", async () => {
    const openClosedAsync = async (): Promise<readonly HTMLElement[]> => {
      (await openMenuAsync()).find(t => t.textContent?.includes("Recently closed"))?.click();
      await fixture.whenStable();
      return [...document.querySelectorAll<HTMLElement>(".nol-browser-closed-menu button[nol-menu-item]")];
    };
    const namesOf = (rows: readonly HTMLElement[]): readonly (string | undefined)[] => rows.map(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim());
    await loadAsync("https://one.example/");
    fixture.componentInstance.listsClosed.set(true);
    const isEmpty: string | null | undefined = (await openMenuAsync()).find(t => t.textContent?.includes("Recently closed"))?.getAttribute("aria-disabled");
    await closeMenusAsync();
    const pages: readonly ClosedPage[] = Array.from({ length: 9 }, (_, index) => new ClosedPage(`tab-${index}`, `https://c${index}.example/`, `Tab ${index}`, index === 0 ? "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" : null));
    const images: ReadonlyMap<string, string> = new Map<string, string>();
    fixture.componentInstance.closedPages.set(pages.map(t => NewPageEntry.of(t, images)));
    fixture.componentInstance.closedGroups.set([new KeptGroupEntry(new KeptTabGroup("garden", "Garden", "Green", pages.slice(0, 2), 5), images)]);
    await fixture.whenStable();
    const rows: readonly HTMLElement[] = await openClosedAsync();
    const heads: readonly (string | undefined)[] = [...document.querySelectorAll(".nol-browser-closed-menu nol-menu-group")].map(t => t.getAttribute("label") ?? t.textContent?.trim().split(" ").at(0));
    const seen: readonly unknown[] = [isEmpty, namesOf(rows), rows.at(0)?.querySelector(".nol-menu-item-value")?.textContent?.trim(), rows.filter(t => !Object.isNull(t.querySelector("img"))).length, heads.length,
      document.querySelectorAll(".nol-browser-closed-menu nol-menu-separator").length];
    rows.at(0)?.click();
    (await openClosedAsync()).at(1)?.click();
    (await openClosedAsync()).at(2)?.click();
    fixture.componentInstance.offersAllGroups.set(false);
    fixture.componentInstance.closedPages.set([]);
    await fixture.whenStable();
    const onlyGroups: readonly unknown[] = namesOf(await openClosedAsync());

    expect([seen, onlyGroups, fixture.componentInstance.reopened]).toEqual([["true", ["Garden", "All closed groups", ...pages.map(t => t.title)], "2", 1, 2, 1], ["Garden"], ["garden", "all", "tab-0"]]);
  });

  it("opens the menu from the keyboard, with Enter or Down, with the focus on its first item", async () => {
    await loadAsync("https://one.example/");

    for (const key of ["{Enter}", "{ArrowDown}"]) {
      button("More").focus();
      await userEvent.keyboard(key);
      await fixture.whenStable();

      await vi.waitFor(() => expect([key, items().length, document.activeElement]).toEqual([key, 9, items()[0]]));
      await userEvent.keyboard("{Escape}");
      await fixture.whenStable();
      expect([key, items(), document.activeElement]).toEqual([key, [], button("More")]);
    }
  });

  it("keeps unavailable items focusable by the arrow keys, marked unavailable, and does nothing for them", async () => {
    button("More").focus();
    await userEvent.keyboard("{Enter}");
    await fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(items()[0]));

    await userEvent.keyboard("{ArrowDown}");

    expect([document.activeElement === items()[1], items().map(t => t.getAttribute("aria-disabled"))]).toEqual([true, ["true", "true", "true", null, "true", null, null, null, null]]);
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{ArrowUp}{Enter}");
    await fixture.whenStable();

    expect([said, errors]).toEqual([[], []]);
    await userEvent.keyboard("{Escape}");
    await fixture.whenStable();

    expect([items(), document.activeElement]).toEqual([[], button("More")]);
  });

  it("copies the shown page's address through the window's clipboard, says so politely and gives the focus back to More", async () => {
    await loadAsync("https://one.example/page");
    button("More").focus();
    await userEvent.keyboard("{ArrowDown}");
    await vi.waitFor(() => expect(document.activeElement).toBe(items()[0]));

    await userEvent.keyboard("{Enter}");
    await fixture.whenStable();

    await vi.waitFor(() => expect(said.at(-1)).toEqual(["Address copied.", AnnouncementPoliteness.Polite]));
    expect([clipboard.texts, items(), document.activeElement, errors]).toEqual([["https://one.example/page"], [], button("More"), []]);
  });

  it("says the address wasn't copied when the window's clipboard refuses it", async () => {
    clipboard.answer = () => Promise.resolve(false);
    await loadAsync("https://one.example/page");

    (await openMenuAsync())[0]?.click();
    await fixture.whenStable();

    await vi.waitFor(() => expect(said.at(-1)).toEqual(["The address wasn't copied.", AnnouncementPoliteness.Polite]));
    expect([clipboard.texts, errors]).toEqual([["https://one.example/page"], []]);
  });

  it("opens the shown page in the external browser through the window part's link call", async () => {
    const opened: string[] = [];
    fixture.componentInstance.openLink.set(url => {
      opened.push(url);
      return Promise.resolve();
    });
    await loadAsync("http://plain.example/");

    (await openMenuAsync())[1]?.click();
    await fixture.whenStable();

    await vi.waitFor(() => expect(opened).toEqual(["http://plain.example/"]));
    expect([view.calls, errors]).toEqual([[], []]);
  });

  it("asks the page to clear its workspace's browsing data, and gives the focus back to More", async () => {
    await loadAsync("https://one.example/");
    button("More").focus();
    await userEvent.keyboard("{ArrowUp}");
    await vi.waitFor(() => expect(document.activeElement).toBe(items()[8]));
    await userEvent.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(items()[7]);

    await userEvent.keyboard("{Enter}");
    await fixture.whenStable();

    expect([fixture.componentInstance.cleared, items(), document.activeElement, errors]).toEqual([1, [], button("More"), []]);
  });

  it("asks for the Bookmarks page, also without a page", async () => {
    (await openMenuAsync())[5]?.click();
    await fixture.whenStable();

    expect([fixture.componentInstance.shownBookmarks, items(), errors]).toEqual([1, [], []]);
  });

  async function keepAsync(kept: readonly Bookmark[] = []): Promise<BookmarkAnswers> {
    const runtime: BookmarkAnswers = new BookmarkAnswers(new WindowContext(), kept);
    const bookmarks: Bookmarks = new Bookmarks(runtime.context);
    fixture.componentInstance.bookmarks.set(bookmarks);
    fixture.componentInstance.addBookmark.set(() => bookmarks.addPageAsync(controller.status.url, controller.status.title, null));
    await vi.waitFor(() => expect(bookmarks.isRead()).toBe(true));
    await fixture.whenStable();
    return runtime;
  }

  function box(): HTMLElement | null {
    return document.querySelector<HTMLElement>("nol-browser-bookmark-box");
  }

  function star(): readonly unknown[] {
    const shown: HTMLElement = find(".nol-browser-toolbar-star");
    const glyph: HTMLElement = find(".nol-browser-toolbar-star .nol-icon-button-glyph");
    return [shown.getAttribute("aria-label"), glyph.textContent?.trim(), getComputedStyle(glyph).fontVariationSettings.includes("\"FILL\" 1")];
  }

  it("keeps the page at a press on the star, which fills, and opens its box with the name chosen, and the same box again later", async () => {
    await loadAsync("https://news.example/a");
    const runtime: BookmarkAnswers = await keepAsync();
    const before: readonly unknown[] = star();

    find(".nol-browser-toolbar-star").click();
    await vi.waitFor(() => expect(box()?.querySelector("input")).toBe(document.activeElement));
    const opened: readonly unknown[] = [star(), box()?.querySelector("input")?.value, runtime.names, said.at(-1)];
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(box()).toBeNull());
    find(".nol-browser-toolbar-star").click();
    await vi.waitFor(() => expect(box()?.querySelector("input")).toBe(document.activeElement));

    expect(before).toEqual(["Add to bookmarks", "star", false]);
    expect(opened).toEqual([["Edit bookmark", "star", true], "Page", ["Page"], ["Added to bookmarks.", AnnouncementPoliteness.Polite]]);
    expect([runtime.changes().length, runtime.names]).toEqual([1, ["Page"]]);
  });

  it("keeps the box on its bookmark while the tab goes to another page, and closes it once the bookmark is gone", async () => {
    await loadAsync("https://news.example/a");
    const runtime: BookmarkAnswers = await keepAsync([new Bookmark(1, null, "News", "https://news.example/a", false)]);
    find(".nol-browser-toolbar-star").click();
    await vi.waitFor(() => expect(box()).not.toBeNull());

    await loadAsync("https://news.example/b");
    const moved: readonly unknown[] = [star()[0], box()?.querySelector("input")?.value];
    runtime.bookmarks = [];
    await fixture.componentInstance.bookmarks()?.readAsync();
    await vi.waitFor(() => expect(box()).toBeNull());

    expect([moved, runtime.changes()]).toEqual([["Add to bookmarks", "News"], []]);
  });

  it("says when a page can't be kept, and closes the star's empty box", async () => {
    await loadAsync("https://news.example/a");
    const runtime: BookmarkAnswers = await keepAsync();
    runtime.isRefusing = true;

    find(".nol-browser-toolbar-star").click();
    await vi.waitFor(() => expect(said.at(-1)?.[0]).toBe("This page couldn't be added to bookmarks. Its address may be too long, or the bookmarks are full."));

    expect([box(), star()[0], find(".nol-browser-toolbar-star").getAttribute("aria-expanded")]).toEqual([null, "Add to bookmarks", "false"]);
  });

  it.each([["is there", new Bookmark(2, null, "Late", "https://news.example/a", false)], ["couldn't be added", null]])(
    "keeps the box of another bookmark that opened before the answer that the first page's bookmark %s", async (_, answer) => {
      await loadAsync("https://news.example/a");
      const kept: Bookmark = new Bookmark(1, null, "Kept", "https://news.example/b", false);
      const runtime: BookmarkAnswers = await keepAsync([kept]);
      const adding: PromiseWithResolvers<Bookmark | null> = Promise.withResolvers<Bookmark | null>();
      fixture.componentInstance.addBookmark.set(() => adding.promise);
      await fixture.whenStable();
      const isOpen = (): string | null => find(".nol-browser-toolbar-star").getAttribute("aria-expanded");
      find(".nol-browser-toolbar-star").click();
      await vi.waitFor(() => expect(isOpen()).toBe("true"));
      await userEvent.keyboard("{Escape}");
      await vi.waitFor(() => expect(isOpen()).toBe("false"));
      await loadAsync("https://news.example/b");
      find(".nol-browser-toolbar-star").click();
      await vi.waitFor(() => expect(box()?.querySelector("input")?.value).toBe("Kept"));

      runtime.bookmarks = Object.isNull(answer) ? [kept] : [kept, answer];
      await fixture.componentInstance.bookmarks()?.readAsync();
      const before: number = said.length;
      adding.resolve(answer);
      await vi.waitFor(() => expect(said.length).toBe(before + 1));
      await fixture.whenStable();

      expect([isOpen(), box()?.querySelector("input")?.value]).toEqual(["true", "Kept"]);
    });

  it("shows the bookmark of the page the star was pressed on, also when the tab went to another page before it was there", async () => {
    await loadAsync("https://news.example/a");
    const runtime: BookmarkAnswers = await keepAsync([new Bookmark(1, null, "Kept", "https://news.example/b", false)]);
    const adding: PromiseWithResolvers<Bookmark | null> = Promise.withResolvers<Bookmark | null>();
    fixture.componentInstance.addBookmark.set(() => adding.promise);
    await fixture.whenStable();
    find(".nol-browser-toolbar-star").click();
    await loadAsync("https://news.example/b");

    const added: Bookmark = new Bookmark(2, null, "Late", "https://news.example/a", false);
    runtime.bookmarks = [...runtime.bookmarks, added];
    await fixture.componentInstance.bookmarks()?.readAsync();
    adding.resolve(added);

    await vi.waitFor(() => expect(box()?.querySelector("input")?.value).toBe("Late"));
  });

  it("shows the star only for a page on the web", async () => {
    await keepAsync();
    const shown = (): boolean => element.querySelector(".nol-browser-toolbar-star") !== null;
    const seen: boolean[] = [shown()];
    for (const url of ["about:srcdoc", "http://news.example/"]) {
      await loadAsync(url);
      seen.push(shown());
    }

    expect(seen).toEqual([false, false, true]);
  });

  it("moves the star into More on the narrow row, where one press adds the page or removes it, and says so", async () => {
    await loadAsync("https://news.example/a");
    const runtime: BookmarkAnswers = await keepAsync();
    await sizeAsync(10);
    const pressAsync = async (name: string): Promise<void> => {
      (await openMenuAsync()).find(t => t.textContent?.includes(name))?.click();
      await fixture.whenStable();
    };

    await pressAsync("Add to bookmarks");
    await vi.waitFor(() => expect(said.at(-1)?.[0]).toBe("Added to bookmarks."));
    const added: readonly string[] = runtime.names;
    await pressAsync("Remove from bookmarks");
    await vi.waitFor(() => expect(said.at(-1)?.[0]).toBe("Removed from bookmarks."));

    expect([element.querySelector(".nol-browser-toolbar-star"), added, runtime.names, box()]).toEqual([null, ["Page"], [], null]);
  });

  it("asks for the History page, also without a page", async () => {
    (await openMenuAsync())[6]?.click();
    await fixture.whenStable();

    expect([fixture.componentInstance.histories, items(), errors]).toEqual([1, [], []]);
  });

  it("asks the page to find on it from Find on page, which shows Noldova Desktop's find key, and does nothing for it without a page", async () => {
    (await openMenuAsync())[2]?.click();
    await closeMenusAsync();
    const shown: number = fixture.componentInstance.findings;
    await loadAsync("https://one.example/");
    const find = (await openMenuAsync())[2];

    expect(trail(find)).toBe(navigator.platform.startsWith("Mac") ? "⌘F" : "Ctrl+F");
    find?.click();
    await fixture.whenStable();

    expect([shown, fixture.componentInstance.findings, items(), document.activeElement]).toEqual([0, 1, [], button("More")]);
  });

  it("opens the page's developer tools from Developer tools, which shows their key, closes them from it while they are open, and does nothing for it without a page", async () => {
    const toolCalls = (): readonly string[] => view.calls.filter(t => t.endsWith("DeveloperTools"));
    (await openMenuAsync())[4]?.click();
    await closeMenusAsync();
    const without: readonly string[] = toolCalls();
    await loadAsync("https://one.example/");
    const row = (await openMenuAsync())[4];

    expect(trail(row)).toBe(navigator.platform.startsWith("Mac") ? "⌥⌘I" : "F12");
    row?.click();
    await vi.waitFor(() => expect(toolCalls()).toEqual(["openDeveloperTools"]));
    await closeMenusAsync();
    (await openMenuAsync())[4]?.click();
    await vi.waitFor(() => expect(toolCalls()).toEqual(["openDeveloperTools", "closeDeveloperTools"]));

    expect([without, errors]).toEqual([[], []]);
  });

  it("makes Copy address, Find on page and Developer tools unavailable without a page, Open in external browser for an address that isn't a web page's or without a link call, Zoom and Clear browsing data without a view, and Bookmarks, History and Settings never", async () => {
    const states: (string | null)[][] = [];
    const readAsync = async (): Promise<void> => {
      states.push((await openMenuAsync()).map(t => t.getAttribute("aria-disabled")));
      await userEvent.keyboard("{Escape}");
      await fixture.whenStable();
    };
    await readAsync();
    await loadAsync("https://one.example/");
    await readAsync();
    fixture.componentInstance.openLink.set(() => Promise.resolve());
    await loadAsync("about:srcdoc");
    await readAsync();
    await loadAsync("https://one.example/");
    await readAsync();
    fixture.componentInstance.controller.set(new PaneController(null));
    await fixture.whenStable();
    await readAsync();

    expect(states).toEqual([["true", "true", "true", null, "true", null, null, null, null], [null, "true", null, null, null, null, null, null, null],
      [null, "true", null, null, null, null, null, null, null], [null, null, null, null, null, null, null, null, null], ["true", "true", "true", "true", "true", null, null, "true", null]]);
  });

  it("shows the page's zoom at More's Zoom, which opens Zoom in, Zoom out and Reset to 100%, each with its glyph and Noldova Desktop's key", async () => {
    await loadAsync("https://one.example/");
    const zoom = (await openMenuAsync())[3];

    expect([percent(zoom), trail(zoom), zoom?.querySelector(".nol-menu-item-chevron") !== null, zoom?.getAttribute("aria-haspopup")]).toEqual(["100%", undefined, false, "menu"]);
    zoom?.click();
    await fixture.whenStable();
    await vi.waitFor(() => expect(zoomItems().length).toBe(3));
    const [zoomIn, zoomOut, reset] = navigator.platform.startsWith("Mac") ? ["⌘=", "⌘-", "⌘0"] : ["Ctrl+=", "Ctrl+-", "Ctrl+0"];

    expect(zoomItems().map(t => [...labels([t])[0] ?? [], trail(t)])).toEqual([
      ["add", "Zoom in", null, zoomIn],
      ["remove", "Zoom out", null, zoomOut],
      ["fit_screen", "Reset to 100%", "true", reset]
    ]);
  });

  it("steps the page's zoom from Zoom's rows and shows the new zoom at Zoom, which it leaves to the zoom panel to say", async () => {
    await loadAsync("https://one.example/");
    const shown: (string | undefined)[] = [];

    for (const name of ["Zoom in", "Zoom in", "Zoom out", "Reset to 100%"]) {
      (await openZoomAsync()).find(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() === name)?.click();
      await fixture.whenStable();
      await vi.waitFor(() => expect(items()).toEqual([]));
      shown.push(await shownZoomAsync());
    }

    expect([shown, view.calls.filter(t => t.toLowerCase().includes("zoom")), said.slice(2), errors])
      .toEqual([["110%", "125%", "110%", "100%"], ["zoomIn", "zoomIn", "zoomOut", "setZoom 1"], [], []]);
  });

  it("opens Zoom's rows from the keyboard with the right arrow, and gives the focus back to More once one is chosen", async () => {
    await loadAsync("https://one.example/");
    button("More").focus();
    await userEvent.keyboard("{ArrowDown}");
    await vi.waitFor(() => expect(document.activeElement).toBe(items()[0]));

    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowRight}");
    await vi.waitFor(() => expect(document.activeElement).toBe(zoomItems()[0]));
    await userEvent.keyboard("{Enter}");
    await fixture.whenStable();

    await vi.waitFor(() => expect([items(), zoomItems(), document.activeElement]).toEqual([[], [], button("More")]));
    expect([view.calls.filter(t => t.toLowerCase().includes("zoom")), await shownZoomAsync()]).toEqual([["zoomIn"], "110%"]);
  });

  it("follows the zoom the person sets by keys or the wheel, while the menu is open too, and each tab's own zoom as the controller changes", async () => {
    await loadAsync("https://one.example/");
    await showAsync(new ViewZoomEvent(1.5));
    const first = await shownZoomAsync();
    const zoom = (await openMenuAsync())[3];
    await showAsync(new ViewZoomEvent(0.67));
    const open = percent(zoom);
    await closeMenusAsync();
    const next = new FakeWebViews().open("workspace-2");
    fixture.componentInstance.controller.set(new PaneController(next));
    await fixture.whenStable();
    const second = await shownZoomAsync();
    await showAsync(new ViewZoomEvent(2));
    const third = await shownZoomAsync();
    fixture.componentInstance.controller.set(controller);
    await fixture.whenStable();

    expect([first, open, second, third, await shownZoomAsync(), said.map(t => t[0])]).toEqual(["150%", "67%", "100%", "100%", "200%", ["Loading the page.", "Page loaded."]]);
  });

  it("makes Zoom in unavailable at 500%, Zoom out at 25% and Reset to 100% at 100%", async () => {
    await loadAsync("https://one.example/");
    const states: (string | null)[][] = [];

    for (const factor of [5, 0.25, 1.1]) {
      await showAsync(new ViewZoomEvent(factor));
      states.push((await openZoomAsync()).map(t => t.getAttribute("aria-disabled")));
      await closeMenusAsync();
    }

    expect(states).toEqual([["true", null, null], [null, "true", null], [null, null, null]]);
  });

  it("offers a reset to the zoom from Settings, unavailable at that zoom unless the site has it as its own", async () => {
    await loadAsync("https://one.example/");
    await controller.useZoomsAsync(new WebViewZooms(1.25));
    await fixture.whenStable();
    const resetRow = async (): Promise<(string | null | undefined)[]> => {
      const row = (await openZoomAsync())[2];
      const seen = [row?.querySelector(".nol-menu-item-label")?.textContent?.trim(), row?.getAttribute("aria-disabled")];
      await closeMenusAsync();
      return seen;
    };

    const atUsual = await resetRow();
    await showAsync(new ViewZoomEvent(1));
    const atOther = await resetRow();
    await controller.useZoomsAsync(new WebViewZooms(1.25, new Map([["one.example", 1.25]])));
    await fixture.whenStable();

    expect([atUsual, atOther, await resetRow(), controller.zoom]).toEqual([["Reset to 125%", "true"], ["Reset to 125%", null], ["Reset to 125%", null], 1.25]);
  });

  it("hands a zoom that failed to the error handler, and says no zoom", async () => {
    const failure = new Error("The host refused.");
    await loadAsync("https://one.example/");
    const rows = await openZoomAsync();
    view.failNextCall(failure);

    rows[0]?.click();
    await fixture.whenStable();

    await vi.waitFor(() => expectErrors([failure]));
    expect([said.map(t => t[0]), await shownZoomAsync()]).toEqual([["Loading the page.", "Page loaded."], "100%"]);
  });

  for (const [mode, isForced] of [[ThemeMode.Light, false], [ThemeMode.Dark, false], [ThemeMode.Dark, true]] as const) {
    it(`sets Zoom's percent at its row's end in the muted text, with no submenu chevron, its row lined up with the others, in the ${isForced ? "forced colours" : mode} look`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      if (isForced)
        await ForcedColorsFixture.activateAsync();
      await loadAsync("https://one.example/");
      const [copy, , , zoom] = await openMenuAsync();
      await measuredAsync();
      const part = (row: Element | undefined, selector: string): HTMLElement => {
        const found: HTMLElement | null | undefined = row?.querySelector<HTMLElement>(selector);
        if (found === null || found === undefined)
          throw new Error(`The menu row has no ${selector}.`);
        return found;
      };
      const box = (row: Element | undefined, selector: string): DOMRect => part(row, selector).getBoundingClientRect();
      if (zoom === undefined || copy === undefined)
        throw new Error("The menu has no Copy address or Zoom row.");
      const [row, other] = [zoom.getBoundingClientRect(), copy.getBoundingClientRect()];
      const [icon, label, percent] = [box(zoom, ".nol-menu-item-icon"), box(zoom, ".nol-menu-item-label"), box(zoom, ".nol-menu-item-value")];

      expect([rem(row.height), rem(row.width), rem(icon.left - row.left), rem(label.left - row.left)])
        .toEqual([rem(other.height), rem(other.width), rem(box(copy, ".nol-menu-item-icon").left - other.left), rem(box(copy, ".nol-menu-item-label").left - other.left)]);
      AppearanceFixture.expectPixels(row.right - percent.right, icon.left - row.left);
      AppearanceFixture.expectPixels((percent.top + percent.bottom) / 2, (label.top + label.bottom) / 2);
      expect([percent.left >= label.right - 0.5, percent.width > 0, getComputedStyle(part(zoom, ".nol-menu-item-value")).color, zoom.querySelector(".nol-menu-item-chevron")])
        .toEqual([true, true, getComputedStyle(find(".muted")).color, null]);
    });
  }

  it("hands a copy or an external open that failed to the error handler", async () => {
    const copyFailure = new Error("No clipboard.");
    const openFailure = new Error("No browser.");
    clipboard.answer = () => Promise.reject(copyFailure);
    fixture.componentInstance.openLink.set(() => Promise.reject(openFailure));
    await loadAsync("https://one.example/");

    (await openMenuAsync())[0]?.click();
    await fixture.whenStable();
    (await openMenuAsync())[1]?.click();
    await fixture.whenStable();

    await vi.waitFor(() => expectErrors([copyFailure, openFailure]));
    expect(said.map(t => t[0])).toEqual(["Loading the page.", "Page loaded."]);
  });

  it("follows a new controller and stops following the old one", async () => {
    const next = new FakeWebViews().open("workspace-2");
    fixture.componentInstance.controller.set(new PaneController(next));
    await fixture.whenStable();
    await showAsync(state("https://old.example/"));

    expect(field().value).toBe("");
    next.emit(state("https://new.example/"));
    await fixture.whenStable();

    expect(field().value).toBe("https://new.example/");
  });

  it("hands the typed address to the pane on Enter, as the person typed it, and ignores an empty one", async () => {
    await userEvent.click(field());
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("  example.com/docs {Enter}");
    await fixture.whenStable();

    expect(fixture.componentInstance.entered).toEqual(["  example.com/docs "]);
  });

  it("enters the address once while Enter is held, ignoring its repeats", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("two.example");
    field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    for (let i = 0; i < 3; i++)
      field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true }));
    await fixture.whenStable();

    expect(fixture.componentInstance.entered).toEqual(["two.example"]);
  });

  it("tells the pane that Stop and Escape leave the entered address, and Escape puts the page's address back", async () => {
    await commitAsync("https://one.example/");
    await showAsync(state("https://one.example/", true));
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("two.example{Enter}");
    button("Stop").click();
    await fixture.whenStable();
    const stopped: [number, string] = [fixture.componentInstance.left, field().value];
    await showAsync(state("https://one.example/"));
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("three.example{Escape}");
    await fixture.whenStable();

    expect([stopped, [fixture.componentInstance.left, field().value]]).toEqual([[1, "two.example"], [2, "https://one.example/"]]);
  });

  it("draws the lock in the kit's icon color and size", async () => {
    await loadAsync("https://one.example/");
    const lock: HTMLElement = find(".nol-browser-toolbar-address > .nol-browser-toolbar-glyph");

    await IconColorFixture.expectKitColorAsync(lock);
    IconColorFixture.expectKitSize(lock);
  });

  it("draws an http page's glyph in the kit's warning color, in the address and on the narrow row", async () => {
    await loadAsync("http://plain.example/page");
    await IconColorFixture.expectColorAsync("warning", find(".nol-browser-toolbar-security > .nol-browser-toolbar-glyph"));
    AppearanceFixture.apply();
    await sizeAsync(10);

    await IconColorFixture.expectColorAsync("warning", find(".nol-browser-toolbar-mark"));
  });

  it("hides the lock beside typed text, an entered address and its refusal, and shows it again once Escape puts the page's address back", async () => {
    await loadAsync("https://one.example/");
    const lock = (): string | undefined => element.querySelector(".nol-browser-toolbar-address > .nol-browser-toolbar-glyph")?.textContent?.trim();
    const seen: (string | undefined)[] = [lock()];
    await userEvent.click(field());
    seen.push(lock());
    field().select();
    await userEvent.keyboard("http://plain.example");
    await fixture.whenStable();
    seen.push(lock());
    await userEvent.keyboard("{Enter}");
    controller.refuseAddress(TypedAddressRefusal.NotWeb);
    await fixture.whenStable();
    seen.push(lock());
    await userEvent.keyboard("{Escape}");
    await fixture.whenStable();
    seen.push(lock());

    expect(seen).toEqual(["lock", "lock", undefined, undefined, "lock"]);
  });

  it("shows the lock or \"Not secure\" only while the field shows the page's own address, and neither beside an address the pane gives in its place", async () => {
    const marks = (): [string | undefined, boolean] => [element.querySelector(".nol-browser-toolbar-address > .nol-browser-toolbar-glyph")?.textContent?.trim(),
      element.querySelector(".nol-browser-toolbar-security") !== null];
    const seen: [string | undefined, boolean][] = [];
    const pairs: [string, string][] = [["https://one.example/", "http://plain.example/"], ["http://plain.example/", "https://one.example/"], ["https://one.example/", "https://one.example/"]];
    for (const [page, given] of pairs) {
      await loadAsync(page);
      fixture.componentInstance.shownAddress.set(given);
      await fixture.whenStable();
      seen.push(marks());
      fixture.componentInstance.shownAddress.set(null);
      await fixture.whenStable();
      seen.push(marks());
    }

    expect(seen).toEqual([[undefined, false], ["lock", false], [undefined, false], [undefined, true], ["lock", false], ["lock", false]]);
  });

  it("shows the address it's given in place of the page's own, until the person edits it, again after Escape, and the page's once it's taken away", async () => {
    await loadAsync("https://one.example/");
    fixture.componentInstance.shownAddress.set("https://example.com/pricing");
    await fixture.whenStable();

    expect([field().value, element.querySelector(".nol-browser-toolbar-host")?.textContent, field().getAttribute("aria-label")])
      .toEqual(["https://example.com/pricing", "example.com", "https://example.com/pricing"]);
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("two.example");
    expect(field().value).toBe("two.example");
    await userEvent.keyboard("{Escape}");
    await fixture.whenStable();
    expect(field().value).toBe("https://example.com/pricing");

    fixture.componentInstance.shownAddress.set(null);
    await fixture.whenStable();
    expect(field().value).toBe("https://one.example/");
  });

  it("keeps the person's edit while the page changes, until Escape puts the page's address back", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("two.example");
    await showAsync(state("https://one.example/#next"));

    expect(field().value).toBe("two.example");
    await userEvent.keyboard("{Escape}");
    await fixture.whenStable();

    expect([field().value, document.activeElement]).toEqual(["https://one.example/#next", field()]);
  });

  it("keeps an entered address over the page's own events until the pane went there, then follows the page", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("two.example{Enter}");
    await showAsync(state("https://one.example/", true));
    await showAsync(state("https://one.example/", false, true));

    expect(field().value).toBe("two.example");
    fixture.componentInstance.toolbar().followPage(controller);
    await showAsync(state("https://two.example/", true));

    expect(field().value).toBe("https://two.example/");
  });

  it("shows the entered address while it loads, without a word on its security, and never over what the person types meanwhile", async () => {
    const isMarked = (): boolean => !Object.isNull(element.querySelector(".nol-browser-toolbar-security"));
    await loadAsync("http://one.example/");
    const before: boolean = isMarked();
    views.script("http://two.example/", { kind: "awaited" });
    await controller.navigateAsync("http://two.example/", true, false, false, "http://two.example/");
    view.emit(state("http://one.example/", true));
    await fixture.whenStable();
    const loading: unknown[] = [field().value, field().getAttribute("aria-label"), isMarked()];
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("three");
    await showAsync(state("http://two.example/", true));
    const typed: string = field().value;
    await userEvent.keyboard("{Escape}");
    await showAsync(state("http://two.example/"));

    expect([before, loading, typed, field().value, isMarked()]).toEqual([true, ["http://two.example/", "http://two.example/", false], "three", "http://two.example/", true]);
  });

  it("shows the address of a page that opens before the toolbar renders, when the person typed exactly that address", async () => {
    await userEvent.click(field());
    await userEvent.keyboard("https://two.example/{Enter}");
    await fixture.whenStable();
    fixture.componentInstance.toolbar().followPage(controller);
    await showAsync(state("https://two.example/"));

    expect(field().value).toBe("https://two.example/");
  });

  it("shows the address of the tab it's given, also over a text typed since the last render and beside the same address", async () => {
    await loadAsync("https://one.example/");
    const next: FakeWebView = new FakeWebViews().open("workspace-2");
    const other: PaneController = new PaneController(next);
    next.emit(state("https://one.example/"));
    field().value = "two.example";
    field().dispatchEvent(new InputEvent("input", { inputType: "insertText", data: "e", bubbles: true }));
    fixture.componentInstance.controller.set(other);
    await fixture.whenStable();

    expect(field().value).toBe("https://one.example/");
  });

  it("leaves what the person types, and the caret in it, when the page's address changes before the toolbar renders", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().value = "two.example";
    field().setSelectionRange(3, 3);
    field().dispatchEvent(new InputEvent("input", { inputType: "insertText", data: "o", bubbles: true }));
    await showAsync(state("https://one.example/#next"));

    expect([field().value, field().selectionStart, field().selectionEnd]).toEqual(["two.example", 3, 3]);
  });

  it("keeps an address entered over a loading page, and marks it invalid when it is refused after the old load's events", async () => {
    await showAsync(state("https://one.example/", true));
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("localhost:3000{Enter}");
    await showAsync(state("https://one.example/", true));
    await showAsync(state("https://one.example/"));
    controller.refuseAddress(TypedAddressRefusal.Local);
    await fixture.whenStable();

    expect([field().value, field().getAttribute("aria-invalid"), field().getAttribute("aria-describedby")]).toEqual(["localhost:3000", "true", "notice-1"]);
  });

  it("names the notice, without the not-secure note, while a refused typed address is marked invalid over an http page", async () => {
    await loadAsync("http://plain.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("file:///etc/hosts{Enter}");
    controller.refuseAddress(TypedAddressRefusal.NotWeb);
    await fixture.whenStable();

    expect([element.querySelector(".nol-browser-toolbar-security"), field().getAttribute("aria-describedby")]).toEqual([null, "notice-1"]);
  });

  it("follows the page only for its own controller, and keeps an edit made after Enter", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("two.example{Enter}");
    fixture.componentInstance.toolbar().followPage(new PaneController(null));
    await fixture.whenStable();

    expect(field().value).toBe("two.example");
    await userEvent.keyboard("/more");
    fixture.componentInstance.toolbar().followPage(controller);
    await fixture.whenStable();

    expect(field().value).toBe("two.example/more");
  });

  it("leaves Enter and Escape to an input method while it composes", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("two.example");
    field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
    field().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true }));
    await fixture.whenStable();

    expect([fixture.componentInstance.entered, field().value]).toEqual([[], "two.example"]);
  });

  it("leaves Enter and Escape with Shift, Ctrl, Alt or Cmd held to the window, as a plain key's only", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("two.example");
    for (const modifier of [{ shiftKey: true }, { ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...modifier }));
      field().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, ...modifier }));
    }
    await fixture.whenStable();

    expect([fixture.componentInstance.entered, field().value]).toEqual([[], "two.example"]);
  });

  it("keeps a refused address, marked invalid, so the person can correct it; Escape puts the page's address back and takes the refusal away", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("file:///etc/hosts{Enter}");
    controller.refuseAddress(TypedAddressRefusal.NotWeb);
    await fixture.whenStable();

    expect([field().value, field().getAttribute("aria-invalid")]).toEqual(["file:///etc/hosts", "true"]);
    await userEvent.keyboard("{Escape}");
    await fixture.whenStable();

    expect([field().value, field().getAttribute("aria-invalid"), controller.status.refusedAddress]).toEqual(["https://one.example/", null, null]);
  });

  for (const [mode, isForced] of [[ThemeMode.Light, false], [ThemeMode.Dark, false], [ThemeMode.Dark, true]] as const) {
    it(`marks an entered address that Noldova Desktop refused invalid, described by the refused page's heading, until the person edits it or the pane leaves the refusal, in the ${isForced ? "forced colours" : mode} look`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      if (isForced)
        await ForcedColorsFixture.activateAsync();
      await commitAsync("https://one.example/");
      await measuredAsync();
      const address: HTMLElement = find(".nol-browser-toolbar-address");
      const border: number = Number.parseFloat(getComputedStyle(address).borderLeftWidth);
      const inset = (): number => rem(field().getBoundingClientRect().left - address.getBoundingClientRect().left);
      const shown: number = inset();
      const mark = (): [string | null, string | undefined, string, string, number, number] => {
        const style: CSSStyleDeclaration = getComputedStyle(address);
        return [field().getAttribute("aria-invalid"), document.getElementById(field().getAttribute("aria-describedby") ?? "")?.textContent?.trim(), style.borderTopColor,
          style.borderTopStyle, rem(Number.parseFloat(style.borderTopWidth)), inset()];
      };
      const [refusedColour, refusedStyle, refusedWidth] = isForced ? [ForcedColorsFixture.resolve("CanvasText"), "dashed", rem(border * 2)]
        : [getComputedStyle(find(".error")).borderTopColor, "solid", rem(border)];
      views.script("https://refused.example/", { kind: "refuse" });
      views.script("https://refused.example/docs", { kind: "refuse" });
      await userEvent.click(field());
      field().select();
      await userEvent.keyboard("refused.example{Enter}");
      await controller.navigateAsync("https://refused.example/");
      await fixture.whenStable();
      const unanswered: ReturnType<typeof mark> = mark();
      fixture.componentInstance.toolbar().markRefused(controller);
      await fixture.whenStable();

      expect([...unanswered.slice(0, 2), unanswered[5] < shown]).toEqual([null, undefined, true]);
      expect([field().value, ...mark()]).toEqual(["refused.example", "true", "This workspace doesn't allow refused.example", refusedColour, refusedStyle, refusedWidth, unanswered[5]]);
      await userEvent.click(field());
      await userEvent.keyboard("{End}/docs");
      await fixture.whenStable();
      const edited: [string, ...ReturnType<typeof mark>] = [field().value, ...mark()];
      await userEvent.keyboard("{Enter}");
      await controller.navigateAsync("https://refused.example/docs");
      fixture.componentInstance.toolbar().markRefused(controller);
      await fixture.whenStable();
      const again: ReturnType<typeof mark> = mark();
      await loadAsync("https://one.example/");
      const left: ReturnType<typeof mark> = mark();

      expect([edited.slice(0, 3), edited[4] === refusedStyle && edited[3] === refusedColour, edited[6]]).toEqual([["refused.example/docs", null, undefined], false, unanswered[5]]);
      expect(again.slice(0, 2)).toEqual(["true", "This workspace doesn't allow refused.example"]);
      expect([field().value, left.slice(0, 2), left[3] === refusedStyle && left[2] === refusedColour, left[5]]).toEqual(["refused.example/docs", [null, undefined], false, unanswered[5]]);
    });
  }

  it("marks a refused entry only for its own controller, and only while the person's entry stands", async () => {
    view.mount(document.createElement("div"));
    views.script("https://refused.example/", { kind: "refuse" });
    await controller.navigateAsync("https://refused.example/");
    await fixture.whenStable();
    fixture.componentInstance.toolbar().markRefused(controller);
    await userEvent.click(field());
    await userEvent.keyboard("refused.example{Enter}");
    fixture.componentInstance.toolbar().markRefused(new PaneController(null));
    await fixture.whenStable();

    expect([field().value, field().getAttribute("aria-invalid")]).toEqual(["refused.example", null]);
  });

  it("follows the page again once the pane went to an entered address that the origin check refused", async () => {
    await loadAsync("https://one.example/");
    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("refused.example{Enter}");
    await showAsync(new ViewRefusalEvent("https://refused.example/", "https://refused.example", false));

    expect(field().value).toBe("refused.example");
    fixture.componentInstance.toolbar().followPage(controller);
    await fixture.whenStable();

    expect([field().value, field().getAttribute("aria-invalid")]).toEqual(["https://one.example/", null]);
  });

  it("drops the edit when the controller changes, as another tab shows", async () => {
    await userEvent.click(field());
    await userEvent.keyboard("draft.example");
    fixture.componentInstance.controller.set(new PaneController(new FakeWebViews().open("workspace-2")));
    await fixture.whenStable();

    expect(field().value).toBe("");
  });

  it("moves the focus into the address field when asked", async () => {
    fixture.componentInstance.toolbar().focusAddress();

    expect(document.activeElement).toBe(field());
  });

  function isShown(target: Element): boolean {
    return target.getClientRects().length > 0;
  }

  async function sizeAsync(width: number, panelSize?: number): Promise<void> {
    fixture.componentInstance.width.set(AppearanceFixture.toPixels(width, panelSize));
    await fixture.whenStable();
    await vi.waitFor(() => expect(isShown(field())).toBe(width >= 16));
    await measuredAsync();
  }

  async function revealAsync(): Promise<void> {
    fixture.componentInstance.toolbar().focusAddress();
    await vi.waitFor(() => expect(document.activeElement).toBe(field()));
    await fixture.whenStable();
  }

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    it(`keeps the address field on the buttons' line from 20rem down to 16rem, 0.375rem from Reload and from More, shrinking as the toolbar narrows, and hides it below 16rem, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await loadAsync("https://one.example/page");
      const seen: [number, boolean, number, number, number, boolean][] = [];

      for (const width of [20, 16]) {
        await sizeAsync(width);
        const boxOf = (target: Element | null): DOMRect => target?.getBoundingClientRect() ?? new DOMRect();
        const [host, back, reload, more, address] = [boxOf(element.querySelector("nol-browser-toolbar")), boxOf(button("Back")), boxOf(button("Reload", "Stop")), boxOf(button("More")),
          boxOf(element.querySelector(".nol-browser-toolbar-address"))];
        seen.push([width, address.top < back.bottom && address.bottom > back.top, rem(address.left - reload.right), rem(more.left - address.right),
          rem(host.height), rem(field().getBoundingClientRect().width) >= 2.5]);
      }
      await sizeAsync(15.75);
      const row = element.querySelector(".nol-browser-toolbar-row");

      expect(seen).toEqual([[20, true, 0.375, 0.375, 2.5, true], [16, true, 0.375, 0.375, 2.5, true]]);
      expect([isShown(field()), [button("Back"), button("Forward"), button("Reload", "Stop"), button("More")].map(t => isShown(t)), row === null ? null : rem(row.getBoundingClientRect().height)])
        .toEqual([false, [true, true, true, true], 2.5]);
    });
  }

  it("shrinks the address field as the toolbar narrows from 20rem to 16rem", async () => {
    await loadAsync("https://one.example/");
    const widthAsync = async (width: number): Promise<number> => {
      await sizeAsync(width);
      return field().getBoundingClientRect().width;
    };

    const wide: number = await widthAsync(20);
    const middle: number = await widthAsync(18);
    const narrow: number = await widthAsync(16);

    expect([wide > middle, middle > narrow]).toEqual([true, true]);
  });

  it("offers Edit address first in More below 16rem only, which shows the field across the row in place of the buttons, its whole address selected", async () => {
    await loadAsync("https://one.example/page");
    await sizeAsync(16);
    const wide = labels(await openMenuAsync())[0];
    await userEvent.keyboard("{Escape}");
    await fixture.whenStable();
    await sizeAsync(15.75);
    const narrow = labels(await openMenuAsync())[0];

    items()[0]?.click();
    await vi.waitFor(() => expect(document.activeElement).toBe(field()));
    await fixture.whenStable();
    const host = element.querySelector("nol-browser-toolbar")?.getBoundingClientRect() ?? new DOMRect();
    const address = element.querySelector(".nol-browser-toolbar-address")?.getBoundingClientRect() ?? new DOMRect();

    expect([wide, narrow]).toEqual([["content_copy", "Copy address", null], ["edit", "Edit address", null]]);
    expect([[button("Back"), button("Forward"), button("Reload", "Stop"), button("More")].map(t => isShown(t)), rem(address.left - host.left), rem(host.right - address.right),
      field().selectionStart, field().selectionEnd, field().value.length]).toEqual([[false, false, false, false], 0.375, 0.375, 0, field().value.length, "https://one.example/page".length]);
  });

  it("ends the narrow toolbar's edit on Escape and on Enter, hiding the field and moving the focus to More, and on the field's blur", async () => {
    await loadAsync("https://one.example/");
    await sizeAsync(15.75);
    const ends: [boolean, boolean, boolean][] = [];
    const end = (): [boolean, boolean, boolean] => [isShown(field()), isShown(button("Back")), document.activeElement === button("More")];

    await revealAsync();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(document.activeElement).toBe(button("More")));
    ends.push(end());
    await revealAsync();
    await userEvent.keyboard("two.example{Enter}");
    await vi.waitFor(() => expect(document.activeElement).toBe(button("More")));
    ends.push(end());
    await revealAsync();
    field().blur();
    await fixture.whenStable();
    ends.push(end());

    expect([ends, fixture.componentInstance.entered]).toEqual([[[false, true, true], [false, true, true], [false, true, false]], ["two.example"]]);
  });

  it("selects the whole address again when asked while the narrow toolbar's field already shows", async () => {
    await loadAsync("https://one.example/");
    await sizeAsync(15.75);
    await revealAsync();
    field().setSelectionRange(3, 3);

    fixture.componentInstance.toolbar().focusAddress();

    expect([document.activeElement === field(), field().selectionStart, field().selectionEnd]).toEqual([true, 0, field().value.length]);
  });

  it("keeps a long address's start in view as the address key selects it, at full width and below 16rem", async () => {
    await loadAsync(LONG);
    const seen: [number, number | null, number | null, string | null][] = [];

    fixture.componentInstance.toolbar().focusAddress();
    seen.push([field().scrollLeft, field().selectionStart, field().selectionEnd, field().selectionDirection]);
    field().blur();
    await sizeAsync(15.75);
    await revealAsync();
    seen.push([field().scrollLeft, field().selectionStart, field().selectionEnd, field().selectionDirection]);

    expect(seen).toEqual([[0, 0, LONG.length, "backward"], [0, 0, LONG.length, "backward"]]);
  });

  it("keeps its Tab order below 16rem: the buttons, then More, with the field behind it", async () => {
    await showAsync(state("http://plain.example/page", false, true));
    await sizeAsync(10);
    button("Back").focus();
    const order: (Element | null)[] = [document.activeElement];

    for (const shift of [false, true]) {
      await userEvent.tab({ shift });
      await fixture.whenStable();
      order.push(document.activeElement);
    }

    expect(order).toEqual([button("Back"), button("More"), button("Back")]);
  });

  for (const [panelSize, zoom, name] of [[13, 1, ""], [12, 1, " at the smallest panel text size"], [18, 1, " at the largest panel text size"], [13, 2, " at 200% zoom"]] as const) {
    it(`fits at the pane's smallest width, 10rem${name}: Back, Forward, Reload and More on one line, and while edited the field across the row with "Not secure" whole, nothing overlapping`, async () => {
      const ratio = devicePixelRatio;
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light, panelSize);
      await ZoomFixture.zoomAsync(zoom);
      await vi.waitFor(() => expect(devicePixelRatio).toBe(ratio * zoom));
      await showAsync(state("http://plain.example/page"));
      await sizeAsync(10, panelSize);
      const host = element.querySelector<HTMLElement>("nol-browser-toolbar");
      const row = element.querySelector<HTMLElement>(".nol-browser-toolbar-row");
      if (host === null || row === null)
        throw new Error("The toolbar isn't shown.");
      const box = host.getBoundingClientRect();
      const [back, more] = [button("Back").getBoundingClientRect(), button("More").getBoundingClientRect()];
      const buttons = [back, button("Forward").getBoundingClientRect(), button("Reload", "Stop").getBoundingClientRect(), more];
      const inset = AppearanceFixture.toPixels(0.375, panelSize);

      AppearanceFixture.expectPixels(box.width, AppearanceFixture.toPixels(10, panelSize));
      AppearanceFixture.expectPixels(box.height, AppearanceFixture.toPixels(2.5, panelSize));
      for (const part of buttons) {
        AppearanceFixture.expectPixels(part.top, back.top);
        AppearanceFixture.expectPixels(part.width, AppearanceFixture.toPixels(1.5, panelSize));
      }
      AppearanceFixture.expectPixels(back.left - box.left, inset);
      AppearanceFixture.expectPixels(box.right - more.right, inset);
      expect([
        buttons.some((t, i) => buttons.slice(i + 1).some(u => overlaps(t, u))),
        [host.scrollWidth <= host.clientWidth, row.scrollWidth <= row.clientWidth],
        buttons.map(t => hasTargetSize(t, buttons.filter(u => u !== t)))
      ]).toEqual([false, [true, true], [true, true, true, true]]);

      await revealAsync();
      const mark = element.querySelector<HTMLElement>(".nol-browser-toolbar-security");
      const address = element.querySelector<HTMLElement>(".nol-browser-toolbar-address");
      if (mark === null || address === null)
        throw new Error("The field isn't shown.");
      const [markBox, fieldBox] = [mark.getBoundingClientRect(), field().getBoundingClientRect()];
      const inside = AppearanceFixture.toPixels(0.25, panelSize) + Number.parseFloat(getComputedStyle(address).borderLeftWidth);

      AppearanceFixture.expectPixels(box.height, AppearanceFixture.toPixels(2.5, panelSize));
      AppearanceFixture.expectPixels(markBox.left - box.left, inset + inside);
      AppearanceFixture.expectPixels(box.right - fieldBox.right, inset + inside);
      AppearanceFixture.expectPixels(fieldBox.left - markBox.right, AppearanceFixture.toPixels(0.25, panelSize));
      expect([
        mark.scrollWidth <= mark.clientWidth,
        fieldBox.width >= AppearanceFixture.toPixels(2.5, panelSize),
        [markBox, fieldBox].every(t => t.left >= box.left - 0.5 && t.right <= box.right + 0.5),
        [host.scrollWidth <= host.clientWidth, row.scrollWidth <= row.clientWidth]
      ]).toEqual([true, true, true, [true, true]]);
    });
  }

  it("follows the panel text size across 16rem while the pane keeps its width in pixels", async () => {
    await loadAsync("https://one.example/");
    await sizeAsync(16);
    const shown: boolean[] = [];

    for (const panelSize of [14, 12]) {
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light, panelSize);
      await vi.waitFor(() => expect(isShown(field())).toBe(panelSize < 13));
      shown.push(isShown(field()));
    }

    expect([shown, fixture.componentInstance.width()]).toEqual([[false, true], AppearanceFixture.toPixels(16)]);
  });

  it("keeps an http page's field at least 2.5rem wide from 20rem down to 16rem and back, \"Not secure\" showing its glyph alone where its words would leave less", async () => {
    await loadAsync("http://plain.example/page");
    const seen: [number, boolean][] = [];
    const words: boolean[] = [];

    for (const width of [20, 18, 17, 16, 20]) {
      await sizeAsync(width);
      seen.push([width, rem(field().getBoundingClientRect().width) >= 2.5]);
      words.push(find(".nol-browser-toolbar-words").getBoundingClientRect().width > 0);
    }

    expect([seen, words[0], words[3], words[4]]).toEqual([[[20, true], [18, true], [17, true], [16, true], [20, true]], true, false, true]);
  });

  it("draws an http page's \"Not secure\" at its width from the first frame after a navigation from https at 16.5rem, and after Edit address below 16rem", async () => {
    const nextFrameAsync = (): Promise<void> => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const words = (): number => find(".nol-browser-toolbar-words").getBoundingClientRect().width;
    await loadAsync("https://one.example/");
    await sizeAsync(16.5);

    view.emit(state("http://plain.example/page"));
    await nextFrameAsync();
    const navigated: [boolean, number] = [rem(field().getBoundingClientRect().width) >= 2.5, words()];
    await sizeAsync(15.75);
    fixture.componentInstance.toolbar().focusAddress();
    await nextFrameAsync();
    const revealed: [boolean, boolean] = [rem(field().getBoundingClientRect().width) >= 2.5, words() > 0];

    expect([navigated, revealed]).toEqual([[true, 0], [true, true]]);
  });

  it("keeps \"Not secure\" as the glyph-alone field's description and tooltip, and drops the glyph-alone look for an https page", async () => {
    await loadAsync("http://plain.example/page");
    await sizeAsync(16);
    const security = find(".nol-browser-toolbar-security");
    const described = field().getAttribute("aria-describedby");

    await PointerFixture.hoverAsync(security);
    await vi.waitFor(() => expect([...document.querySelectorAll(".cdk-overlay-container nol-tooltip")].some(t => t.textContent?.trim() === "Not secure")).toBe(true));
    await loadAsync("https://one.example/");
    await measuredAsync();

    expect([security.textContent, described?.split(" ").includes(security.id), element.querySelector(".nol-browser-toolbar-address-compact")]).toEqual(["no_encryptionNot secure", true, null]);
  });

  it("marks an http page on the narrow row with \"Not secure\"'s glyph beside More, named and with a tooltip, and hides it while the field shows", async () => {
    await showAsync(state("http://plain.example/page"));
    await sizeAsync(10);
    const mark = find(".nol-browser-toolbar-mark");
    const [box, more] = [mark.getBoundingClientRect(), button("More").getBoundingClientRect()];
    const others = [button("Back"), button("Forward"), button("Reload", "Stop"), button("More")].map(t => t.getBoundingClientRect());

    expect([mark.getAttribute("role"), mark.getAttribute("aria-label"), rem(more.left - box.right), rem(box.width), others.some(t => overlaps(t, box))]).toEqual(["img", "Not secure", 0.25, 1, false]);
    await PointerFixture.hoverAsync(mark);
    await vi.waitFor(() => expect([...document.querySelectorAll(".cdk-overlay-container nol-tooltip")].some(t => t.textContent?.trim() === "Not secure")).toBe(true));
    await revealAsync();
    const hidden = isShown(mark);
    await showAsync(state("https://one.example/"));

    expect([hidden, element.querySelector(".nol-browser-toolbar-mark")]).toEqual([false, null]);
  });

  async function blockAsync(state: BlockingState, count: number = 0, hosts: readonly BlockedHost[] = [], tracking: BlockingState = BlockingState.Off, isTrackingPending: boolean = false): Promise<void> {
    fixture.componentInstance.blocking.set(new PageBlocking("page", state, count, hosts, tracking, isTrackingPending));
    await fixture.whenStable();
  }

  function details(): HTMLElement | null {
    return document.querySelector<HTMLElement>(".nol-browser-site-details");
  }

  async function openDetailsAsync(shield: HTMLElement): Promise<HTMLElement> {
    shield.click();
    return vi.waitFor(() => {
      const opened: HTMLElement | null = details();
      expect(opened).not.toBeNull();
      return opened as HTMLElement;
    });
  }

  it("shows the shield at the field's end with the count of blocked requests, and opens the site's details, whose switch asks to turn blocking off", async () => {
    await loadAsync("https://www.news.example/story");
    await blockAsync(BlockingState.On);
    const none: string | null = find(".nol-browser-toolbar-blocking").getAttribute("aria-label");
    await blockAsync(BlockingState.On, 1207, [new BlockedHost("ads.example", 1207)]);
    const shield: HTMLButtonElement = button("1,207 requests blocked on this page");
    const opened: HTMLElement = await openDetailsAsync(shield);

    expect([none, shield.textContent?.trim(), shield.parentElement === find(".nol-browser-toolbar-address"), opened.getAttribute("aria-label"), opened.textContent?.includes("news.example")])
      .toEqual(["No requests blocked on this page", "shield", true, "Site details", true]);
    opened.querySelector<HTMLInputElement>("nol-switch input")?.click();
    expect(fixture.componentInstance.turned).toEqual([false]);
  });

  it("closes the site's details from their Close button", async () => {
    await loadAsync("https://news.example/");
    await blockAsync(BlockingState.On);
    const opened: HTMLElement = await openDetailsAsync(button("No requests blocked on this page"));

    opened.querySelector<HTMLButtonElement>("button[aria-label='Close site details']")?.click();

    await vi.waitFor(() => expect(details()).toBeNull());
  });

  it("crosses the shield on a site blocking is off on and while there are no lists yet", async () => {
    await loadAsync("https://news.example/");
    await blockAsync(BlockingState.NoLists);
    const waiting: readonly unknown[] = [find(".nol-browser-toolbar-blocking").getAttribute("aria-label"), find(".nol-browser-toolbar-blocking").textContent?.trim()];
    await blockAsync(BlockingState.SiteOff);

    expect([waiting, button("Ads and trackers aren't blocked on this site").textContent?.trim()])
      .toEqual([["Nothing is blocked until the filter lists are downloaded", "remove_moderator"], "remove_moderator"]);
  });

  it("shows no shield while Settings turns blocking off on a page that can't ask for anything, before a page loads, or for a page without a site", async () => {
    await blockAsync(BlockingState.On);
    const shown: boolean[] = [element.querySelector(".nol-browser-toolbar-blocking") !== null];
    await loadAsync("http://[::1]:4173/");
    shown.push(element.querySelector(".nol-browser-toolbar-blocking") !== null);
    await loadAsync("http://news.example/");
    shown.push(element.querySelector(".nol-browser-toolbar-blocking") !== null);
    await blockAsync(BlockingState.Off);
    shown.push(element.querySelector(".nol-browser-toolbar-blocking") !== null);

    expect(shown).toEqual([false, false, true, false]);
  });

  it("opens the site's details with a button of their own while Settings turns blocking off everywhere, for a page that can ask the person", async () => {
    await loadAsync("https://news.example/");
    await blockAsync(BlockingState.Off);
    const details: HTMLButtonElement = button("Site details");

    const opened: HTMLElement = await openDetailsAsync(details);

    expect([details.textContent?.trim(), opened.querySelectorAll("nol-switch").length]).toEqual(["tune", 0]);
    expect(opened.querySelectorAll("nol-select")).toHaveLength(0);
    await expect(fixture.componentInstance.toolbar().choosePermission()(new SiteDetail("https://news.example", WebViewPermission.Camera, WebViewPermissionSetting.Block))).resolves.toBeUndefined();
  });

  it("says from the shield that a page needs a reload for the choice, crossed, also after Settings turned all of it off", async () => {
    await loadAsync("https://news.example/");
    const shield = (): readonly unknown[] => [".nol-browser-toolbar-blocking"].map(t => [find(t).getAttribute("aria-label"), find(t).textContent?.trim()]).flat();
    await blockAsync(BlockingState.Off, 0, [], BlockingState.On, true);
    const reload: readonly unknown[] = shield();
    await blockAsync(BlockingState.Off, 0, [], BlockingState.Off, true);
    const off: readonly unknown[] = shield();
    await blockAsync(BlockingState.On, 2, [], BlockingState.On, true);

    expect([reload, off, shield()]).toEqual([
      ["Reload the page to apply your choice about cross-site tracking", "remove_moderator"], ["Reload the page to apply your choice about cross-site tracking", "remove_moderator"],
      ["2 requests blocked on this page. Reload the page to apply your choice about cross-site tracking", "shield"]
    ]);
  });

  it("shows the shield for cross-site tracking alone, crossed on a site it isn't stopped on, and asks to turn it from the site's details", async () => {
    await loadAsync("https://news.example/");
    await blockAsync(BlockingState.Off, 0, [], BlockingState.SiteOff);
    const off: string | undefined = button("Cross-site tracking isn't stopped on this site").textContent?.trim();
    await blockAsync(BlockingState.Off, 0, [], BlockingState.On);
    const shield: HTMLButtonElement = button("Cross-site tracking is stopped on this site");
    const opened: HTMLElement = await openDetailsAsync(shield);
    opened.querySelector<HTMLInputElement>(".tracking input")?.click();

    expect([off, shield.textContent?.trim(), fixture.componentInstance.trackingTurned, fixture.componentInstance.turned]).toEqual(["remove_moderator", "shield", [false], []]);
  });

  it("moves the shield beside More on the narrow row, where it opens the same details", async () => {
    await loadAsync("https://news.example/");
    await blockAsync(BlockingState.On, 1);
    await sizeAsync(10);

    const opened: HTMLElement = await openDetailsAsync(find(".nol-browser-toolbar-blocking-mark"));

    expect([element.querySelector(".nol-browser-toolbar-blocking"), opened.textContent?.includes("1 request blocked on this page")]).toEqual([null, true]);
  });

  function popupItems(): HTMLButtonElement[] {
    return [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-toolbar-popup-menu button[nol-menu-item]")];
  }

  async function openPopupMenuAsync(sign: string = ".nol-browser-toolbar-popup"): Promise<HTMLButtonElement[]> {
    find(sign).click();
    await vi.waitFor(() => expect(popupItems().length).toBeGreaterThan(0));
    return popupItems();
  }

  it("shows Pop-up blocked at the field's end for a pop-up the page asked for, named and with a tooltip below, and says so politely once for each address it blocks", async () => {
    await loadAsync("https://docs.example.com/pricing");
    controller.offerPopup("https://ads.example.com/", "https://docs.example.com");
    await fixture.whenStable();
    controller.offerPopup("https://ads.example.com/", "https://docs.example.com");
    await showAsync(state("https://docs.example.com/pricing"));
    const sign: HTMLButtonElement = button("Pop-up blocked");
    await PointerFixture.hoverAsync(sign);

    await vi.waitFor(() => expect(tooltipNamed("Pop-up blocked").getBoundingClientRect().top).toBeGreaterThanOrEqual(sign.getBoundingClientRect().bottom));
    expect([sign.parentElement === find(".nol-browser-toolbar-address"), said.slice(2)]).toEqual([true,
      [["docs.example.com tried to open a pop-up, which was blocked. The address bar's Pop-up blocked can open it.", AnnouncementPoliteness.Polite]]]);
    controller.offerPopup("https://more-ads.example.com/", null);
    await fixture.whenStable();
    expect(said.length).toBe(4);
  });

  for (const [mode, isForced] of [[ThemeMode.Light, false], [ThemeMode.Dark, false], [ThemeMode.Dark, true]] as const) {
    it(`keeps the same space free around the face of the address bar's last button at the top, the bottom and the end, in the ${isForced ? "forced colours" : mode} look`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      if (isForced)
        await ForcedColorsFixture.activateAsync();
      const bar = (): DOMRect => find(".nol-browser-toolbar-address").getBoundingClientRect();
      const targets = (): DOMRect[] => [...document.querySelectorAll(".nol-browser-toolbar-address button")].map(t => t.getBoundingClientRect());
      const faces = (): DOMRect[] => [...document.querySelectorAll(".nol-browser-toolbar-address .nol-icon-button-face")].map(t => t.getBoundingClientRect());
      const free = (): readonly number[] => faces().slice(-1).flatMap(t => [t.top - bar().top, bar().bottom - t.bottom, bar().right - t.right].map(rem));
      const pressable = (): readonly boolean[] => [...document.querySelectorAll(".nol-browser-toolbar-address button")].map(t => {
        const { left, right, top, bottom } = t.getBoundingClientRect();
        const [x, y] = [(left + right) / 2, (top + bottom) / 2];
        // The bar's border takes the outermost pixel of a button.
        const end: number = Math.min(right, bar().right - 1);
        return end - left >= AppearanceFixture.toPixels(1.5) - 0.5 && [[left + 0.5, y], [end - 0.5, y], [x, top + 1.5], [x, bottom - 1.5]].every(([across, down]) => t.contains(document.elementFromPoint(across ?? 0, down ?? 0)));
      });
      const measured: unknown[] = [];
      const measureAsync = async (): Promise<void> => {
        await measuredAsync();
        document.querySelector(".nol-browser-toolbar-address button:last-child")?.scrollIntoView({ block: "nearest", inline: "nearest" });
        measured.push([free(), faces().map(t => [rem(t.width), rem(t.height)]), pressable(), targets().some((t, i, all) => all.some((u, j) => i !== j && overlaps(t, u)))]);
      };

      await loadAsync("http://[::1]:4173/");
      await keepAsync();
      await measureAsync();
      await loadAsync("https://docs.example.com/pricing");
      await blockAsync(BlockingState.On, 2);
      await measureAsync();
      controller.offerPopup("https://ads.example.com/", null);
      await fixture.whenStable();
      await measureAsync();

      expect(measured).toEqual([1, 2, 3].map(count => [[0.125, 0.125, 0.125], Array.from({ length: count }, () => [1.25, 1.25]), Array.from({ length: count }, () => true), false]));
    });
  }

  it("opens the pop-up's menu from the sign, under its heading, with Open the pop-up showing its address and Always allow naming the page's site, and hands each choice its address", async () => {
    await loadAsync("https://docs.example.com./pricing");
    controller.offerPopup("https://ads.example.com/", null);
    await fixture.whenStable();
    const shown: HTMLButtonElement[] = await openPopupMenuAsync();

    expect([labels(shown), shown.map(t => t.textContent?.includes(t === shown[0] ? "https://ads.example.com/" : "Adds the site to Allow pop-ups in Settings")),
      find(".nol-browser-toolbar-popup-menu nol-menu-group").textContent?.includes("Pop-up blocked")])
      .toEqual([[["open_in_new", "Open the pop-up", null], ["check_circle", "Always allow pop-ups from docs.example.com", null]], [true, true], true]);
    shown[0]?.click();
    await openPopupMenuAsync();
    popupItems()[1]?.click();
    await fixture.whenStable();

    expect([fixture.componentInstance.opened, fixture.componentInstance.allowed]).toEqual([["https://ads.example.com/"], ["https://ads.example.com/"]]);
  });

  it("offers only Open the pop-up for a page that isn't a web page's or whose host the sites allowed pop-ups can't hold, and no sign without a pop-up", async () => {
    await loadAsync("http://[::1]:4173/");
    const before: boolean = element.querySelector(".nol-browser-toolbar-popup") === null;
    controller.offerPopup("https://ads.example.com/", null);
    await fixture.whenStable();

    expect([before, labels(await openPopupMenuAsync())]).toEqual([true, [["open_in_new", "Open the pop-up", null]]]);
  });

  it("moves Pop-up blocked onto the narrow row beside More, named, with a tooltip and the same menu, and hides it while the field shows", async () => {
    await loadAsync("https://docs.example.com/pricing");
    controller.offerPopup("https://ads.example.com/", null);
    await fixture.whenStable();
    await sizeAsync(10);
    const mark: HTMLElement = find(".nol-browser-toolbar-popup-mark");
    const [box, more] = [mark.getBoundingClientRect(), button("More").getBoundingClientRect()];
    const others = [button("Back"), button("Reload", "Stop"), find(".nol-browser-toolbar-blocking-mark"), button("More")].map(t => t.getBoundingClientRect());

    expect([mark.getAttribute("aria-label"), element.querySelector(".nol-browser-toolbar-popup") === null, rem(more.left - box.right), others.some(t => overlaps(t, box))])
      .toEqual(["Pop-up blocked", true, 0.125, false]);
    await PointerFixture.hoverAsync(mark);
    await vi.waitFor(() => expect(tooltipNamed("Pop-up blocked")).toBeDefined());
    expect(labels(await openPopupMenuAsync(".nol-browser-toolbar-popup-mark")).map(t => t[1])).toEqual(["Open the pop-up", "Always allow pop-ups from docs.example.com"]);
    await userEvent.keyboard("{Escape}");
    await revealAsync();

    expect(isShown(mark)).toBe(false);
  });

  for (const [mode, isForced] of [[ThemeMode.Light, false], [ThemeMode.Dark, false], [ThemeMode.Dark, true]] as const) {
    it(`draws Pop-up blocked at the field's end, its box up to the field's edge, centred and clear of the address, in the ${isForced ? "forced colours" : mode} look`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      if (isForced)
        await ForcedColorsFixture.activateAsync();
      await showAsync(state(LONG));
      controller.offerPopup("https://ads.example.com/", null);
      await fixture.whenStable();
      await measuredAsync();
      const address: HTMLElement = find(".nol-browser-toolbar-address");
      const box: DOMRect = address.getBoundingClientRect();
      const sign: DOMRect = button("Pop-up blocked").getBoundingClientRect();
      const lock: DOMRect = find(".nol-browser-toolbar-address > .nol-browser-toolbar-glyph").getBoundingClientRect();
      const place: DOMRect = find(".nol-browser-toolbar-place").getBoundingClientRect();
      const border: number = Number.parseFloat(getComputedStyle(address).borderLeftWidth);

      AppearanceFixture.expectPixels(sign.right, box.right);
      AppearanceFixture.expectPixels((sign.top + sign.bottom) / 2, (box.top + box.bottom) / 2);
      expect([rem(lock.left - box.left - border), rem(sign.width - border), place.right <= sign.left + 0.5, sign.top >= box.top, sign.bottom <= box.bottom])
        .toEqual([0.5, 1.5, true, true, true]);
    });
  }

  it("keeps the field's edges under forced colours: a Highlight ring twice the border's width while edited, and a dashed edge in the system's text colour on a refused address, whose contents keep their place", async () => {
    await loadAsync("https://one.example/");
    await measuredAsync();
    const address: HTMLElement = find(".nol-browser-toolbar-address");
    const border: number = Number.parseFloat(getComputedStyle(address).borderLeftWidth);
    const inset = (): number => rem((address.firstElementChild?.getBoundingClientRect().left ?? Number.NaN) - address.getBoundingClientRect().left);
    const shown: number = inset();
    await ForcedColorsFixture.activateAsync();
    await userEvent.click(field());
    await fixture.whenStable();
    const edited: CSSStyleDeclaration = getComputedStyle(address);

    expect([edited.outlineStyle, rem(Number.parseFloat(edited.outlineWidth)), edited.outlineOffset, edited.outlineColor, inset()])
      .toEqual(["solid", rem(border * 2), "0px", ForcedColorsFixture.resolve("Highlight"), shown]);
    field().select();
    await userEvent.keyboard("file:///etc/hosts{Enter}");
    controller.refuseAddress(TypedAddressRefusal.NotWeb);
    await fixture.whenStable();
    const refused: CSSStyleDeclaration = getComputedStyle(address);
    const text: string = ForcedColorsFixture.resolve("CanvasText");

    expect([refused.borderTopStyle, refused.borderRightStyle, refused.borderBottomStyle, refused.borderLeftStyle]).toEqual(["dashed", "dashed", "dashed", "dashed"]);
    expect([refused.borderTopWidth, refused.borderRightWidth, refused.borderBottomWidth, refused.borderLeftWidth].map(t => rem(Number.parseFloat(t))))
      .toEqual([rem(border * 2), rem(border * 2), rem(border * 2), rem(border * 2)]);
    expect([refused.borderTopColor, refused.borderRightColor, refused.borderBottomColor, refused.borderLeftColor, inset()]).toEqual([text, text, text, text, shown]);
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    it(`lays out the toolbar in rem, with a quiet fill and no line on the field, and the input's colours with the accent while edited, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await showAsync(state("https://docs.example.com/pricing"));
      await measuredAsync();
      const box = find("nol-browser-toolbar").getBoundingClientRect();
      const row = find(".nol-browser-toolbar-row").getBoundingClientRect();
      const address = find(".nol-browser-toolbar-address");
      const place = address.getBoundingClientRect();
      const lock = find(".nol-browser-toolbar-address > .nol-browser-toolbar-glyph").getBoundingClientRect();
      const back = button("Back").getBoundingClientRect();
      const forward = button("Forward").getBoundingClientRect();
      const reload = button("Reload", "Stop").getBoundingClientRect();
      const more = button("More").getBoundingClientRect();
      const border = Number.parseFloat(getComputedStyle(address).borderLeftWidth);
      const [probe, muted, calm] = [getComputedStyle(find(".probe")), getComputedStyle(find(".muted")), getComputedStyle(find(".calm"))];
      const style = getComputedStyle(address);

      expect([rem(row.height), rem(back.left - box.left), rem(box.right - more.right), rem(forward.left - back.right), rem(reload.left - forward.right)]).toEqual([2.5, 0.375, 0.375, 0.125, 0.125]);
      expect([rem(place.left - reload.right), rem(more.left - place.right), rem(lock.left - place.left - border), rem(field().getBoundingClientRect().left - lock.right)])
        .toEqual([0.375, 0.375, 0.5, 0.375]);
      AppearanceFixture.expectPixels(place.right - border - find(".nol-browser-toolbar-place").getBoundingClientRect().right, AppearanceFixture.toPixels(0.5));
      AppearanceFixture.expectPixels(place.height, Number.parseFloat(muted.height));
      AppearanceFixture.expectPixels(place.top - row.top, row.bottom - place.bottom);
      expect([style.backgroundColor, style.borderTopColor, style.borderTopLeftRadius]).toEqual([calm.backgroundColor, "rgba(0, 0, 0, 0)", muted.borderTopLeftRadius]);
      await userEvent.click(field());
      await fixture.whenStable();

      expect([style.backgroundColor, style.borderTopColor]).toEqual([probe.backgroundColor, probe.outlineColor]);
    });

    it(`draws one line around the edited address and a thicker one inside the refused one, the same as the kit's text field does, and moves nothing, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await showAsync(state("https://docs.example.com/pricing"));
      await measuredAsync();
      const lineOf = (selector: string): readonly string[] => {
        const style: CSSStyleDeclaration = getComputedStyle(find(selector));
        return [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth, style.borderTopStyle, style.borderTopColor, style.outlineStyle, style.boxShadow, style.outlineWidth, style.outlineColor, style.outlineOffset];
      };
      await userEvent.click(field());
      await fixture.whenStable();
      const edited: readonly string[] = lineOf(".nol-browser-toolbar-address");
      const placeOf = (): string => [find(".nol-browser-toolbar-address"), field()].map(t => JSON.stringify(t.getBoundingClientRect())).join(" ");
      field().select();
      await userEvent.keyboard("file:///etc/hosts");
      await fixture.whenStable();
      const typedPlace: string = placeOf();
      await userEvent.keyboard("{Enter}");
      controller.refuseAddress(TypedAddressRefusal.NotWeb);
      await fixture.whenStable();
      const refused: readonly string[] = lineOf(".nol-browser-toolbar-address");
      const refusedPlace: string = placeOf();
      const [accent, error]: string[] = [getComputedStyle(find(".probe")).outlineColor, getComputedStyle(find(".error")).borderTopColor];
      // A second component takes the first one off the page.
      const kit: ComponentFixture<KitFieldsComponent> = TestBed.createComponent(KitFieldsComponent);
      await kit.whenStable();
      find(".kit-field").focus();
      const kitFocused: readonly string[] = lineOf(".kit-field");
      find(".kit-refused").focus();
      const kitRefused: readonly string[] = lineOf(".kit-refused");
      kit.destroy();

      expect([edited, refused]).toEqual([kitFocused, kitRefused]);
      expect([edited.slice(4, 8), refused.slice(4, 8)]).toEqual([["solid", accent, "none", "none"], ["solid", error, "solid", "none"]]);
      expect(refused[9]).toBe(error);
      expect(refusedPlace).toBe(typedPlace);
    });

    it(`draws the site's name stronger than the rest of the address, and a stronger fill of the same size under the pointer, all readable, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await loadAsync("http://docs.example.com/pricing");
      await measuredAsync();
      const address: HTMLElement = find(".nol-browser-toolbar-address");
      const style: CSSStyleDeclaration = getComputedStyle(address);
      const [host, path] = [find(".nol-browser-toolbar-host"), find(".nol-browser-toolbar-path")];
      const [calm, plain] = [getComputedStyle(find(".calm")), getComputedStyle(path).fontWeight];
      const measure = (): [string, string, number, number, boolean, boolean[]] => {
        const box: DOMRect = address.getBoundingClientRect();
        const ratios: number[] = [host, path, find(".nol-browser-toolbar-security")].map(t => ContrastFixture.ofText(t));
        return [style.backgroundColor, style.borderTopColor, rem(box.width), rem(box.height), (ratios[0] ?? 0) > (ratios[1] ?? 0), ratios.map(t => t >= 4.5)];
      };
      const resting: ReturnType<typeof measure> = measure();
      await userEvent.hover(address);
      const under: ReturnType<typeof measure> = measure();

      expect([getComputedStyle(host).fontWeight, plain]).toEqual(["500", "400"]);
      expect(resting).toEqual([calm.backgroundColor, "rgba(0, 0, 0, 0)", resting[2], resting[3], true, [true, true, true]]);
      expect(under).toEqual([calm.outlineColor, "rgba(0, 0, 0, 0)", resting[2], resting[3], true, [true, true, true]]);
      await userEvent.click(field());
      field().select();
      await userEvent.keyboard("file:///etc/hosts{Enter}");
      controller.refuseAddress(TypedAddressRefusal.NotWeb);
      await fixture.whenStable();

      expect([style.backgroundColor, style.borderTopColor]).toEqual([getComputedStyle(find(".probe")).backgroundColor, getComputedStyle(find(".error")).borderTopColor]);
    });

    it(`keeps an empty field's hint readable on both fills, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const address: HTMLElement = find(".nol-browser-toolbar-address");
      const ratio = (): number => ContrastFixture.ratio(ContrastFixture.parse(getComputedStyle(field(), "::placeholder").color), ContrastFixture.backgroundOf(address));
      const resting: number = ratio();
      await userEvent.hover(address);

      expect([resting, ratio()].map(t => t >= 4.5)).toEqual([true, true]);
    });
  }

  it("leaves the resting field as the system draws it under forced colours, with its line and one weight", async () => {
    await ForcedColorsFixture.activateAsync();
    await loadAsync("https://docs.example.com/pricing");
    const style: CSSStyleDeclaration = getComputedStyle(find(".nol-browser-toolbar-address"));

    expect([style.borderTopStyle, style.borderTopColor, getComputedStyle(find(".nol-browser-toolbar-host")).fontWeight]).toEqual(["solid", ForcedColorsFixture.resolve("CanvasText"), "400"]);
  });

  for (const [mode, isForced] of [[ThemeMode.Light, false], [ThemeMode.Dark, false], [ThemeMode.Dark, true]] as const) {
    it(`draws the address once in every state of the field, in the ${isForced ? "forced colours" : mode} look`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      if (isForced)
        await ForcedColorsFixture.activateAsync();
      const place = (): DOMRect => find(".nol-browser-toolbar-place").getBoundingClientRect();
      const inkAsync = async (): Promise<[number, number]> => {
        await measuredAsync();
        const box: DOMRect = place();
        const image = new Image();
        image.src = `data:image/png;base64,${await page.screenshot({ element: find(".nol-browser-toolbar-place"), save: false })}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [image.width, image.height];
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (context === null)
          throw new Error("The canvas has no 2D context.");
        context.drawImage(image, 0, 0);
        const pixels: Uint8ClampedArray = context.getImageData(0, 0, image.width, image.height).data;
        const empty: number = (Math.floor(image.height / 2) * image.width + image.width - 1) * 4;
        const background: number[] = [pixels[empty] ?? 0, pixels[empty + 1] ?? 0, pixels[empty + 2] ?? 0];
        const drawn: number[] = [];
        for (let x = 0; x < image.width; x++)
          for (let y = 0; y < image.height; y++) {
            const at: number = (y * image.width + x) * 4;
            if (background.some((t, i) => Math.abs((pixels[at + i] ?? 0) - t) > 64)) {
              drawn.push(x);
              break;
            }
          }
        const scale: number = image.width / box.width;
        return [(drawn[0] ?? Number.NaN) / scale, ((drawn.at(-1) ?? Number.NaN) + 1) / scale];
      };
      const layer = (): [number, number] => {
        const range = document.createRange();
        range.selectNodeContents(find(".nol-browser-toolbar-shown"));
        const text: DOMRect = range.getBoundingClientRect();
        return [text.left - place().left, text.right - place().left];
      };
      const own = (): [number, number] => {
        const probe: HTMLSpanElement = find(".nol-browser-toolbar-place").appendChild(document.createElement("span"));
        probe.style.cssText = "position: absolute; visibility: hidden; white-space: pre";
        probe.textContent = field().value;
        const width: number = probe.getBoundingClientRect().width;
        probe.remove();
        const left: number = field().getBoundingClientRect().left - place().left;
        return [left, left + width];
      };
      const misdrawn: [string, number[]][] = [];
      const checkAsync = async (name: string, text: () => [number, number]): Promise<void> => {
        const [inkLeft, inkRight] = await inkAsync();
        const [textLeft, textRight] = text();
        if (!(Math.abs(inkLeft - textLeft) <= 2 && Math.abs(inkRight - textRight) <= 2))
          misdrawn.push([name, [inkLeft, inkRight, textLeft, textRight].map(t => Math.round(t * 10) / 10)]);
      };
      const checkRestingAsync = async (name: string): Promise<void> => {
        await checkAsync(name, layer);
        const shown: HTMLElement = find(".nol-browser-toolbar-shown");
        shown.style.visibility = "hidden";
        const [inkLeft, inkRight] = await inkAsync();
        shown.style.visibility = "";
        if (!Number.isNaN(inkLeft))
          misdrawn.push([`${name}, the input's own text`, [inkLeft, inkRight].map(t => Math.round(t * 10) / 10)]);
      };
      await loadAsync("https://example.com/");
      await checkRestingAsync("resting");
      await userEvent.click(field());
      await fixture.whenStable();
      await checkAsync("focused, all of it selected", own);
      field().dispatchEvent(new FocusEvent("blur"));
      await fixture.whenStable();
      await checkRestingAsync("resting while the window's focus is elsewhere, the field still focused in it with its selection");
      await loadAsync("https://example.com/next");
      await checkRestingAsync("after the page's own navigation while the window's focus is elsewhere");
      field().dispatchEvent(new FocusEvent("focus"));
      await fixture.whenStable();
      await checkAsync("focused again as the window takes the focus back", own);
      await userEvent.keyboard("exa");
      await fixture.whenStable();
      await checkAsync("while typing", own);
      await userEvent.keyboard("{Escape}");
      await fixture.whenStable();
      await checkAsync("focused after Escape puts back the page's address", own);
      field().blur();
      await fixture.whenStable();
      await checkRestingAsync("resting after the field gives up the focus");

      expect([document.activeElement === field(), misdrawn]).toEqual([false, []]);
    });
  }
});
