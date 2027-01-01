/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeDetectorRef, Component, ErrorHandler, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { WebViewEventKind, WebViewPermissionSetting } from "@noldova/desktop.protocol";
import { LinkPlace, WindowPartTokens } from "@noldova/desktop.window";
import { Announcer, DefaultTheme, SelectComponent, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PageComponent } from "../../../../src/app/components/page/page.component.ts";
import { PaneState } from "../../../../src/app/enums/pane-state.ts";
import { RefusedRequest } from "../../../../src/app/enums/refused-request.ts";
import type { PaneTab } from "../../../../src/app/models/pane-tab.ts";
import { ViewFaviconEvent } from "../../../../src/app/models/view-favicon-event.ts";
import { ViewLoadFailureEvent } from "../../../../src/app/models/view-load-failure-event.ts";
import { ViewNewWindowEvent } from "../../../../src/app/models/view-new-window-event.ts";
import { ViewRefusalEvent } from "../../../../src/app/models/view-refusal-event.ts";
import { ViewRequestRefusalEvent } from "../../../../src/app/models/view-request-refusal-event.ts";
import { ViewStateEvent } from "../../../../src/app/models/view-state-event.ts";
import { ViewZoomEvent } from "../../../../src/app/models/view-zoom-event.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { AccessibilityTreeFixture } from "../../../fixtures/accessibility-tree.fixture.ts";
import { ContrastFixture } from "../../../fixtures/contrast.fixture.ts";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture.ts";
import { FakeWebView, type FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";
import { LiveRegionFixture } from "../../../fixtures/live-region.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

class RoundedBounds {
  public readonly x: number;
  public readonly y: number;
  public readonly width: number;
  public readonly height: number;

  public constructor(x: number, y: number, width: number, height: number) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }
}

class StateActionCase {
  public readonly name: typeof PaneState.Failed | typeof PaneState.Refused | typeof PaneState.Crashed;
  public readonly label: string;

  public constructor(name: typeof PaneState.Failed | typeof PaneState.Refused | typeof PaneState.Crashed, label: string) {
    this.name = name;
    this.label = label;
  }
}

class TypedRefusalCase {
  public readonly reason: string;
  public readonly address: string;

  public constructor(reason: string, address: string) {
    this.reason = reason;
    this.address = address;
  }
}

class ContrastPair {
  public readonly name: string;
  public readonly ratio: number;
  public readonly minimum: number;

  public constructor(name: string, ratio: number, minimum: number) {
    this.name = name;
    this.ratio = ratio;
    this.minimum = minimum;
  }
}

class FocusContrastCase {
  public readonly name: string;
  public readonly target: () => HTMLElement;
  public readonly measure: () => number;

  public constructor(name: string, target: () => HTMLElement, measure: () => number) {
    this.name = name;
    this.target = target;
    this.measure = measure;
  }
}

class BarActionCase {
  public readonly name: string;
  public readonly action: number;

  public constructor(name: string, action: number) {
    this.name = name;
    this.action = action;
  }
}

// What the person does while the page of a tab they opened again is on its way, and whether the page takes the focus as it shows.
class OpeningStepCase {
  public readonly title: string;
  public readonly actAsync: () => Promise<void>;
  public readonly isTaken: boolean;

  public constructor(title: string, actAsync: () => Promise<void>, isTaken: boolean) {
    this.title = title;
    this.actAsync = actAsync;
    this.isTaken = isTaken;
  }
}

class FocusCueCase {
  public readonly name: string;
  public readonly target: () => HTMLElement;
  public readonly ring: () => HTMLElement;

  public constructor(name: string, target: () => HTMLElement, ring: () => HTMLElement) {
    this.name = name;
    this.target = target;
    this.ring = ring;
  }
}

// How an entered address is lost after its page took the focus, and whether the person moved to Back before that.
class EnteredLoss {
  public readonly title: string;
  public readonly isAtBack: boolean;
  public readonly event: ViewLoadFailureEvent | ViewRefusalEvent | ViewStateEvent;

  public constructor(title: string, isAtBack: boolean, event: ViewLoadFailureEvent | ViewRefusalEvent | ViewStateEvent) {
    this.title = title;
    this.isAtBack = isAtBack;
    this.event = event;
  }
}

@Component({
  imports: [PageComponent],
  template: `<button type="button" class="before">Before</button><div class="frame" style="height: 30rem" [style.width.px]="width()">@if (isShown()) {<nol-browser-page [instance]="instance()" />}</div>
    <div class="probe" style="background: var(--nol-panel); border-radius: var(--nol-radius-small)"></div>`
})
class HostComponent {
  public readonly instance: WritableSignal<string> = signal("");
  public readonly isShown: WritableSignal<boolean> = signal(true);
  public readonly width: WritableSignal<number> = signal(640);
}

describe("PageComponent", () => {
  let context: WindowContext;
  let pages: Pages;
  let fixture: ComponentFixture<HostComponent> | null;
  let element: HTMLElement;
  let errors: unknown[];
  let checkedErrors: number;
  let allowed: Error | null;
  let isShown: WritableSignal<boolean>;

  function expectErrors(expected: readonly unknown[]): void {
    expect(errors).toEqual(expected);
    checkedErrors = errors.length;
  }

  function surface(): FakeWebViews {
    return context.views;
  }

  function find<T extends HTMLElement = HTMLElement>(selector: string): T {
    const found: T | null = element.querySelector<T>(selector);
    if (Object.isNull(found))
      throw new MissingPartError(`${selector} on the page`);
    return found;
  }

  function field(): HTMLInputElement {
    return find<HTMLInputElement>("input.nol-browser-toolbar-field");
  }

  // A field of another part of the window.
  function besideField(): HTMLInputElement {
    const found: HTMLInputElement | null = document.querySelector<HTMLInputElement>("input.beside");
    if (Object.isNull(found))
      throw new MissingPartError("field beside the page");
    return found;
  }

  function button(...names: string[]): HTMLButtonElement {
    const found: HTMLButtonElement | undefined = [...find("nol-browser-toolbar").querySelectorAll<HTMLButtonElement>("button")]
      .find(t => names.some(name => t.getAttribute("aria-label") === name));
    if (Object.isUndefined(found))
      throw new MissingPartError(`${names.join(" or ")} button on the toolbar`);
    return found;
  }

  function stateActions(name: string): HTMLButtonElement[] {
    return [...element.querySelectorAll<HTMLButtonElement>(".nol-browser-page-state-action")].filter(t => t.textContent?.trim() === name);
  }

  function stateAction(name: string): HTMLButtonElement {
    const found: HTMLButtonElement | undefined = stateActions(name)[0];
    if (Object.isUndefined(found))
      throw new MissingPartError(`${name} action on the page's state`);
    return found;
  }

  function menuItem(name: string): HTMLButtonElement | undefined {
    return [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-toolbar-menu button")]
      .find(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() === name);
  }

  function openedInstance(index: number = -1): string {
    const opened = context.opened.at(index);
    if (Object.isUndefined(opened))
      throw new MissingPartError(`page document opened at ${index}`);
    return opened.instance;
  }

  function describedText(): string | undefined {
    const id: string | null = field().getAttribute("aria-describedby");
    if (Object.isNull(id))
      throw new MissingPartError("aria-describedby on the address field");
    const described: HTMLElement | null = document.getElementById(id);
    if (Object.isNull(described))
      throw new MissingPartError(`element with the id ${id} the address field's aria-describedby names`);
    return described.textContent?.trim();
  }

  function nameOf(control: HTMLElement): string {
    const name: string | undefined = control.getAttribute("aria-label") ?? control.textContent?.trim();
    if (Object.isUndefined(name))
      throw new MissingPartError("name, aria-label or text, on a button");
    return name;
  }

  function heading(): string | undefined {
    return element.querySelector(".nol-browser-page-state-heading")?.textContent?.trim();
  }

  function notice(): string | undefined {
    return element.querySelector(".nol-browser-request-notice-message")?.textContent?.trim();
  }

  function boundsOf(box: DOMRect): RoundedBounds {
    return new RoundedBounds(Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height));
  }

  function rem(pixels: number): number {
    return Math.round(pixels / AppearanceFixture.toPixels(1) * 10000) / 10000;
  }

  function requestsOf(method: string): JsonValue[] {
    return context.requests.filter(t => t.method === method).map(t => t.parameters);
  }

  function answerWith(method: string, reply: () => JsonValue): void {
    const answer: (method: string, parameters: JsonValue) => Promise<JsonValue> = context.answerRequest;
    context.answerRequest = (asked: string, parameters: JsonValue) => asked === method ? Promise.resolve(reply()) : answer(asked, parameters);
  }

  function press(target: Element, init: KeyboardEventInit): KeyboardEvent {
    const event: KeyboardEvent = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  function withMod(key: string, code: string, init: KeyboardEventInit = {}): KeyboardEventInit {
    return navigator.platform.startsWith("Mac") ? { key, code, metaKey: true, ...init } : { key, code, ctrlKey: true, ...init };
  }

  async function stableAsync(): Promise<void> {
    await fixture?.whenStable();
  }

  function mount(instance: string, width: number = 640): void {
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.instance.set(instance);
    fixture.componentInstance.width.set(width);
    fixture.autoDetectChanges();
    const native: unknown = fixture.nativeElement;
    if (!(native instanceof HTMLElement))
      throw new MissingPartError("element in the fixture");
    element = native;
  }

  async function showAsync(instance: string, width: number = 640): Promise<void> {
    mount(instance, width);
    await vi.waitFor(() => expect(element.querySelector("nol-browser-toolbar, nol-browser-page-state")).not.toBeNull());
    await stableAsync();
  }

  async function openAsync(url: string | null = null, width: number = 640): Promise<FakeWebView> {
    await showAsync(pages.open("workspace-1", url), width);
    const view: FakeWebView | undefined = surface().views.at(-1);
    if (Object.isUndefined(view))
      throw new MissingPartError("view the page opened");
    return view;
  }

  function keepNewPage(): void {
    answerWith(BrowserMethods.readBookmarks, () => ({ bookmarks: [{ id: 1, folder: null, name: "Docs", url: "https://docs.example.com/", isFavorite: true }], icons: [] }));
    answerWith(BrowserMethods.readClosedPages, () => ({ pages: [{ instance: "closed-1", url: "https://shop.example/pricing", title: "Pricing", image: null }] }));
    answerWith(BrowserMethods.reopenClosedPage, () => ({ instance: crypto.randomUUID(), url: "https://shop.example/pricing", title: "Pricing", image: null }));
  }

  function keepGroups(count: number): void {
    const page = (index: number): JsonValue => ({ instance: `page-${index}`, url: `https://g${index}.example/`, title: `Page ${index}`, image: null });
    let isDeleted: boolean = false;
    answerWith(BrowserMethods.readTabGroups, () => ({
      groups: Array.from({ length: count }, (_, index) => ({ id: `group-${index}`, name: `Group ${index}`, color: "Blue", pages: [page(index)], keptAt: count - index })).slice(isDeleted ? 1 : 0),
      restorable: isDeleted ? ["group-0"] : []
    }));
    answerWith(BrowserMethods.deleteTabGroup, () => {
      isDeleted = true;
      return true;
    });
    answerWith(BrowserMethods.restoreTabGroup, () => {
      isDeleted = false;
      return true;
    });
    answerWith(BrowserMethods.reopenTabGroup, () => ({ id: "group-0", name: "Group 0", color: "Blue", pages: [page(0)], keptAt: 5 }));
    answerWith(BrowserMethods.openTabGroupPage, () => page(0));
  }

  async function openClosedMenuAsync(): Promise<readonly (string | undefined)[]> {
    button("More").click();
    await stableAsync();
    menuItem("Recently closed")?.click();
    await stableAsync();
    return [...document.querySelectorAll(".nol-browser-closed-menu .nol-menu-item-label")].map(t => t.textContent?.trim());
  }

  function tiles(): readonly (string | undefined)[] {
    return [...element.querySelectorAll(".nol-browser-new-page .tile .name")].map(t => t.textContent?.trim());
  }

  function closedRows(): readonly (string | undefined)[] {
    return [...element.querySelectorAll(".nol-browser-new-page .row .name")].map(t => t.textContent?.trim());
  }

  // A new tab of the person's own, with one favorite and one closed tab to show.
  async function openNewPageAsync(): Promise<FakeWebView> {
    keepNewPage();
    await pages.bookmarks.readAsync();
    await pages.closedPages.readAsync();
    await showAsync(pages.open("links", null));
    const view: FakeWebView | undefined = surface().views.at(-1);
    if (Object.isUndefined(view))
      throw new MissingPartError("view the new tab opened");
    return view;
  }

  async function placeAsync(width: number = 640): Promise<FakeWebView> {
    const view: FakeWebView = await openAsync("https://one.example/", width);
    await vi.waitFor(() => expect(view.isShown).toBe(true));
    return view;
  }

  async function placeClosedPopupAsync(): Promise<FakeWebView> {
    const showing = vi.spyOn(pages, "showAsync");
    const view: FakeWebView = await placeAsync();
    const tab: PaneTab | null = await showing.mock.results[0]?.value;
    tab?.controller.refuseRequest(RefusedRequest.PopupSite, "https://sso.company.example");
    await stableAsync();
    return view;
  }

  async function stateAsync(name: typeof PaneState.Failed | typeof PaneState.Refused | typeof PaneState.Crashed): Promise<FakeWebView> {
    const view: FakeWebView = await placeAsync();
    await view.navigateAsync("https://two.example/");
    if (name === PaneState.Failed) {
      surface().script("https://gone.example/", { kind: "fail", code: -105, description: "ERR_NAME_NOT_RESOLVED" });
      await view.navigateAsync("https://gone.example/");
    } else if (name === PaneState.Refused)
      view.emit(new ViewRefusalEvent("https://blocked.example/", "https://blocked.example", false));
    else
      view.crash();
    await stableAsync();
    await vi.waitFor(() => expect(view.isShown).toBe(false));
    return view;
  }

  async function typeAsync(text: string): Promise<void> {
    await userEvent.click(field());
    await userEvent.keyboard(`${text}{Enter}`);
  }

  beforeEach(() => {
    errors = [];
    checkedErrors = 0;
    allowed = null;
    isShown = signal(true);
    fixture = null;
    context = new WindowContext();
    const answer: (method: string, parameters: JsonValue) => Promise<JsonValue> = context.answerRequest;
    context.answerRequest = (method: string, parameters: JsonValue) => method !== BrowserMethods.allowTypedAddress ? answer(method, parameters)
      : Object.isNull(allowed) ? Promise.resolve({ kind: "Allowed", origin: "https://example.com" }) : Promise.reject(allowed);
    pages = new Pages(context);
    AppearanceFixture.apply();
    TestBed.configureTestingModule({
      providers: [
        { provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } },
        { provide: WindowPartTokens.context, useValue: context },
        { provide: WindowPartTokens.shown, useValue: isShown },
        { provide: WindowPartTokens.windowInFront, useValue: signal(true) }
      ]
    });
  });

  afterEach(async () => {
    try {
      (await AppearanceFixture.parkPointerAsync()).remove();
    }
    finally {
      // Vitest skips Angular's own reset after a hook that rejects, so the next test could not configure its module.
      fixture?.destroy();
      TestBed.resetTestingModule();
      pages.close();
      AppearanceFixture.reset();
    }
    expect(errors.slice(checkedErrors)).toEqual([]);
  });

  it("puts the toolbar above the page area, and the page's question, its wait for a security key, a link's question and the notice above the view's place in it", async () => {
    await openAsync();
    const tags = (parent: Element): string[] => [...parent.children].map(t => t.tagName.toLowerCase());

    expect([tags(find("nol-browser-page")), tags(find(".nol-browser-page-area"))]).toEqual([["nol-browser-toolbar", "div"], ["nol-browser-permission-question", "nol-browser-security-key-notice", "nol-browser-app-link-question", "nol-browser-request-notice", "div", "nol-browser-zoom-panel", "nol-browser-link-label"]]);
  });

  it("keeps what the person chooses in Site details, and reports a choice that failed", async () => {
    const view: FakeWebView = await placeAsync();
    const kept: unknown[] = [];
    context.webViews.answer("permissionsAsync", () => Promise.resolve([]));
    context.webViews.answer("setPermissionAsync", (_profileKey, choice) => {
      kept.push(choice.toJson());
      return Promise.resolve(true);
    });
    const selects = (): readonly SelectComponent[] => fixture?.debugElement.queryAll(By.directive(SelectComponent)).map(t => t.componentInstance as SelectComponent) ?? [];
    button("Site details").click();
    await vi.waitFor(() => expect(selects()).toHaveLength(3));

    selects()[0]?.valueChange.emit(WebViewPermissionSetting.Block);
    await vi.waitFor(() => expect(view.calls.at(-1)).toBe("reload"));
    const unkept: Error = new Error("The choice can't be kept.");
    context.webViews.answer("setPermissionAsync", () => Promise.reject(unkept));
    selects()[1]?.valueChange.emit(WebViewPermissionSetting.Block);
    await vi.waitFor(() => expect(errors).toHaveLength(1));

    expect(kept).toEqual([{ origin: "https://one.example", permission: "Camera", setting: "Block" }]);
    expectErrors([unkept]);
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    it(`opens its page at the address it was opened with, over the view's place 0.25rem in from the document's sides and bottom, on the panel, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const view: FakeWebView = await placeAsync();
      const host = find("nol-browser-page");
      const box = host.getBoundingClientRect();
      const place = find(".nol-browser-page-view");
      const area = place.getBoundingClientRect();
      const probe = getComputedStyle(find(".probe"));

      expect([view.calls[0], view.profileKey, heading()]).toEqual(["navigate https://one.example/", "workspace-1", undefined]);
      expect([rem(area.left - box.left), rem(box.right - area.right), rem(box.bottom - area.bottom), Math.round(area.top - find("nol-browser-toolbar").getBoundingClientRect().bottom)])
        .toEqual([0.25, 0.25, 0.25, 0]);
      expect([getComputedStyle(host).backgroundColor, getComputedStyle(place).borderTopLeftRadius]).toEqual([probe.backgroundColor, probe.borderTopLeftRadius]);
      await vi.waitFor(() => expect(boundsOf(view.element.getBoundingClientRect())).toEqual(boundsOf(area)));
    });
  }

  it("takes the view to the document's sides and bottom, with no rounded corners, in an app that is a browser itself, below a notice", async () => {
    context.answer("isBrowserApp", true);
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    const view: FakeWebView = await placeAsync();
    const box = find("nol-browser-page").getBoundingClientRect();
    const place = find(".nol-browser-page-view");
    const area = place.getBoundingClientRect();
    await vi.waitFor(() => expect(boundsOf(view.element.getBoundingClientRect())).toEqual(boundsOf(area)));
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example"));
    await stableAsync();
    const bar = find(".nol-browser-request-notice-bar").getBoundingClientRect();
    const below = place.getBoundingClientRect();

    const toolbar = find("nol-browser-toolbar").getBoundingClientRect();
    expect([area.left - box.left, box.right - area.right, box.bottom - area.bottom]).toEqual([0, 0, 0]);
    expect(Math.round(area.top - toolbar.bottom)).toBe(0);
    expect(getComputedStyle(place).borderRadius).toBe("0px");
    expect([rem(bar.left - box.left), rem(below.top - bar.bottom), box.bottom - below.bottom]).toEqual([0.25, 0.25, 0]);
  });

  it("draws Back, Forward, Reload and More as high as the address field, 1.5rem, in line with it", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await placeAsync();
    const field = find(".nol-browser-toolbar-address").getBoundingClientRect();

    for (const control of [button("Back"), button("Forward"), button("Reload", "Stop"), button("More")]) {
      const box = control.getBoundingClientRect();
      expect([rem(box.width), rem(box.height), rem(box.top - field.top), rem(box.bottom - field.bottom)]).toEqual([1.5, 1.5, 0, 0]);
    }
    expect(rem(field.height)).toBe(1.5);
  });

  it("mounts a new page's view in the view's place at once, hidden, and its first address loads only once it is mounted", async () => {
    surface().script("https://slow.example/", { kind: "pending" });

    const view: FakeWebView = await openAsync("https://slow.example/");
    await vi.waitFor(() => expect(view.calls).toContain("navigate https://slow.example/"));

    expect([view.host === find(".nol-browser-page-view"), view.calls.slice(0, 2)]).toEqual([true, ["navigate https://slow.example/", "mount"]]);
  });

  it("starts a page opened without an address in its address field, with the empty state's message and its view mounted hidden", async () => {
    const view: FakeWebView = await openAsync();

    await vi.waitFor(() => expect(document.activeElement).toBe(field()));
    expect([heading(), view.isShown, view.calls]).toEqual(["Search or type an address", false, ["mount"]]);
  });

  it("shows the favorites and the closed tabs on a new tab of the person's own, and follows the setting", async () => {
    await openNewPageAsync();
    const shown: readonly unknown[] = [tiles(), closedRows(), heading(), field().placeholder];
    context.settings.set("browser.newTabPage", false);
    context.raiseSettingChanged("browser.newTabPage", false, null, true);
    await stableAsync();
    const off: readonly unknown[] = [tiles(), heading(), field().placeholder];
    context.settings.set("browser.newTabPage", true);
    context.raiseSettingChanged("browser.newTabPage", true, null, true);
    await stableAsync();

    expect([shown, off, tiles()]).toEqual([[["Docs"], ["Pricing"], undefined, "Search or type an address"], [[], "Search or type an address", ""], ["Docs"]]);
  });

  it("shows neither on the empty tab a start opened, whose address field has the focus", async () => {
    keepNewPage();
    await pages.bookmarks.readAsync();
    await pages.closedPages.readAsync();
    pages.openBlank();
    await showAsync(context.opened.at(-1)?.instance ?? "");

    await vi.waitFor(() => expect(document.activeElement).toBe(field()));
    expect([tiles(), closedRows(), heading()]).toEqual([[], [], "Search or type an address"]);
  });

  it("shows neither on a workspace's new tab, and only that there are no closed groups yet on the person's own with nothing to show", async () => {
    keepNewPage();
    await pages.bookmarks.readAsync();
    await pages.closedPages.readAsync();
    await openAsync();
    const inWorkspace: readonly unknown[] = [tiles(), closedRows(), heading(), element.querySelector("nol-browser-closed-groups")];
    fixture?.destroy();
    answerWith(BrowserMethods.readBookmarks, () => ({ bookmarks: [], icons: [] }));
    answerWith(BrowserMethods.readClosedPages, () => ({ pages: [] }));
    await pages.bookmarks.readAsync();
    await pages.closedPages.readAsync();
    await showAsync(pages.open("links", null));

    expect([inWorkspace, tiles(), closedRows(), heading(), find("nol-browser-closed-groups .none").textContent?.trim()]).toEqual([[[], [], "Search or type an address", null], [], [], undefined, "No closed groups yet"]);
  });

  it("opens a closed group from the new tab page, or one page of it, and deletes one and brings it back, and shows it again when that fails", async () => {
    keepGroups(1);
    await pages.keptGroups.readAsync();
    await openNewPageAsync();
    find(".bin").click();
    await stableAsync();
    find(".deleted button").click();
    await stableAsync();
    const failure: Error = new Error("The history is locked.");
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.deleteTabGroup ? Promise.reject(failure) : answer(method, parameters);
    find(".bin").click();
    await vi.waitFor(() => expectErrors([failure]));
    await vi.waitFor(() => expect(element.querySelector(".look")).not.toBeNull());
    find(".look").click();
    await stableAsync();
    find(".page").click();
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.openTabGroupPage)).toEqual([{ instance: "page-0" }]));
    find(".acts button").click();
    await vi.waitFor(() => expect(context.openedGroups.map(t => t.name)).toEqual(["Group 0"]));

    expect([requestsOf(BrowserMethods.deleteTabGroup), requestsOf(BrowserMethods.restoreTabGroup)]).toEqual([[{ instance: "group-0" }, { instance: "group-0" }], [{ instance: "group-0" }]]);
  });

  it("reports a closed group or a page of one that can't be opened", async () => {
    keepGroups(1);
    await pages.keptGroups.readAsync();
    await openNewPageAsync();
    const failure: Error = new Error("The history is locked.");
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenTabGroup || method === BrowserMethods.openTabGroupPage ? Promise.reject(failure) : answer(method, parameters);
    find(".look").click();
    await stableAsync();
    find(".page").click();
    find(".acts button").click();

    await vi.waitFor(() => expectErrors([failure, failure]));
  });

  it("has the last three closed groups under More, where All closed groups opens a new tab of the person's own, which lists them, and all of them while the new tab page is off", async () => {
    keepGroups(5);
    await pages.keptGroups.readAsync();
    await openAsync();
    button("More").click();
    await stableAsync();
    const inWorkspace: unknown = menuItem("Recently closed");
    await userEvent.keyboard("{Escape}");
    fixture?.destroy();
    await openNewPageAsync();
    const onNewPage: readonly unknown[] = await openClosedMenuAsync();
    await userEvent.keyboard("{Escape}{Escape}");
    fixture?.destroy();
    await showAsync(pages.open("links", "https://docs.example.com/"));
    const onPage: readonly unknown[] = await openClosedMenuAsync();
    const before: number = context.opened.length;
    [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-closed-menu button")].find(t => t.textContent?.includes("All closed groups"))?.click();
    const opened: readonly unknown[] = context.opened.slice(before).map(t => [t.title, t.after]);
    context.settings.set("browser.newTabPage", false);
    context.raiseSettingChanged("browser.newTabPage", false, null, true);
    await stableAsync();
    const whileOff: readonly unknown[] = await openClosedMenuAsync();
    [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-closed-menu button")].at(0)?.click();
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.reopenTabGroup)).toEqual([{ instance: "group-0" }]));

    const three: readonly string[] = ["Group 0", "Group 1", "Group 2"];
    expect([inWorkspace, onNewPage, onPage, opened, whileOff]).toEqual([undefined, [...three, "Pricing"], [...three, "All closed groups", "Pricing"], [["New tab", null]], [...three, "Group 3", "Group 4", "Pricing"]]);
  });

  it("lists in the menu each of the tabs closed last, also two at one address, and opens the one chosen", async () => {
    const tabs: readonly JsonValue[] = Array.from({ length: 9 }, (_, index) => ({ instance: `closed-${index}`, url: index < 2 ? "https://example.com/" : `https://c${index}.example/`, title: `Closed ${index}`, image: null }));
    await openNewPageAsync();
    answerWith(BrowserMethods.readClosedPages, () => ({ pages: tabs }));
    await pages.closedPages.readAsync();
    await stableAsync();
    const onPage: readonly (string | undefined)[] = closedRows();
    const inMenu: readonly unknown[] = await openClosedMenuAsync();
    [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-closed-menu button")].find(t => t.textContent?.includes("Closed 1"))?.click();
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.reopenClosedPage)).toEqual([{ instance: "closed-1" }]));

    expect([onPage.slice(0, 2), inMenu]).toEqual([["Closed 0", "Closed 2"], Array.from({ length: 8 }, (_, index) => `Closed ${index}`)]);
  });

  it("goes to a favorite in the tab itself, allowed as typed, with the focus on its page, and opens one behind with Ctrl", async () => {
    const view: FakeWebView = await openNewPageAsync();
    find(".tile").dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    await vi.waitFor(() => expect(context.opened.at(-1)?.title).toBe("https://docs.example.com/"));
    const behind: boolean | undefined = context.opened.at(-1)?.activate;
    const isStaying: boolean = tiles().length > 0;
    find(".tile").focus();
    find(".tile").click();
    await vi.waitFor(() => expect(view.calls).toContain("navigate https://docs.example.com/"));
    await stableAsync();

    expect([behind, isStaying, tiles(), document.activeElement, requestsOf(BrowserMethods.allowTypedAddress).length]).toEqual([false, true, [], find("webview"), 2]);
  });

  it("gives the page of a closed tab the person opens again from its row the focus", async () => {
    await openNewPageAsync();
    find(".nol-browser-new-page .row").click();
    await vi.waitFor(() => expect(context.opened.at(-1)?.title).toBe("https://shop.example/pricing"));

    await showAsync(openedInstance());

    await vi.waitFor(() => expect(document.activeElement).toBe(find("webview")));
  });

  for (const { title, actAsync, isTaken } of [
    new OpeningStepCase("leaves the focus in the address field the person clicks", () => userEvent.click(field()), false),
    new OpeningStepCase("leaves the focus in the address field the person reaches from Reload with the address key alone", async () => {
      button("Reload").focus();
      const mod: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
      await userEvent.keyboard(`{${mod}>}l{/${mod}}`);
      expect(document.activeElement).toBe(field());
    }, false),
    new OpeningStepCase("leaves the focus in a field beside the page the person clicks", () => userEvent.click(besideField()), false),
    new OpeningStepCase("takes the focus after a key pressed where nothing has it", () => userEvent.keyboard("{Shift}"), true),
    new OpeningStepCase("takes the focus after a click where the page will be", () => userEvent.click(find(".nol-browser-page-view")), true),
    new OpeningStepCase("takes the focus from Reload, which has it from the page's state, also after a key there", async () => {
      button("Reload").focus();
      await userEvent.keyboard("{Shift}");
    }, true),
    new OpeningStepCase("takes the focus from a field beside the page that a menu gave it back to", async () => besideField().focus(), true)
  ])
    it(`the page of a closed tab, held back as it opens, ${title}`, async () => {
      const beside: HTMLInputElement = document.createElement("input");
      beside.className = "beside";
      document.body.append(beside);
      onTestFinished(() => beside.remove());
      surface().script("https://shop.example/pricing", { kind: "unheard" });
      await openNewPageAsync();
      find(".nol-browser-new-page .row").click();
      await vi.waitFor(() => expect(context.opened.at(-1)?.title).toBe("https://shop.example/pricing"));
      // A key from before the tab shows doesn't count.
      await userEvent.keyboard("{Shift}");
      await showAsync(openedInstance());
      await vi.waitFor(() => expect(surface().views.at(-1)?.calls).toContain("navigate https://shop.example/pricing"));

      await actAsync();
      const focused: Element | null = document.activeElement;
      surface().views.at(-1)?.emit(new ViewStateEvent("https://shop.example/pricing", "", true, false, false));
      await vi.waitFor(() => expect(surface().views.at(-1)?.isShown).toBe(true));
      await stableAsync();

      expect([focused === find("webview"), document.activeElement === (isTaken ? find("webview") : focused)]).toEqual([false, true]);
    });

  it("hears no key or press of the person's once it is gone", async () => {
    onTestFinished(() => void vi.restoreAllMocks());
    const added = vi.spyOn(document, "addEventListener");
    const removed = vi.spyOn(document, "removeEventListener");
    const listenersOf = (calls: readonly (readonly unknown[])[], name: string): ReadonlySet<unknown> => new Set(calls.filter(t => t[0] === name && t[2] === true).map(t => t[1]));
    await openAsync("https://one.example/");
    const keys: ReadonlySet<unknown> = listenersOf(added.mock.calls, "keydown");
    const presses: ReadonlySet<unknown> = listenersOf(added.mock.calls, "pointerdown");

    fixture?.destroy();

    expect([keys.size > 0, presses.size > 0]).toEqual([true, true]);
    expect(listenersOf(removed.mock.calls, "keydown")).toEqual(keys);
    expect(listenersOf(removed.mock.calls, "pointerdown")).toEqual(presses);
  });

  it("opens a closed tab again from its row in place of the new tab, and from its key in the page and in the toolbar", async () => {
    const view: FakeWebView = await openNewPageAsync();
    const instance: string = openedInstance();
    find(".nol-browser-new-page .row").click();
    await vi.waitFor(() => expect(context.closed).toEqual([instance]));
    view.emitOther(WebViewEventKind.Key, { name: "reopen" });
    const pressed: KeyboardEvent = press(find(".nol-browser-toolbar-field"), withMod("T", "KeyT", { shiftKey: true }));
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.reopenClosedPage)).toHaveLength(3));

    expect([pressed.defaultPrevented, requestsOf(BrowserMethods.reopenClosedPage), context.opened[1]?.title]).toEqual([true, [{ instance: "closed-1" }, { instance: null }, { instance: null }], "https://shop.example/pricing"]);
  });

  it("hands a favorite and a closed tab that don't open to the error handler", async () => {
    const view: FakeWebView = await openNewPageAsync();
    const failure: Error = new Error("gone");
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.reopenClosedPage || method === BrowserMethods.allowTypedAddress ? Promise.reject(failure) : answer(method, parameters);
    find(".nol-browser-new-page .row").click();
    find(".tile").dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    view.emitOther(WebViewEventKind.Key, { name: "reopen" });

    await vi.waitFor(() => expectErrors([failure, failure, failure]));
  });

  it("starts a page opened without an address in a pane narrower than 16rem with its field shown across the row and focused", async () => {
    await openAsync(null, AppearanceFixture.toPixels(15.75));

    await vi.waitFor(() => expect(document.activeElement).toBe(field()));
    await stableAsync();
    expect([field().getClientRects().length > 0, button("Back").getClientRects().length]).toEqual([true, 0]);
  });

  it("drives its page from the toolbar", async () => {
    const view: FakeWebView = await placeAsync();
    await view.navigateAsync("https://two.example/");
    await stableAsync();

    button("Back").click();

    await vi.waitFor(() => expect(view.calls).toContain("back"));
  });

  it("goes back and forward as its toolbar does when the person asks for it with the mouse, a key or a swipe, and nowhere at the end of the history", async () => {
    const view: FakeWebView = await placeAsync();
    await view.navigateAsync("https://two.example/");
    await stableAsync();
    const moves = (): readonly string[] => view.calls.filter(t => t === "back" || t === "forward");

    view.emitOther(WebViewEventKind.History, { action: "Forward" });
    view.emitOther(WebViewEventKind.History, { action: "Back" });
    await vi.waitFor(() => expect(button("Forward").getAttribute("aria-disabled")).toBeNull());
    const atStart = moves();
    view.emitOther(WebViewEventKind.History, { action: "Back" });
    view.emitOther(WebViewEventKind.History, { action: "Forward" });
    await vi.waitFor(() => expect(button("Back").getAttribute("aria-disabled")).toBeNull());

    expect([atStart, moves()]).toEqual([["back"], ["back", "forward"]]);
  });

  it("shows the state's message in place of the view, and places the view again once its page loads", async () => {
    const view: FakeWebView = await stateAsync(PaneState.Crashed);

    expect(heading()).toBe("This page stopped working");
    await view.navigateAsync("https://one.example/");
    await stableAsync();

    await vi.waitFor(() => expect([heading(), view.isShown]).toEqual([undefined, true]));
    expect(errors).toEqual([]);
  });

  for (const row of [new StateActionCase(PaneState.Failed, "Try again"), new StateActionCase(PaneState.Refused, "Back"), new StateActionCase(PaneState.Crashed, "Reload")]) {
    it(`moves the focus to Reload before ${row.label} takes the ${row.name} page's message away, which then shows the page`, async () => {
      const view: FakeWebView = await stateAsync(row.name);
      const action = find<HTMLButtonElement>("button.nol-browser-page-state-action");
      action.focus();

      expect(action.textContent?.trim()).toBe(row.label);
      action.click();
      await stableAsync();

      await vi.waitFor(() => expect([heading(), view.isShown]).toEqual([undefined, true]));
      expect([document.activeElement, errors]).toEqual([button("Reload", "Stop"), []]);
    });
  }

  it("shows a page that loaded while its document was hidden from right after it opened, once the document shows again", async () => {
    mount(pages.open("workspace-1", null));
    const changes: ChangeDetectorRef | undefined = fixture?.componentRef.injector.get(ChangeDetectorRef);
    changes?.detach();
    await vi.waitFor(() => expect(surface().views.at(-1)?.calls).toContain("mount"));
    const view: FakeWebView | undefined = surface().views.at(-1);
    await view?.navigateAsync("https://one.example/");
    const before: boolean | undefined = view?.isShown;

    changes?.reattach();
    changes?.markForCheck();

    await vi.waitFor(() => expect([heading(), view?.isShown]).toEqual([undefined, true]));
    expect(before).toBe(false);
  });

  it("moves the focus to Reload when the message holding it goes because its page loads", async () => {
    const view: FakeWebView = await stateAsync(PaneState.Failed);
    find<HTMLButtonElement>("button.nol-browser-page-state-action").focus();

    await view.navigateAsync("https://one.example/again");
    await stableAsync();

    await vi.waitFor(() => expect([heading(), view.isShown]).toEqual([undefined, true]));
    expect(document.activeElement).toBe(button("Reload", "Stop"));
  });

  it("takes the Tab key through the toolbar, the address field, Site details, More, the notice and the message, one stop each", async () => {
    const view: FakeWebView = await stateAsync(PaneState.Failed);
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://gone.example"));
    await stableAsync();
    const stops = [button("Back"), field(), button("Add to bookmarks"), button("Site details"), button("More"), find("button.nol-browser-request-notice-action"), find("button.nol-browser-page-state-action")];
    find<HTMLButtonElement>("button.before").focus();
    const forward: (Element | null)[] = [];
    const backward: (Element | null)[] = [];

    for (let index = 0; index < stops.length; index++) {
      await userEvent.tab();
      forward.push(document.activeElement);
    }
    for (let index = 1; index < stops.length; index++) {
      await userEvent.tab({ shift: true });
      backward.push(document.activeElement);
    }

    expect([forward, backward]).toEqual([stops, stops.slice(0, -1).reverse()]);
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    it(`shows a refused request at the top of the page area and places the view 0.25rem under it, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const view: FakeWebView = await placeAsync();
      view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example"));
      await stableAsync();
      const area = find(".nol-browser-page-area").getBoundingClientRect();
      const bar = find(".nol-browser-request-notice-bar").getBoundingClientRect();
      const place = find(".nol-browser-page-view").getBoundingClientRect();

      expect([Math.round(bar.top - area.top), rem(place.top - bar.bottom), notice()]).toEqual([0, 0.25, `This page can't download files here.`]);
      await vi.waitFor(() => expect(boundsOf(view.element.getBoundingClientRect())).toEqual(boundsOf(place)));
      expect([view.isShown, errors]).toEqual([true, []]);
    });
  }

  it("keeps the page in its place when a notice, with a button or without, takes the place of a question", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    const view: FakeWebView = await placeAsync();
    fixture?.componentInstance.width.set(1200);
    await stableAsync();
    const measured: unknown[] = [];
    const measure = (bar: string, part: string): void => {
      const area = find(".nol-browser-page-area").getBoundingClientRect();
      const box = find(bar).getBoundingClientRect();
      const starts = [`${part}-glyph`, `${part}-message`].map(t => rem(find(t).getBoundingClientRect().left - area.left));
      measured.push([rem(box.left - area.left), rem(area.right - box.right), rem(box.height), rem(find(".nol-browser-page-view").getBoundingClientRect().top - area.top), ...starts]);
    };
    view.emitOther(WebViewEventKind.PermissionRequested, { id: "1", origin: "https://one.example", permissions: ["Camera"], fromPress: true, canRemember: true });
    await stableAsync();
    measure(".nol-browser-permission-question-row", ".nol-browser-permission-question");
    view.emitOther(WebViewEventKind.PermissionSettled, { id: "1" });
    view.emitOther(WebViewEventKind.AppLinkRequested, { id: "1", origin: "https://one.example", scheme: "example-meetings", app: "Example Meetings" });
    await stableAsync();
    measure(".nol-browser-app-link-row", ".nol-browser-app-link");
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "1" });
    for (const request of [RefusedRequest.FileChooser, RefusedRequest.Permission, RefusedRequest.AppMissing]) {
      view.emit(new ViewRequestRefusalEvent(request, "https://one.example"));
      await stableAsync();
      measure(".nol-browser-request-notice-bar", ".nol-browser-request-notice");
    }

    expect(measured).toEqual(new Array<unknown>(5).fill(measured[0]));
  });

  it("wraps a long app name whole in a narrow pane, with the page right under the question and under the notice that takes its place", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    const view: FakeWebView = await placeAsync();
    const app: string = `Example ${"Meetings".repeat(6)}`;
    const gapUnder = (bar: string): number => rem(find(".nol-browser-page-view").getBoundingClientRect().top - find(bar).getBoundingClientRect().bottom);
    const askAsync = async (width: number, id: string): Promise<number> => {
      fixture?.componentInstance.width.set(width);
      view.emitOther(WebViewEventKind.AppLinkRequested, { id, origin: "https://one.example", scheme: "example-meetings", app });
      await stableAsync();
      return find(".nol-browser-app-link-row").getBoundingClientRect().height;
    };
    const wide: number = await askAsync(1200, "1");
    const narrow: number = await askAsync(240, "2");
    const row: HTMLElement = find(".nol-browser-app-link-row");
    const message: HTMLElement = find(".nol-browser-app-link-message");
    const text: Range = document.createRange();
    text.selectNodeContents(message);
    const drawn: DOMRect = text.getBoundingClientRect();
    const box: DOMRect = row.getBoundingClientRect();
    const isWhole: boolean = drawn.left >= box.left && drawn.right <= box.right && drawn.top >= box.top && drawn.bottom <= box.bottom;
    const question: readonly unknown[] = [message.textContent?.includes(app), isWhole, row.scrollWidth <= row.clientWidth, getComputedStyle(message).textOverflow, gapUnder(".nol-browser-app-link-row")];
    view.emitOther(WebViewEventKind.AppLinkSettled, { id: "2" });
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.AppMissing, "https://one.example"));
    await stableAsync();

    expect(narrow).toBeGreaterThan(wide);
    expect([question, gapUnder(".nol-browser-request-notice-bar")]).toEqual([[true, true, true, "clip", 0.25], 0.25]);
  });

  it("opens the page in the external browser from a refused request's notice, through the window part's link call in the system's place, whatever the Links settings say", async () => {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example"));
    await stableAsync();

    find<HTMLButtonElement>("button.nol-browser-request-notice-action").click();

    await vi.waitFor(() => expect(context.links).toEqual(["https://one.example/"]));
    expect(context.linkPlaces).toEqual([LinkPlace.System]);
    expect(errors).toEqual([]);
  });

  it("allows the site a pop-up was closed for from the notice's Allow, keeps the page where it is and takes the notice away", async () => {
    const view: FakeWebView = await placeClosedPopupAsync();
    const calls: string[] = [...view.calls];

    find<HTMLButtonElement>("button.nol-browser-request-notice-action").click();
    await stableAsync();

    expect(context.requests.filter(t => t.method === BrowserMethods.allowTypedAddress).at(-1)?.parameters).toEqual({ profileKey: "workspace-1", url: "https://sso.company.example" });
    expect([notice(), view.calls, context.links, errors]).toEqual([undefined, calls, [], []]);
  });

  it("hands a failure to allow a closed pop-up's site to the error handler", async () => {
    await placeClosedPopupAsync();
    const failure: Error = new Error("The runtime part is gone.");
    allowed = failure;

    find<HTMLButtonElement>("button.nol-browser-request-notice-action").click();

    await vi.waitFor(() => expectErrors([failure]));
  });

  it("hands a link the window part failed to open from the notice to the error handler", async () => {
    const failure: Error = new Error("No browser.");
    vi.spyOn(context, "openLinkAsync").mockRejectedValue(failure);
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example"));
    await stableAsync();

    find<HTMLButtonElement>("button.nol-browser-request-notice-action").click();

    await vi.waitFor(() => expectErrors([failure]));
  });

  function popupItem(name: string): HTMLButtonElement | undefined {
    return [...document.querySelectorAll<HTMLButtonElement>(".nol-browser-toolbar-popup-menu button[nol-menu-item]")]
      .find(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() === name);
  }

  async function blockAsync(): Promise<FakeWebView> {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewNewWindowEvent("https://ads.example.com/", false, "https://one.example"));
    await stableAsync();
    find<HTMLButtonElement>("button.nol-browser-toolbar-popup").click();
    await vi.waitFor(() => expect(popupItem("Open the pop-up")).toBeDefined());
    return view;
  }

  it("blocks a pop-up with no press without a notice, and opens it from the address bar's sign as a page of its own in the same workspace, moving the focus to Reload", async () => {
    await blockAsync();

    expect([notice(), context.opened.length]).toEqual([undefined, 1]);
    popupItem("Open the pop-up")?.click();
    await stableAsync();

    await vi.waitFor(() => expect(document.activeElement === button("Reload", "Stop")).toBe(true));
    expect([context.opened.at(-1)?.title, Object.isNull(element.querySelector(".nol-browser-toolbar-popup"))]).toEqual(["https://ads.example.com/", true]);
    await pages.showAsync(openedInstance());
    expect(surface().views.at(-1)?.profileKey).toBe("workspace-1");
  });

  it("adds the page's site to the sites allowed pop-ups from the address bar's sign, and opens the blocked pop-up", async () => {
    await blockAsync();

    popupItem("Always allow pop-ups from one.example")?.click();
    await stableAsync();

    await vi.waitFor(() => expect([context.settings.get("browser.popupSites"), document.activeElement === button("Reload", "Stop")]).toEqual(["one.example", true]));
    expect([context.opened.at(-1)?.title, Object.isNull(element.querySelector(".nol-browser-toolbar-popup"))]).toEqual(["https://ads.example.com/", true]);
  });

  async function turnBlockingAsync(shield: string): Promise<void> {
    button(shield).click();
    await stableAsync();
    (await vi.waitFor(() => {
      const track: HTMLInputElement | null = document.querySelector<HTMLInputElement>(".nol-browser-site-details nol-switch input");
      expect(track).not.toBeNull();
      return track as HTMLInputElement;
    })).click();
  }

  it("turns blocking off for the page's site from its details, keeps it in Settings and loads the page again", async () => {
    const view: FakeWebView = await placeAsync();
    const reload = vi.spyOn(view, "reloadAsync");
    context.emit(BrowserEvents.pageBlocking, { instance: openedInstance(), state: "On", count: 1, hosts: [{ host: "ads.example", count: 1 }], tracking: "Off", isTrackingPending: false });
    await stableAsync();

    await turnBlockingAsync("1 request blocked on this page");

    await vi.waitFor(() => expect([context.settings.get("browser.unblockedSites"), reload.mock.calls.length]).toEqual(["one.example", 1]));
  });

  it("hands a reload that fails after the choice to the error handler", async () => {
    const view: FakeWebView = await placeAsync();
    const failure: RangeError = new RangeError("gone");
    vi.spyOn(view, "reloadAsync").mockRejectedValue(failure);
    context.emit(BrowserEvents.pageBlocking, { instance: openedInstance(), state: "On", count: 0, hosts: [], tracking: "Off", isTrackingPending: false });
    await stableAsync();

    await turnBlockingAsync("No requests blocked on this page");

    await vi.waitFor(() => expectErrors([failure]));
  });

  it("says so when Settings doesn't keep the choice, and loads nothing", async () => {
    const view: FakeWebView = await placeAsync();
    const reload = vi.spyOn(view, "reloadAsync");
    context.settingFailure = new RangeError("refused");
    context.emit(BrowserEvents.pageBlocking, { instance: openedInstance(), state: "On", count: 0, hosts: [], tracking: "Off", isTrackingPending: false });
    await stableAsync();

    await turnBlockingAsync("No requests blocked on this page");

    await vi.waitFor(() => expect(notice()).toContain("Settings didn't save whether ads are blocked on this site, so nothing changed."));
    expect([reload.mock.calls.length, context.logs.at(-1)]).toEqual([0, "Whether ads are blocked on a site wasn't saved: RangeError."]);
  });

  async function turnTrackingAsync(): Promise<void> {
    context.emit(BrowserEvents.pageBlocking, { instance: openedInstance(), state: "Off", count: 0, hosts: [], tracking: "On", isTrackingPending: false });
    await stableAsync();
    await turnBlockingAsync("Cross-site tracking is stopped on this site");
  }

  it("stops tracking no more on the page's site from its details, and loads the page again once its view has the choice", async () => {
    const view: FakeWebView = await placeAsync();
    const reload = vi.spyOn(view, "reloadAsync");
    const readying: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? readying.promise : answer(method, parameters);

    await turnTrackingAsync();
    await vi.waitFor(() => expect(context.requests.filter(t => t.method === BrowserMethods.readyPage).at(-1)?.parameters).toEqual({ instance: openedInstance() }));
    const before: readonly unknown[] = [context.settings.get("browser.trackingSites"), reload.mock.calls.length];
    readying.resolve(null);

    await vi.waitFor(() => expect([before, reload.mock.calls.length]).toEqual([["one.example", 0], 1]));
  });

  it("logs a view that may not have the choice yet and loads the page again, and hands a reload that fails to the error handler", async () => {
    const view: FakeWebView = await placeAsync();
    const failure: RangeError = new RangeError("gone");
    vi.spyOn(view, "reloadAsync").mockRejectedValue(failure);
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? Promise.reject(new TypeError("busy")) : answer(method, parameters);

    await turnTrackingAsync();

    await vi.waitFor(() => expectErrors([failure]));
    expect(context.logs.at(-1)).toBe("A page loads again before its view surely has the choice about cross-site tracking: TypeError.");
  });

  it("says so when Settings doesn't keep the choice about tracking, and loads nothing", async () => {
    const view: FakeWebView = await placeAsync();
    const reload = vi.spyOn(view, "reloadAsync");
    context.settingFailure = new RangeError("refused");

    await turnTrackingAsync();

    await vi.waitFor(() => expect(notice()).toContain("Settings didn't save whether cross-site tracking is stopped on this site, so nothing changed."));
    expect([reload.mock.calls.length, context.logs.at(-1)]).toEqual([0, "Whether cross-site tracking is stopped on a site wasn't saved: RangeError."]);
  });

  it("moves the focus to Reload when the notice holding it goes with the page's next load", async () => {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example"));
    await stableAsync();
    find<HTMLButtonElement>("button.nol-browser-request-notice-action").focus();

    await view.navigateAsync("https://one.example/next");
    await stableAsync();

    expect([notice(), document.activeElement, errors]).toEqual([undefined, button("Reload", "Stop"), []]);
  });

  it("gives the toolbar the window part's link call, which opens the page outside in the system's place, whatever the Links settings say", async () => {
    await placeAsync();

    button("More").click();
    await stableAsync();
    menuItem("Open in external browser")?.click();

    await vi.waitFor(() => expect(context.links).toEqual(["https://one.example/"]));
    expect(context.linkPlaces).toEqual([LinkPlace.System]);
    expect(errors).toEqual([]);
  });

  it("offers no other browser, in More or on a notice, in an app that is a browser itself", async () => {
    context.answer("isBrowserApp", true);
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "https://one.example"));
    await stableAsync();

    button("More").click();
    await stableAsync();

    expect([notice(), element.querySelector("button.nol-browser-request-notice-action")]).toEqual([expect.any(String), null]);
    expect([menuItem("Copy address"), menuItem("Open in external browser")]).toEqual([expect.any(HTMLElement), undefined]);
  });

  async function actAsync(state: "Acting" | "Asking" | "Idle" | "Ended", instance: string = openedInstance(), aimed: JsonObject = {}): Promise<void> {
    context.emit(BrowserEvents.pageActivity, { instance, activity: "call-1", agentName: "Scout", action: "Clicking", state, box: null, point: null, refusal: null, isHandedOver: false, ...aimed });
    await stableAsync();
  }

  it("shows the teammate's bar between the toolbar and the page area while its call acts, and places the view under it", async () => {
    const view: FakeWebView = await placeAsync();

    await actAsync("Acting");

    const tags = (parent: Element): string[] => [...parent.children].map(t => t.tagName.toLowerCase());
    const bar: DOMRect = find("nol-browser-agent-bar").getBoundingClientRect();
    const area: DOMRect = find(".nol-browser-page-view").getBoundingClientRect();
    expect([tags(find("nol-browser-page")), [...find(".nol-browser-agent-bar-row").children].map(t => t.textContent?.trim())])
      .toEqual([["nol-browser-toolbar", "nol-browser-agent-bar", "div"], ["smart_toy", "Scout is using this page", "Take over", "Stop teammate"]]);
    expect([Math.round(bar.top - find("nol-browser-toolbar").getBoundingClientRect().bottom), Math.round(area.top - bar.bottom)]).toEqual([0, 0]);
    await vi.waitFor(() => expect(boundsOf(view.element.getBoundingClientRect())).toEqual(boundsOf(area)));
  });

  it("shows the bar of a tab shared with a teammate, with the site it may use, stops sharing from it, and takes it away once the share ends", async () => {
    const view: FakeWebView = await placeAsync();
    await view.navigateAsync("https://two.example/inbox");
    const instance: string = openedInstance();
    const share: JsonObject = { instance, session: "session-1", agentName: "Scout", sites: [] };

    context.emit(BrowserEvents.pageShares, { shares: [{ ...share, instance: "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a" }] });
    await stableAsync();
    const other: boolean = Object.isNull(element.querySelector("nol-browser-agent-bar"));
    context.emit(BrowserEvents.pageShares, { shares: [share] });
    await stableAsync();
    const bare: string | undefined = find(".nol-browser-agent-bar-message").textContent?.trim();
    context.emit(BrowserEvents.pageShares, { shares: [{ ...share, sites: ["https://one.example"] }] });
    await stableAsync();
    const elsewhere: string | undefined = find(".nol-browser-agent-bar-message").textContent?.trim();
    context.emit(BrowserEvents.pageShares, { shares: [{ ...share, sites: ["https://two.example"] }] });
    await stableAsync();

    expect([other, bare, elsewhere, find(".nol-browser-agent-bar-message").textContent?.trim()])
      .toEqual([true, "Shared with Scout", "Shared with Scout", "Shared with Scout · two.example"]);
    answerWith(BrowserMethods.readTargetShares, () => WindowContext.directTab(instance));
    await pages.targets.refreshAsync();
    find<HTMLButtonElement>(".nol-browser-agent-bar-stop-sharing").click();
    expect(requestsOf(BrowserMethods.stopTargetShare)).toMatchObject([{ instance, generation: 1, session: "session-1" }]);
    context.emit(BrowserEvents.pageShares, { shares: [] });
    await stableAsync();
    expect(element.querySelector("nol-browser-agent-bar")).toBeNull();
  });

  it("says on a refused page of a shared tab that taking over opens any site, with Take over on the bar, once the teammate acted there, also when no call or control is left", async () => {
    await stateAsync(PaneState.Refused);
    const instance: string = openedInstance();
    context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "session-1", agentName: "Scout", sites: [] }] });
    await stableAsync();
    const detail = (): string | undefined => find(".nol-browser-page-state-detail").textContent?.trim();
    const takeOvers = (): HTMLButtonElement[] => [...find("nol-browser-agent-bar").querySelectorAll("button")].filter(t => t.textContent?.trim() === "Take over");
    await actAsync("Idle", instance);
    const read: (string | undefined)[] = [detail(), ...takeOvers().map(t => t.textContent?.trim())];

    context.emit(BrowserEvents.listedPages, { held: [instance], opened: [], asking: [] });
    await actAsync("Ended", instance);
    const held: string | undefined = detail();
    takeOvers()[0]?.click();
    context.emit(BrowserEvents.listedPages, { held: [], opened: [], asking: [] });
    await stableAsync();

    const open: (string | number | undefined)[] = [detail(), takeOvers().length];
    context.emit(BrowserEvents.listedPages, { held: [instance], opened: [], asking: [] });
    context.emit(BrowserEvents.pageShares, { shares: [] });
    await stableAsync();

    expect([...read, held, ...open, detail()]).toEqual(["This address isn't among the sites this workspace allows. Type it in the address field to open it.",
      "This tab is shared with Scout, so it opens only the sites this workspace allows. Take over to open any site.",
      "This address isn't among the sites this workspace allows. Type it in the address field to open it.", 0,
      "This address isn't among the sites this workspace allows. Type it in the address field to open it."]);
    expect(requestsOf(BrowserMethods.stopPage)).toEqual([{ instance, isTakingOver: true }]);
  });

  it("stops the share shown on the bar even when its first snapshot is still pending", async () => {
    await placeAsync();
    const instance = openedInstance();
    const snapshot = Promise.withResolvers<JsonValue>();
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readTargetShares ? snapshot.promise : answer(method, parameters);
    const pending = pages.targets.refreshAsync();
    context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "session-1", agentName: "Scout", sites: [] }] });
    await stableAsync();
    find<HTMLButtonElement>(".nol-browser-agent-bar-stop-sharing").click();
    expect(requestsOf(BrowserMethods.stopTargetShare)).toEqual([]);
    snapshot.resolve(WindowContext.directTab(instance, 2));
    await pending;
    await stableAsync();
    expect(requestsOf(BrowserMethods.stopTargetShare)).toMatchObject([{ instance, generation: 2, session: "session-1" }]);
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    it(`aligns a failed Stop with the bar and clears it when sharing ends in ${mode}`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await placeAsync();
      const instance = openedInstance();
      answerWith(BrowserMethods.readTargetShares, () => WindowContext.directTab(instance));
      await pages.targets.refreshAsync();
      const share = { instance, session: "session-1", agentName: "Scout", sites: [] };
      context.emit(BrowserEvents.pageShares, { shares: [share] });
      answerWith(BrowserMethods.stopTargetShare, () => null);
      await stableAsync();
      find<HTMLButtonElement>(".nol-browser-agent-bar-stop-sharing").click();
      await vi.waitFor(() => expect(find('[role="alert"]').textContent).toContain("stop sharing"));
      await document.fonts.ready;
      const bar = find("nol-browser-agent-bar").getBoundingClientRect();
      const alert = find('[role="alert"]').getBoundingClientRect();
      expect(alert.top).toBe(bar.bottom);
      expect(alert.height).toBeGreaterThan(0);
      const glyph = find(".nol-browser-stop-failure-glyph");
      const message = find(".nol-browser-stop-failure-message");
      expect(message.textContent?.trim()).toBe("Couldn't stop sharing. This tab is still shared. Try again.");
      expect(glyph.textContent?.trim()).toBe("error");
      expect([rem(glyph.getBoundingClientRect().left - find(".nol-browser-agent-bar-glyph").getBoundingClientRect().left),
        rem(message.getBoundingClientRect().left - find(".nol-browser-agent-bar-message").getBoundingClientRect().left)]).toEqual([0, 0]);
      context.emit(BrowserEvents.pageShares, { shares: [] });
      await stableAsync();
      expect(element.querySelector('[role="alert"]')).toBeNull();
      context.emit(BrowserEvents.pageShares, { shares: [share] });
      await stableAsync();
      expect(element.querySelector('[role="alert"]')).toBeNull();
    });
  }

  it("keeps the warning through a refresh of the same recipient only", async () => {
    await placeAsync();
    const instance = openedInstance();
    const targetId = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    let shareId = "d545901d-0337-45ec-8172-643f2008623a";
    answerWith(BrowserMethods.readTargetShares, () => ({
      version: 1, epoch: "6948e566-34c6-4a52-9098-9d694c150e2c", revision: 1,
      tabs: [{ instance, generation: 1, recipient: { kind: "target", targetId, targetLabel: "Research", shareId } }]
    }));
    await pages.targets.refreshAsync();
    answerWith(BrowserMethods.stopTargetShare, () => null);
    await stableAsync();
    find<HTMLButtonElement>(".nol-browser-agent-bar-stop-sharing").click();
    await vi.waitFor(() => expect(find('[role="alert"]').textContent).toContain("stop sharing"));
    await pages.targets.refreshAsync();
    await stableAsync();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    shareId = "d9aa3ec0-52b9-4014-9763-4031fc905682";
    await pages.targets.refreshAsync();
    await stableAsync();
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it("discards a late Stop failure after another share replaces the first", async () => {
    await placeAsync();
    const instance = openedInstance();
    answerWith(BrowserMethods.readTargetShares, () => WindowContext.directTab(instance));
    await pages.targets.refreshAsync();
    const pending = Promise.withResolvers<JsonValue>();
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.stopTargetShare ? pending.promise : answer(method, parameters);
    context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "one", agentName: "Scout", sites: [] }] });
    await stableAsync();
    find<HTMLButtonElement>(".nol-browser-agent-bar-stop-sharing").click();
    context.emit(BrowserEvents.pageShares, { shares: [{ instance, session: "two", agentName: "Sky", sites: [] }] });
    await stableAsync();
    pending.resolve(null);
    await vi.waitFor(() => expect(context.logs.at(-1)).toContain("sharing may not have stopped"));
    await stableAsync();
    expect(find(".nol-browser-agent-bar-message").textContent).toContain("Sky");
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it("takes the bar away when the call ends, and shows none for another page's call", async () => {
    await placeAsync();
    await actAsync("Asking");
    expect(find("nol-browser-agent-bar").textContent).toContain("is waiting for your answer");

    await actAsync("Ended");
    await actAsync("Acting", "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a");

    expect(element.querySelector("nol-browser-agent-bar")).toBeNull();
  });

  it("stops the teammate's calls on the page from the bar's Stop, and takes the page over from its Take over", async () => {
    await placeAsync();
    await actAsync("Acting");
    const instance: string = openedInstance();

    find<HTMLButtonElement>(".nol-browser-agent-bar-action:last-child").click();
    find<HTMLButtonElement>(".nol-browser-agent-bar-action:first-of-type").click();

    expect(requestsOf(BrowserMethods.stopPage)).toEqual([{ instance, isTakingOver: false }, { instance, isTakingOver: true }]);
  });

  it("takes the Tab key from More through the bar's Take over and Stop, one stop each, and back", async () => {
    await placeAsync();
    await actAsync("Acting");
    const [takeOver, stop] = [...element.querySelectorAll<HTMLButtonElement>(".nol-browser-agent-bar-action")];
    button("More").focus();
    const order: (Element | null)[] = [];

    for (let index = 0; index < 2; index++) {
      await userEvent.tab();
      order.push(document.activeElement);
    }
    await userEvent.tab({ shift: true });
    order.push(document.activeElement);

    expect(order).toEqual([takeOver, stop, takeOver]);
  });

  const leavingStates: readonly ("Asking" | "Ended")[] = ["Asking", "Ended"];
  for (const state of leavingStates) {
    it(`moves the focus from the bar's Stop to Reload when the call ${state === "Asking" ? "starts asking" : "ends"}, and leaves a focus elsewhere alone`, async () => {
      await placeAsync();
      await actAsync("Acting");
      [...element.querySelectorAll<HTMLButtonElement>(".nol-browser-agent-bar-action")].at(-1)?.focus();

      await actAsync(state);

      expect(document.activeElement).toBe(button("Reload", "Stop"));
      await actAsync("Acting");
      field().focus();
      await actAsync(state);
      expect(document.activeElement).toBe(field());
    });
  }

  it("marks a click's element over the live page in the view's layer while the call acts or asks, keeps the bar, and closes the layer at its end", async () => {
    const view: FakeWebView = await placeAsync();
    const box: JsonObject = { x: 40, y: 30, width: 120, height: 24 };

    await actAsync("Acting", undefined, { box });
    await vi.waitFor(() => expect(view.layerElement?.querySelector(".nol-browser-agent-mark-text")?.textContent?.trim()).toBe("Scout · clicking"));
    await actAsync("Asking", undefined, { box });

    await vi.waitFor(() => expect(view.layerElement?.querySelector(".nol-browser-agent-mark-text")?.textContent?.trim()).toBe("Scout · waiting for your answer"));
    const rem: number = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    await vi.waitFor(() => {
      const ring: DOMRect | undefined = view.layerElement?.querySelector(".nol-browser-agent-mark-ring")?.getBoundingClientRect();
      const area: DOMRect = find(".nol-browser-page-view").getBoundingClientRect();
      expect(Object.isUndefined(ring) ? null : [ring.left - area.left, ring.top - area.top]).toEqual([40 - rem / 4, 30 - rem / 4]);
    });
    const marks: NodeListOf<Element> = element.querySelectorAll("nol-browser-agent-mark");
    expect([view.layersOpened, marks.length, view.layerElement?.contains(marks.item(0)), !Object.isNull(element.querySelector("nol-browser-agent-bar"))])
      .toEqual([1, 1, true, true]);
    await actAsync("Ended", undefined, { box });
    expect(view.layerElement).toBeNull();
  });

  it("draws the mark at the view's zoom, from the page's pixels, and follows a zoom while it shows", async () => {
    const view: FakeWebView = await placeAsync();
    await view.setZoomAsync(1.5);
    await stableAsync();
    const box: JsonObject = { x: 40, y: 30, width: 120, height: 24 };
    const rem: number = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const ring = (): readonly number[] | null => {
      const drawn: DOMRect | undefined = view.layerElement?.querySelector(".nol-browser-agent-mark-ring")?.getBoundingClientRect();
      const area: DOMRect = find(".nol-browser-page-view").getBoundingClientRect();
      return Object.isUndefined(drawn) ? null : [drawn.left - area.left, drawn.top - area.top, drawn.width, drawn.height];
    };

    await actAsync("Acting", undefined, { box });
    await vi.waitFor(() => expect(ring()).toEqual([60 - rem / 4, 45 - rem / 4, 180 + rem / 2, 36 + rem / 2]));
    await view.setZoomAsync(1);
    await stableAsync();

    await vi.waitFor(() => expect(ring()).toEqual([40 - rem / 4, 30 - rem / 4, 120 + rem / 2, 24 + rem / 2]));
    await actAsync("Ended", undefined, { box });
  });

  it("gives the error handler a layer that fails to open, and shows the bar without a mark", async () => {
    const view: FakeWebView = await placeAsync();
    const failure: Error = new Error("The mark didn't load.");
    view.layerFailure = failure;

    await actAsync("Acting", undefined, { box: { x: 40, y: 30, width: 120, height: 24 } });

    await vi.waitFor(() => expectErrors([failure]));
    expect([view.layerElement, !Object.isNull(element.querySelector("nol-browser-agent-bar"))]).toEqual([null, true]);
  });

  it("leaves the page live for a longer call or an element with no box, with the bar alone", async () => {
    const view: FakeWebView = await placeAsync();

    await actAsync("Acting", undefined, { action: "Waiting", box: { x: 0, y: 0, width: 10, height: 10 } });
    await actAsync("Acting", undefined, { action: "Typing" });

    expect([element.querySelector("nol-browser-agent-mark"), view.isShown, !Object.isNull(element.querySelector("nol-browser-agent-bar"))]).toEqual([null, true, true]);
  });

  function expectOverView(overlay: Element, view: FakeWebView): void {
    const box: DOMRect = overlay.getBoundingClientRect();
    const page: DOMRect = view.element.getBoundingClientRect();
    const left: number = Math.max(box.left, page.left);
    const right: number = Math.min(box.right, page.right);
    const top: number = Math.max(box.top, page.top);
    const bottom: number = Math.min(box.bottom, page.bottom);
    const hit: Element | null = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);

    expect([right > left && bottom > top, !Object.isNull(hit) && overlay.contains(hit), view.isShown, view.element.checkVisibility({ visibilityProperty: true })])
      .toEqual([true, true, true, true]);
  }

  it("keeps the bar and the mark while the module's menu lies over the live page", async () => {
    const view: FakeWebView = await placeAsync();
    await actAsync("Acting", undefined, { box: { x: 40, y: 30, width: 120, height: 24 } });
    await vi.waitFor(() => expect(document.querySelector("nol-browser-agent-mark")).not.toBeNull());

    button("More").click();
    await stableAsync();
    const menu: Element = await vi.waitFor(() => {
      const found: Element | null = document.querySelector(".nol-browser-toolbar-menu");
      expect(found).not.toBeNull();
      if (Object.isNull(found))
        throw new MissingPartError("open menu on the toolbar");
      return found;
    });

    expectOverView(menu, view);
    expect([!Object.isNull(element.querySelector("nol-browser-agent-bar")), !Object.isNull(document.querySelector("nol-browser-agent-mark"))]).toEqual([true, true]);
    await userEvent.keyboard("{Escape}");
    await stableAsync();
  });

  async function askToClearAsync(): Promise<HTMLElement> {
    button("More").click();
    await stableAsync();
    menuItem("Clear browsing data…")?.click();
    await stableAsync();
    return vi.waitFor(() => {
      const dialog: HTMLElement | null = document.querySelector<HTMLElement>("nol-browser-browsing-data-dialog");
      expect(dialog).not.toBeNull();
      if (Object.isNull(dialog))
        throw new MissingPartError("open clear browsing data dialog");
      return dialog;
    });
  }

  function dialogButton(dialog: HTMLElement, name: "clear" | "cancel"): HTMLButtonElement {
    const found: HTMLButtonElement | null = dialog.querySelector<HTMLButtonElement>(`button.nol-browser-clear-data-${name}`);
    if (Object.isNull(found))
      throw new MissingPartError(`${name} button in the dialog`);
    return found;
  }

  function dialogPart(dialog: HTMLElement, selector: string): HTMLElement {
    const found: HTMLElement | null = dialog.querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new MissingPartError(`${selector} in the dialog`);
    return found;
  }

  it("asks what to clear of the workspace's browsing data, over the live page, with the focus on Cancel, and clears it on Clear", async () => {
    const view: FakeWebView = await placeAsync();

    const dialog: HTMLElement = await askToClearAsync();

    await vi.waitFor(() => expect(document.activeElement).toBe(dialogButton(dialog, "cancel")));
    expectOverView(dialogPart(dialog, "nol-dialog"), view);
    expect([[...dialog.querySelectorAll<HTMLInputElement>("input")].map(t => t.checked), requestsOf(BrowserMethods.clearBrowsingData)]).toEqual([[true, false, false], []]);
    dialogButton(dialog, "clear").click();
    await stableAsync();

    await vi.waitFor(() => expect(requestsOf(BrowserMethods.clearBrowsingData)).toEqual([{ profileKey: "workspace-1", part: "SiteData", since: null }]));
    await vi.waitFor(() => expect(document.querySelector("nol-browser-browsing-data-dialog")).toBeNull());
    expect([view.isShown, errors]).toEqual([true, []]);
  });

  it("offers the history too in a tab of the person's own, and opens the History page from More", async () => {
    await showAsync(pages.open("links", "https://one.example/"));

    const dialog: HTMLElement = await askToClearAsync();
    const chosen: readonly boolean[] = [...dialog.querySelectorAll<HTMLInputElement>("input")].map(t => t.checked);
    dialogButton(dialog, "cancel").click();
    await stableAsync();
    button("More").click();
    await stableAsync();
    menuItem("History")?.click();
    await stableAsync();

    expect(chosen).toEqual([true, true, false, false]);
    expect(context.opened.at(-1)?.name).toBe("browser.history");
  });

  it("shows the address a tab opens with until its page says its own, and marks it neither secure nor insecure", async () => {
    const ready: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const answer = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.readyPage ? ready.promise : answer(method, parameters);
    surface().script("http://one.example/pricing", { kind: "awaited" });
    const view: FakeWebView = await openAsync("http://one.example/pricing");
    const waiting: readonly unknown[] = [field().value, element.querySelector(".nol-browser-toolbar")?.textContent?.includes("Not secure") ?? false];
    ready.resolve(null);
    await vi.waitFor(() => expect(view.calls).toContain("navigate http://one.example/pricing"));
    await stableAsync();
    const loading: string = field().value;
    view.emit(new ViewStateEvent("https://one.example/plans", "Plans", false, false, false));
    await stableAsync();

    expect([waiting, loading, field().value]).toEqual([["http://one.example/pricing", false], "http://one.example/pricing", "https://one.example/plans"]);
  });

  it("says that a PDF waits for the agent to stop using the tab, and loads it at a press on Show it once the agent is done", async () => {
    const view: FakeWebView = await placeAsync();
    await actAsync("Idle");
    view.emit(new ViewStateEvent("https://one.example/plan.pdf", "", true, false, false));
    view.emit(new ViewStateEvent("https://one.example/plan.pdf", "", false, false, false, true));
    await stableAsync();
    const message = (): string | undefined => element.querySelector(".nol-browser-request-notice-message")?.textContent?.trim();
    const waiting: string | undefined = message();
    await actAsync("Ended");
    const ready: string | undefined = message();
    find<HTMLButtonElement>("button.nol-browser-request-notice-action").click();
    await stableAsync();

    expect([waiting, ready, view.calls.at(-1)]).toEqual(["This page is a PDF. You can see it once the agent stops using this tab.", "This page is a PDF.", "reload"]);
  });

  it("opens Settings on the Browser page from More, and tells of a failure", async () => {
    const run = vi.spyOn(context, "runCommandAsync");
    const failure: Error = new Error("gone");
    await showAsync(pages.open("links", "https://one.example/"));
    run.mockResolvedValueOnce(null).mockRejectedValueOnce(failure);
    for (let press = 0; press < 2; press++) {
      button("More").click();
      await stableAsync();
      menuItem("Settings")?.click();
      await stableAsync();
    }

    expect(run.mock.calls).toEqual([["desktop.openSettings", { page: "Browser" }], ["desktop.openSettings", { page: "Browser" }]]);
    expectErrors([failure]);
  });

  it("keeps the page the tab shows with its title and icon at a press on the star, and opens the Bookmarks page from More", async () => {
    const image: string = "data:image/png;base64,iVBORw0KGgo=";
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewStateEvent("https://one.example/", "One", false, false, false));
    view.emit(new ViewFaviconEvent(image));
    await stableAsync();

    button("Add to bookmarks").click();
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.addBookmark)).toEqual([{ url: "https://one.example/", name: "One", image }]));
    button("More").click();
    await stableAsync();
    menuItem("Bookmarks")?.click();
    await stableAsync();

    expect(context.opened.at(-1)?.name).toBe("browser.bookmarks");
  });

  it("keeps Cancel before Clear on one row in the Clear browsing data dialog under forced colours", async () => {
    await placeAsync();
    const dialog: HTMLElement = await askToClearAsync();
    await ForcedColorsFixture.activateAsync();
    try {
      const clear: DOMRect = dialogButton(dialog, "clear").getBoundingClientRect();
      const cancel: DOMRect = dialogButton(dialog, "cancel").getBoundingClientRect();

      expect([cancel.right <= clear.left, Math.round(clear.top - cancel.top)]).toEqual([true, 0]);
    }
    finally {
      await ForcedColorsFixture.resetAsync();
      dialogButton(dialog, "cancel").click();
      await stableAsync();
    }
  });

  it("clears nothing on Cancel or Escape, and leaves the page shown", async () => {
    const view: FakeWebView = await placeAsync();

    dialogButton(await askToClearAsync(), "cancel").click();
    await stableAsync();
    await askToClearAsync();
    await userEvent.keyboard("{Escape}");
    await stableAsync();

    await vi.waitFor(() => expect(document.querySelector("nol-browser-browsing-data-dialog")).toBeNull());
    expect([requestsOf(BrowserMethods.clearBrowsingData), view.isShown, errors]).toEqual([[], true, []]);
  });

  it("opens nothing for a tab it let go of", async () => {
    await placeAsync();
    vi.spyOn(pages, "clearingFor").mockReturnValue(null);
    button("More").click();
    await stableAsync();
    menuItem("Clear browsing data…")?.click();
    await stableAsync();

    expect([document.querySelector("nol-browser-browsing-data-dialog"), errors]).toEqual([null, []]);
  });

  it("closes the dialog with the page's document", async () => {
    const view: FakeWebView = await placeAsync();
    await askToClearAsync();

    fixture?.componentInstance.isShown.set(false);
    await stableAsync();

    await vi.waitFor(() => expect(document.querySelector("nol-browser-browsing-data-dialog")).toBeNull());
    expect([requestsOf(BrowserMethods.clearBrowsingData), view.isClosed, errors]).toEqual([[], true, []]);
  });

  async function refuseAsync(): Promise<void> {
    const instance: string = openedInstance();
    const navigating: JsonObject = { instance, activity: "call-1", agentName: "Scout", action: "Navigating", state: "Acting", box: null, point: null, refusal: null, isHandedOver: false };
    context.emit(BrowserEvents.pageActivity, navigating);
    context.emit(BrowserEvents.pageActivity, { ...navigating, state: "Ended", refusal: { url: "https://example.com/pricing", origin: "https://example.com" } });
    await stableAsync();
  }

  it("leaves the page a teammate couldn't open in the view's place, and opens its address as the person's own once they allow it", async () => {
    const view: FakeWebView = await placeAsync();

    await refuseAsync();
    await vi.waitFor(() => expect(view.isShown).toBe(false));
    expect([find(".nol-browser-page-state-heading").textContent?.trim(), field().value]).toEqual(["Scout can't open example.com", "https://example.com/pricing"]);
    stateAction("Allow this site for the workspace").click();

    await vi.waitFor(() => expect(view.calls.filter(t => t.startsWith("navigate")).at(-1)).toBe("navigate https://example.com/pricing"));
    expect([requestsOf(BrowserMethods.allowTypedAddress), element.querySelector(".nol-browser-page-state")]).toEqual([
      [{ profileKey: "workspace-1", url: "https://example.com/pricing", instance: expect.any(String) }], null
    ]);
  });

  it("gives the page back as it was on Not now, with the focus on the toolbar, and allows nothing", async () => {
    const view: FakeWebView = await placeAsync();
    await refuseAsync();

    stateAction("Not now").click();

    await vi.waitFor(() => expect(view.isShown).toBe(true));
    expect([requestsOf(BrowserMethods.allowTypedAddress), element.querySelector(".nol-browser-page-state"), !Object.isNull(document.activeElement?.closest("nol-browser-toolbar")), field().value])
      .toEqual([[], null, true, "https://one.example/"]);
  });

  it("goes to an address typed in the toolbar once the runtime part allowed it in the page's workspace", async () => {
    const view: FakeWebView = await openAsync();

    await typeAsync("example.com/docs");

    await vi.waitFor(() => expect(field().value).toBe("https://example.com/docs"));
    expect([requestsOf(BrowserMethods.allowTypedAddress), view.calls.filter(t => t.startsWith("navigate"))]).toEqual([
      [{ profileKey: "workspace-1", url: "https://example.com/docs", instance: expect.any(String) }], ["navigate https://example.com/docs"]
    ]);
  });

  it("keeps the typed text in the field, marked invalid and described by the refused page's heading, when Noldova Desktop refuses its navigation", async () => {
    const view: FakeWebView = await openAsync();
    surface().script("https://example.com/docs", { kind: "refuse" });

    await typeAsync("example.com/docs");
    await vi.waitFor(() => expect(view.calls).toEqual(["mount", "navigate https://example.com/docs"]));
    await stableAsync();

    expect([field().value, field().getAttribute("aria-invalid"), describedText()])
      .toEqual(["example.com/docs", "true", heading()]);
    expect(heading()).toContain("example.com");
  });

  it("marks no address entered over a refused page while its answer is held, nor once its navigation starts", async () => {
    const view: FakeWebView = await openAsync();
    surface().script("https://refused.example/", { kind: "refuse" });
    surface().script("https://fixed.example/", { kind: "pending" });
    await typeAsync("refused.example");
    await vi.waitFor(() => expect(field().getAttribute("aria-invalid")).toBe("true"));
    const refusal: string | undefined = heading();
    const answer: (method: string, parameters: JsonValue) => Promise<JsonValue> = context.answerRequest;
    let allow: (value: JsonValue) => void = () => undefined;
    context.answerRequest = (method: string, parameters: JsonValue) => method !== BrowserMethods.allowTypedAddress ? answer(method, parameters)
      : new Promise<JsonValue>(resolve => {
        allow = resolve;
      });

    await userEvent.clear(field());
    await typeAsync("fixed.example");
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.allowTypedAddress)).toHaveLength(2));
    await stableAsync();
    const held: (string | null | undefined)[] = [field().value, field().getAttribute("aria-invalid"), heading()];
    allow({ kind: "Allowed", origin: "https://fixed.example" });
    await vi.waitFor(() => expect(view.calls).toContain("navigate https://fixed.example/"));
    await stableAsync();

    expect(refusal).toContain("refused.example");
    expect(held).toEqual(["fixed.example", null, refusal]);
    expect(field().getAttribute("aria-invalid")).toBeNull();
  });

  it("goes nowhere once Escape leaves an entered address that still waits for its answer", async () => {
    const view: FakeWebView = await placeAsync();
    const answer: (method: string, parameters: JsonValue) => Promise<JsonValue> = context.answerRequest;
    let allow: (value: JsonValue) => void = () => undefined;
    context.answerRequest = (method: string, parameters: JsonValue) => method !== BrowserMethods.allowTypedAddress ? answer(method, parameters)
      : new Promise<JsonValue>(resolve => {
        allow = resolve;
      });

    await typeAsync("two.example");
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.allowTypedAddress)).toHaveLength(1));
    await userEvent.keyboard("{Escape}");
    allow({ kind: "Allowed", origin: "https://two.example" });
    await stableAsync();

    expect([view.calls.filter(t => t.startsWith("navigate")), field().value]).toEqual([["navigate https://one.example/"], "https://one.example/"]);
  });

  it("goes nowhere once the failed page's own Try again leaves an entered address that still waits for its answer, and puts the page's address back", async () => {
    const view: FakeWebView = await stateAsync(PaneState.Failed);
    const answer: (method: string, parameters: JsonValue) => Promise<JsonValue> = context.answerRequest;
    let allow: (value: JsonValue) => void = () => undefined;
    context.answerRequest = (method: string, parameters: JsonValue) => method !== BrowserMethods.allowTypedAddress ? answer(method, parameters)
      : new Promise<JsonValue>(resolve => {
        allow = resolve;
      });

    await userEvent.click(field());
    field().select();
    await userEvent.keyboard("three.example{Enter}");
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.allowTypedAddress)).toHaveLength(1));
    const entered: string = field().value;
    stateAction("Try again").click();
    await vi.waitFor(() => expect(field().value).not.toBe(entered));
    allow({ kind: "Allowed", origin: "https://three.example" });
    await stableAsync();

    expect([entered, view.calls.filter(t => t === "reload" || t === "navigate https://three.example/"), field().value]).toEqual(["three.example", ["reload"], "https://two.example/"]);
  });

  it("reports a failed file picker and leaves the file notice available", async () => {
    context.answer("isBrowserApp", true);
    const view = await openAsync();
    const url = "file:///Trip.html";
    view.emit(new ViewStateEvent(url, "", true, false, false));
    view.emit(new ViewLoadFailureEvent(url, -6, "ERR_FILE_ACCESS_DENIED"));
    await stableAsync();
    const failure = new Error("Picker unavailable");
    vi.spyOn(pages, "chooseFileAsync").mockRejectedValueOnce(failure);

    stateAction("Choose file…").click();

    await vi.waitFor(() => expectErrors([failure]));
    expect(heading()).toBe("Trip.html");
    expect(stateAction("Choose file…").disabled).toBe(false);
  });

  it("names macOS' Local Network setting with the app's own name on a Mac when a device on the person's network can't be reached", async () => {
    const view: FakeWebView = await openAsync();
    const name: string = WindowContext.appName;

    view.emit(new ViewLoadFailureEvent("http://192.168.1.1/", -109, "ERR_ADDRESS_UNREACHABLE"));
    await stableAsync();

    expect([heading(), element.querySelector(".nol-browser-page-state-detail")?.textContent]).toEqual(["Can't reach 192.168.1.1", navigator.platform.startsWith("Mac")
      ? `The device may be off, or macOS doesn't let ${name} open devices on your network. To allow it, open System Settings, then Privacy & Security, then Local Network, and turn on ${name}.`
      : "The address may be mistyped, or the site is down. The server's address can't be reached from this network."]);
  });

  it("says why it didn't go to typed text that isn't an address, at the top of the page area, and names the notice as the field's description", async () => {
    await openAsync();

    await typeAsync("nas:8080");

    await vi.waitFor(() => expect(notice()).toBe("Type a web address, such as example.com."));
    expect([requestsOf(BrowserMethods.allowTypedAddress), field().value, field().getAttribute("aria-invalid")]).toEqual([[], "nas:8080", "true"]);
    expect(describedText()).toBe("Type a web address, such as example.com.");
  });

  it("says the address couldn't be allowed, marks the field and hands the failure to the error handler when the runtime part's request fails", async () => {
    const view: FakeWebView = await openAsync();
    allowed = new Error("The store is closed.");

    await typeAsync("example.com");

    await vi.waitFor(() => expectErrors([allowed]));
    expect([notice(), field().value, field().getAttribute("aria-invalid"), view.calls]).toEqual([
      `${WindowContext.appName}'s browser couldn't open this address. Try again.`, "example.com", "true", ["mount"]
    ]);
  });

  it("shows a failed page's view for the question whether to send its form again, and puts the failed load's state back once the box gives the page the focus", async () => {
    const view: FakeWebView = await stateAsync(PaneState.Failed);
    view.holdsForm = true;

    await userEvent.click(stateActions("Try again")[0] ?? expect.fail("Try again is missing."));

    await vi.waitFor(() => expect([view.isShown, view.formQuestions, stateActions("Try again").length]).toEqual([true, 1, 0]));
    window.dispatchEvent(new FocusEvent("blur"));
    expect(view.isShown).toBe(true);
    find("webview").focus();
    window.dispatchEvent(new FocusEvent("blur"));
    await vi.waitFor(() => expect([view.isShown, heading()]).toEqual([false, "Can't reach gone.example"]));
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Reload");
    expect(view.formQuestions).toBe(1);
  });

  it("hands a question for a form that couldn't be asked to the error handler, and puts the failed load's state back, whose Try again asks again", async () => {
    const view: FakeWebView = await stateAsync(PaneState.Failed);
    view.emitOther(WebViewEventKind.RequestRefused, { request: "box", origin: "https://gone.example" });
    const failure: Error = new Error("Gone.");
    vi.spyOn(view, "reloadAsync").mockRejectedValueOnce(failure);

    await vi.waitFor(() => expectErrors([failure]));
    await vi.waitFor(() => expect([view.isShown, heading()]).toEqual([false, "Can't reach gone.example"]));
    view.holdsForm = true;
    await userEvent.click(stateActions("Try again")[0] ?? expect.fail("Try again is missing."));
    await vi.waitFor(() => expect([view.isShown, view.formQuestions]).toEqual([true, 1]));
  });

  it("keeps a failed load's state for typed text that isn't an address, and puts the refused state of a typed address the runtime part refuses in its place, so the page and its field name one address", async () => {
    await stateAsync(PaneState.Failed);
    refuseTyped("Local");

    await typeAsync("nas:8080");
    await vi.waitFor(() => expect(notice()).toBe("Type a web address, such as example.com."));
    expect(heading()).toBe("Can't reach gone.example");
    await userEvent.clear(field());
    await typeAsync("http://192.168.1.1");

    await vi.waitFor(() => expect(heading()).toBe(`${WindowContext.appName}'s browser doesn't open http://192.168.1.1`));
    expect([field().value, field().getAttribute("aria-invalid"), notice()]).toEqual(["http://192.168.1.1", "true",
      `${WindowContext.appName}'s browser opens an address on this computer or its network only once Settings names its site, under Sites on this computer or network.`]);
    expect(await AccessibilityTreeFixture.readAsync(find(".nol-browser-page-view"))).toEqual([
      `heading "${WindowContext.appName}'s browser doesn't open http://192.168.1.1" level=2`,
      "paragraph",
      `  StaticText "Its address isn't one ${WindowContext.appName}'s browser opens."`,
      "button \"Back\""
    ]);
  });

  function refuseTyped(reason: string): void {
    answerWith(BrowserMethods.allowTypedAddress, () => ({ kind: "Refused", reason }));
  }

  it("puts the failed load's state back with Try again, and its address in the field, when Escape dismisses a refused address's notice", async () => {
    await stateAsync(PaneState.Failed);
    refuseTyped("Local");
    await userEvent.clear(field());
    await typeAsync("http://192.168.1.1");
    await vi.waitFor(() => expect(heading()).toBe(`${WindowContext.appName}'s browser doesn't open http://192.168.1.1`));

    await userEvent.keyboard("{Escape}");

    await vi.waitFor(() => expect(heading()).toBe("Can't reach gone.example"));
    expect([field().value, notice(), stateActions("Try again").length]).toEqual(["https://gone.example/", undefined, 1]);
  });

  it.each([
    new TypedRefusalCase("Credentials", "https://user:hunter2@example.com/"),
    new TypedRefusalCase("TooLong", `https://example.com/${"a".repeat(64)}`)
  ])("heads a $reason refusal with the address, never the origin, so no user name or password shows in the heading or the announcement", async ({ reason, address }: TypedRefusalCase) => {
    await stateAsync(PaneState.Failed);
    refuseTyped(reason);
    const said: string[] = [];
    const announcer: Announcer = TestBed.inject(Announcer);
    const announce = announcer.announce.bind(announcer);
    vi.spyOn(announcer, "announce").mockImplementation((message, politeness, options) => {
      said.push(message);
      announce(message, politeness, options);
    });

    await userEvent.clear(field());
    await typeAsync(address);

    await vi.waitFor(() => expect([heading(), said.includes(`${WindowContext.appName}'s browser doesn't open this address`)]).toEqual([`${WindowContext.appName}'s browser doesn't open this address`, true]));
    expect([said.join(" "), find(".nol-browser-page-view").textContent]).toEqual([expect.not.stringMatching(/hunter2|user:|example\.com/u),
      expect.not.stringMatching(/hunter2|user:|example\.com/u)]);
  });

  for (const width of [640, 200])
    it(`gives the focus to the page of an address the person entered, in a pane ${width} pixels wide`, async () => {
      surface().script("https://two.example/", { kind: "pending" });
      const view: FakeWebView = await placeAsync(width);
      view.emitOther(WebViewEventKind.Key, { name: "focusAddress" });
      await vi.waitFor(() => expect(document.activeElement).toBe(field()));

      await userEvent.keyboard("https://two.example/{Enter}");

      await vi.waitFor(() => expect(document.activeElement).toBe(find("webview")));
    });

  for (const step of ["types on", "presses Escape", "moves to Back", "presses the address key", "clicks in the address field"])
    it(`leaves the focus with a person who ${step} before the entered address's page starts`, async () => {
      const view: FakeWebView = await placeAsync();
      const allowing: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      const answer: WindowContext["answerRequest"] = context.answerRequest;
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress ? allowing.promise : answer(method, parameters);
      await typeAsync("https://two.example/");
      if (step === "moves to Back")
        button("Back").focus();
      else if (step === "presses the address key")
        press(field(), withMod("l", "KeyL"));
      else if (step === "clicks in the address field")
        await userEvent.click(field());
      else
        await userEvent.keyboard(step === "types on" ? "more" : "{Escape}");
      const focused: Element | null = document.activeElement;

      allowing.resolve({ kind: "Allowed", origin: "https://two.example" });
      await stableAsync();
      if (step !== "presses Escape")
        await vi.waitFor(() => expect(view.calls).toContain("navigate https://two.example/"));
      await stableAsync();

      expect([focused === (step === "moves to Back" ? button("Back") : field()), document.activeElement === focused]).toEqual([true, true]);
    });

  for (const step of ["presses the address key", "clicks in the address field"])
    it(`opens what a person who ${step} types while the page of the address entered before arrives`, async () => {
      surface().script("https://two.example/", { kind: "awaited" });
      const view: FakeWebView = await placeAsync();
      const allowing: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      const answer: WindowContext["answerRequest"] = context.answerRequest;
      context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress && JSON.stringify(parameters).includes("two.example") ? allowing.promise : answer(method, parameters);
      await typeAsync("https://two.example/");
      if (step === "presses the address key")
        press(field(), withMod("l", "KeyL"));
      else
        await userEvent.click(field());
      allowing.resolve({ kind: "Allowed", origin: "https://two.example" });
      await vi.waitFor(() => expect(view.calls).toContain("navigate https://two.example/"));
      await stableAsync();

      if (step === "clicks in the address field")
        field().select();
      await userEvent.keyboard("https://three.ex");
      view.emit(new ViewStateEvent("https://two.example/", "Two", false, true, false));
      await stableAsync();
      await userEvent.keyboard("ample/");
      const typed: readonly unknown[] = [document.activeElement === field(), field().value];
      await userEvent.keyboard("{Enter}");

      await vi.waitFor(() => expect(view.calls.filter(t => t.startsWith("navigate")).slice(-2)).toEqual(["navigate https://two.example/", "navigate https://three.example/"]));
      expect(typed).toEqual([true, "https://three.example/"]);
    });

  it("opens the newer of two addresses entered one after the other, though the first one's load starts only while the newer one waits for its answer", async () => {
    surface().script("https://two.example/", { kind: "unheard" });
    const view: FakeWebView = await placeAsync();
    const allowing: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.allowTypedAddress && JSON.stringify(parameters).includes("three.example") ? allowing.promise : answer(method, parameters);
    await typeAsync("https://two.example/");
    await vi.waitFor(() => expect(view.calls).toContain("navigate https://two.example/"));

    press(field(), withMod("l", "KeyL"));
    await userEvent.keyboard("https://three.example/{Enter}");
    view.emit(new ViewStateEvent("https://one.example/", "One", true, false, false));
    await stableAsync();
    allowing.resolve({ kind: "Allowed", origin: "https://three.example" });

    await vi.waitFor(() => expect(view.calls.at(-1)).toBe("navigate https://three.example/"));
  });

  for (const loss of [
    new EnteredLoss("gives the focus back to the address field once the entered address can't open", false, new ViewLoadFailureEvent("https://gone.example/", -105, "ERR_NAME_NOT_RESOLVED")),
    new EnteredLoss("gives the focus back to the address field once the entered address is refused", false, new ViewRefusalEvent("https://blocked.example/", "https://blocked.example", false)),
    new EnteredLoss("gives the focus back to the address field once a new tab's first load ends without a page", false, new ViewStateEvent("about:blank", "about:blank", false, false, false)),
    new EnteredLoss("leaves the focus with a person who moved to Back before the entered address can't open", true, new ViewLoadFailureEvent("https://gone.example/", -105, "ERR_NAME_NOT_RESOLVED"))
  ])
    it(`${loss.title}, after its page took the focus`, async () => {
      surface().script("https://gone.example/", { kind: "awaited" });
      const view: FakeWebView = await placeAsync();
      await typeAsync("https://gone.example/");
      await vi.waitFor(() => expect(document.activeElement).toBe(find("webview")));
      if (loss.isAtBack)
        button("Back").focus();

      view.emit(loss.event);
      await vi.waitFor(() => expect(view.isShown).toBe(false));
      await stableAsync();

      expect(document.activeElement).toBe(loss.isAtBack ? button("Back") : field());
    });

  for (const isAtBack of [false, true])
    it(`${isAtBack ? "leaves the focus with a person who moved to Back" : "gives the focus back to the address field"} when the address the entered one led to brings no page, after a wait for its answer`, async () => {
      surface().script("https://two.example/", { kind: "redirect", to: "https://www.two.example/", title: "", isRefused: true });
      surface().script("https://www.two.example/", { kind: "awaited" });
      const judged: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
      const answer: WindowContext["answerRequest"] = context.answerRequest;
      context.answerRequest = (method, parameters) => method === BrowserMethods.passTypedRedirect ? judged.promise : answer(method, parameters);
      const view: FakeWebView = await openAsync();
      await typeAsync("https://two.example/");
      await vi.waitFor(() => expect(document.activeElement).toBe(find("webview")));
      await stableAsync();
      if (isAtBack)
        button("Back").focus();
      const waiting: string | null = find(".nol-browser-page-area").getAttribute("aria-busy");

      judged.resolve({ kind: "Allowed", origin: "https://www.two.example" });
      await vi.waitFor(() => expect(view.calls).toContain("navigate https://www.two.example/"));
      await stableAsync();
      view.emit(new ViewStateEvent("about:blank", "about:blank", false, false, false));
      await vi.waitFor(() => expect(view.isShown).toBe(false));
      await stableAsync();

      expect([waiting, document.activeElement]).toEqual(["true", isAtBack ? button("Back") : field()]);
    });

  it("opens nothing with a late answer once the person stopped the tab between its load and the one it led to", async () => {
    surface().script("https://two.example/", { kind: "redirect", to: "https://www.two.example/", title: "", isRefused: true });
    const judged: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    const answer: WindowContext["answerRequest"] = context.answerRequest;
    context.answerRequest = (method, parameters) => method === BrowserMethods.passTypedRedirect ? judged.promise : answer(method, parameters);
    const view: FakeWebView = await openAsync();
    await typeAsync("https://two.example/");
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.passTypedRedirect)).toHaveLength(1));
    await stableAsync();

    button("Stop").click();
    judged.resolve({ kind: "Allowed", origin: "https://www.two.example" });
    await vi.waitFor(() => expect(requestsOf(BrowserMethods.endTypedRedirects)).toHaveLength(1));
    await stableAsync();

    expect([view.calls.filter(t => t.startsWith("navigate")), button("Reload").getAttribute("aria-label")]).toEqual([["navigate https://two.example/"], "Reload"]);
  });

  it("keeps the focus where it is when a page the person entered loaded, and a later load in that page fails", async () => {
    const view: FakeWebView = await placeAsync();
    await typeAsync("https://two.example/");
    await vi.waitFor(() => expect(document.activeElement).toBe(find("webview")));
    await stableAsync();

    view.emit(new ViewLoadFailureEvent("https://gone.example/", -105, "ERR_NAME_NOT_RESOLVED"));
    await vi.waitFor(() => expect(heading()).toBe("Can't reach gone.example"));

    expect(document.activeElement).not.toBe(field());
  });

  it("puts a refused address's state in place of a failed load's with no history, keeping the focus in the field, and with no Back", async () => {
    surface().script("https://gone.example/", { kind: "fail", code: -105, description: "ERR_NAME_NOT_RESOLVED" });
    await openAsync("https://gone.example/");
    await vi.waitFor(() => expect(heading()).toBe("Can't reach gone.example"));
    refuseTyped("NeverAllowed");

    await userEvent.clear(field());
    await typeAsync("http://192.168.1.1");

    await vi.waitFor(() => expect(heading()).toBe(`${WindowContext.appName}'s browser doesn't open http://192.168.1.1`));
    expect([document.activeElement === field(), await AccessibilityTreeFixture.readAsync(find(".nol-browser-page-view"))]).toEqual([true, [
      `heading "${WindowContext.appName}'s browser doesn't open http://192.168.1.1" level=2`,
      "paragraph",
      `  StaticText "Its address isn't one ${WindowContext.appName}'s browser opens."`
    ]]);
  });

  it("names no workspace in a refused page's heading and its tab's mark in an app that is a browser itself", async () => {
    context.answer("isBrowserApp", true);
    await stateAsync(PaneState.Refused);

    const heard: string | undefined = context.titles.findLast(t => !Object.isUndefined(t.update.status))?.update.status?.description;

    expect([heading(), heard]).toEqual(Array.from({ length: 2 }, () => `${WindowContext.appName} didn't open https://blocked.example`));
  });

  it("puts a refused address's state for another origin in place of a refused navigation's, and Escape brings the navigation's back", async () => {
    await stateAsync(PaneState.Refused);
    expect(heading()).toBe("This workspace doesn't allow https://blocked.example");
    refuseTyped("Local");

    await userEvent.clear(field());
    await typeAsync("http://192.168.1.1");
    await vi.waitFor(() => expect(heading()).toBe(`${WindowContext.appName}'s browser doesn't open http://192.168.1.1`));
    await userEvent.keyboard("{Escape}");

    await vi.waitFor(() => expect(heading()).toBe("This workspace doesn't allow https://blocked.example"));
  });

  it("has the announcer's live region from its first render, so the page's first message is spoken into a region that was already there", async () => {
    const instance: string = pages.open("workspace-1", null);
    const hold: () => void = surface().holdNextOpen();
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.instance.set(instance);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const region = LiveRegionFixture.region();
    const spoken = LiveRegionFixture.spokenAsync();

    hold();

    expect([Object.isNull(region), await spoken, LiveRegionFixture.region() === region]).toEqual([false, "Search or type an address", true]);
  });

  it("marks the page area busy while its page loads, until it loads or fails", async () => {
    const view: FakeWebView = await placeAsync();
    const busy = (): string | null => find(".nol-browser-page-area").getAttribute("aria-busy");
    const seen: (string | null)[] = [busy()];

    view.emit(new ViewStateEvent("https://two.example/", "Two", true, true, false));
    await stableAsync();
    seen.push(busy());
    view.emit(new ViewLoadFailureEvent("https://two.example/", -105, "ERR_NAME_NOT_RESOLVED"));
    view.emit(new ViewStateEvent("https://two.example/", "Two", false, true, false));
    await stableAsync();
    seen.push(busy());

    expect(seen).toEqual([null, "true", null]);
  });

  it("gives every control its role, name and states in the accessibility tree", async () => {
    const view: FakeWebView = await openAsync();
    view.emit(new ViewStateEvent("http://one.example/", "One", true, true, false));
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.Download, "http://one.example"));
    await stableAsync();

    expect(await AccessibilityTreeFixture.readAsync(find("nol-browser-page"))).toEqual([
      "toolbar \"Page\"",
      "  button \"Back\"",
      "  button \"Forward\" disabled",
      "  button \"Stop\"",
      "StaticText \"Not secure\"",
      "combobox \"http://one.example/\" description=\"Not secure\" expanded=false hasPopup=listbox",
      "button \"Add to bookmarks\" expanded=false hasPopup=dialog",
      "button \"More\" expanded=false hasPopup=menu",
      "paragraph",
      `  StaticText "This page can't download files here."`,
      "button \"Open in external browser\""
    ]);
  });

  it("names the teammate's bar and its Take over and Stop teammate in the accessibility tree, and drops the buttons while the call asks", async () => {
    await placeAsync();
    await actAsync("Acting");
    const acting: string[] = await AccessibilityTreeFixture.readAsync(find("nol-browser-agent-bar"));
    await actAsync("Asking");
    const asking: string[] = await AccessibilityTreeFixture.readAsync(find("nol-browser-agent-bar"));

    expect([acting.at(0), acting.slice(-2), asking.at(0), asking.some(t => t.includes("button"))])
      .toEqual(["paragraph", ["button \"Take over\"", "button \"Stop teammate\""], "paragraph", false]);
    expect(acting.join("\n")).toContain("Scout");
  });

  it("names the toolbar's Stop and the teammate's Stop teammate apart while a teammate acts on a loading page", async () => {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewStateEvent("https://one.example/", "One", true, true, false));
    await actAsync("Acting");

    expect([...element.querySelectorAll<HTMLButtonElement>("button")].map(t => nameOf(t)).filter(t => t.startsWith("Stop")))
      .toEqual(["Stop", "Stop teammate"]);
  });

  it("puts the state's message in a heading, its detail in a paragraph and its actions in buttons, in the accessibility tree", async () => {
    await stateAsync(PaneState.Failed);

    expect(await AccessibilityTreeFixture.readAsync(find(".nol-browser-page-view"))).toEqual([
      "heading \"Can't reach gone.example\" level=2",
      "paragraph",
      "  StaticText \"The address may be mistyped, or the site is down. The server couldn't be found (DNS).\"",
      "button \"Try again\"",
      "button \"Copy address\""
    ]);
  });

  it("makes no further call to a view the host closed", async () => {
    const view: FakeWebView = await placeAsync();

    view.closeFromHost();
    await stableAsync();

    expect(errors).toEqual([]);
  });

  it("lets go of its view when the document closes, and has the runtime part forget the page", async () => {
    const view: FakeWebView = await placeAsync();
    const instance: string = openedInstance(0);

    context.closeByPerson(instance);
    fixture?.componentInstance.isShown.set(false);
    await stableAsync();

    await vi.waitFor(() => expect(requestsOf(BrowserMethods.forgetPage)).toEqual([{ instance, title: "" }]));
    expect([view.calls.slice(-2), errors]).toEqual([["hide", "close"], []]);
  });

  it("closes the view of a page whose document closed while the view opened", async () => {
    const instance: string = pages.open("workspace-1", "https://one.example/");
    const hold: () => void = surface().holdNextOpen();
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.instance.set(instance);
    fixture.autoDetectChanges();
    await fixture.whenStable();

    fixture.componentInstance.isShown.set(false);
    await fixture.whenStable();
    hold();

    await vi.waitFor(() => expect(surface().views.map(t => t.isClosed)).toEqual([true]));
    expect(errors).toEqual([]);
  });

  it("shows that it can't show pages when the host refused its view, with the toolbar there", async () => {
    surface().refuseNextOpen(new Error("The pane isn't open."));

    await showAsync(pages.open("workspace-1", "https://one.example/"));

    expect([surface().views, !Object.isNull(element.querySelector("nol-browser-toolbar")), heading()]).toEqual([[], true, `${WindowContext.appName}'s browser can't show pages here`]);
  });

  it("says a restored page it keeps no record of can't open again, without a toolbar, and closes its document on Close", async () => {
    await showAsync("4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a");

    expect([heading(), element.querySelector("nol-browser-toolbar"), surface().views, requestsOf(BrowserMethods.claimPage), errors])
      .toEqual(["This page can't open again", null, [], [{ instance: "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a" }], []]);
    find<HTMLButtonElement>("button.nol-browser-page-state-action").click();

    expect(context.closed).toEqual(["4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a"]);
  });

  it("shows a page opened again under the instance of a restored page it couldn't open", async () => {
    const instance: string = "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a";
    await showAsync(instance);
    const forgotten: string | undefined = heading();

    pages.open("workspace-1", "https://one.example/", instance);

    await vi.waitFor(() => expect(surface().views.map(t => [t.profileKey, t.calls[0]])).toEqual([["workspace-1", "navigate https://one.example/"]]));
    await vi.waitFor(() => expect(element.querySelector("nol-browser-toolbar")).not.toBeNull());
    expect(forgotten).toBe("This page can't open again");
  });

  it("shows a page the app closed and opened again at once in the tab that showed it, and closes the old view", async () => {
    const instance: string = pages.open("workspace-1", "https://one.example/");
    context.openDocuments = [instance];
    await showAsync(instance);
    await vi.waitFor(() => expect(surface().views.map(t => t.calls.includes("navigate https://one.example/"))).toEqual([true]));

    await pages.closeAsync("workspace-1", instance);
    pages.open("workspace-1", "https://two.example/", instance);

    await vi.waitFor(() => expect(surface().views.map(t => [t.isClosed, t.calls.includes("navigate https://two.example/")])).toEqual([[true, false], [false, true]]));
    await vi.waitFor(() => expect(element.querySelector("nol-browser-toolbar")).not.toBeNull());
    expect(errors).toEqual([]);
  });

  it("shows a page the app closed and opened again while the tab was still opening its view", async () => {
    const instance: string = pages.open("workspace-1", "https://one.example/");
    context.openDocuments = [instance];
    const release: () => void = surface().holdNextOpen();
    mount(instance, 640);
    await fixture?.whenStable();

    await pages.closeAsync("workspace-1", instance);
    pages.open("workspace-1", "https://two.example/", instance);
    release();

    await vi.waitFor(() => expect(surface().views.map(t => [t.isClosed, t.calls.includes("navigate https://two.example/")])).toEqual([[true, false], [false, true]]));
    await fixture?.whenStable();
    expect([heading() === "This page can't open again", errors]).toEqual([false, []]);
  });

  it("opens one view for a page another window had, once the app closed its tab here and opened it again at once", async () => {
    const instance: string = "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a";
    answerWith(BrowserMethods.claimPage, () => ({ agentName: null, isClaimed: false, isHere: false, record: null }));
    answerWith(BrowserMethods.readPage, () => ({ instance, profileKey: "workspace-1", url: "https://one.example/" }));
    await showAsync(instance);
    const before: string | undefined = heading();
    context.openDocuments = [instance];

    await pages.closeAsync("workspace-1", instance);
    pages.open("workspace-1", "https://two.example/", instance);

    await vi.waitFor(() => expect(surface().views.map(t => t.calls.includes("navigate https://two.example/"))).toEqual([true]));
    await fixture?.whenStable();
    expect([before, requestsOf(BrowserMethods.claimPage).length, errors]).toEqual(["This page moved to another window", 1, []]);
  });

  it("says another window has a restored page, without a toolbar or view, and shows the page once this window claims it on an open", async () => {
    const instance: string = "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a";
    const record = { instance, profileKey: "workspace-2", url: "https://status.example.com/" };
    let isFree: boolean = false;
    answerWith(BrowserMethods.claimPage, () => ({ agentName: null, isClaimed: isFree, isHere: false, record: isFree ? record : null }));
    answerWith(BrowserMethods.readPage, () => record);

    await showAsync(instance);

    expect([heading(), element.querySelector("nol-browser-toolbar"), surface().views, errors]).toEqual(["This page moved to another window", null, [], []]);
    isFree = true;
    await pages.openAsync("workspace-2", null, instance);
    await vi.waitFor(() => expect(surface().views.map(t => [t.profileKey, t.calls[0]])).toEqual([["workspace-2", "navigate https://status.example.com/"]]));
    await vi.waitFor(() => expect(element.querySelector("nol-browser-toolbar")).not.toBeNull());
  });

  it("closes its view and says so when another window took its page while the runtime started again", async () => {
    const instance: string = pages.open("workspace-1", "https://one.example/");
    await showAsync(instance);
    context.openDocuments = [instance];
    answerWith(BrowserMethods.holdPages, () => ({ agents: [], refused: [instance] }));

    await pages.reportOpenAsync();
    await fixture?.whenStable();

    expect([heading(), element.querySelector("nol-browser-toolbar"), surface().views.map(t => t.isClosed)]).toEqual(["This page moved to another window", null, [true]]);
  });

  for (const isInside of [true, false]) {
    it(`moves the focus ${isInside ? "from the address field to the state's Close" : "nowhere from outside the page"} when another window takes the shown page`, async () => {
      const outside: HTMLButtonElement = document.body.appendChild(document.createElement("button"));
      onTestFinished(() => outside.remove());
      const instance: string = pages.open("workspace-1", "https://one.example/");
      await showAsync(instance);
      context.openDocuments = [instance];
      answerWith(BrowserMethods.holdPages, () => ({ agents: [], refused: [instance] }));
      (isInside ? field() : outside).focus();

      await pages.reportOpenAsync();
      await fixture?.whenStable();

      const close: HTMLButtonElement = find<HTMLButtonElement>("button.nol-browser-page-state-action");
      expect([heading(), close.textContent?.trim(), document.activeElement === close, document.activeElement === outside]).toEqual(["This page moved to another window", "Close", isInside, !isInside]);
    });
  }

  it("says a restored page whose record the runtime part can't read can't open again, without a toolbar, closes its document on Close, and hands the failure to the error handler", async () => {
    const failure: Error = new Error("The database is closed.");
    context.answerRequest = () => Promise.reject(failure);

    mount("4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a");

    await vi.waitFor(() => expectErrors([failure]));
    await stableAsync();
    expect([heading(), element.querySelector("nol-browser-toolbar"), surface().views]).toEqual(["This page can't open again", null, []]);
    find<HTMLButtonElement>("button.nol-browser-page-state-action").click();

    expect(context.closed).toEqual(["4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a"]);
  });

  it("reopens a restored page in its workspace at its last address", async () => {
    answerWith(BrowserMethods.claimPage,
      () => ({ agentName: null, isClaimed: true, isHere: false, record: { instance: "4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a", profileKey: "workspace-2", url: "https://status.example.com/" } }));

    await showAsync("4a1c7e2b-9d3f-4e8a-b6c5-0f1e2d3c4b5a");

    await vi.waitFor(() => expect(surface().views.map(t => [t.profileKey, t.calls[0]])).toEqual([["workspace-2", "navigate https://status.example.com/"]]));
  });

  it("reloads its page from the reload key Noldova Desktop sends from the page, and from Ctrl+R, or Cmd+R, and F5 but on macOS, in the toolbar and its field", async () => {
    const view: FakeWebView = await placeAsync();
    const isMac: boolean = navigator.platform.startsWith("Mac");

    view.emitOther(WebViewEventKind.Key, { name: "reload" });
    const pressed: boolean[] = [press(button("Back"), withMod("r", "KeyR")), press(field(), withMod("r", "KeyR")), press(button("Back"), { key: "F5", code: "F5" })]
      .map(t => t.defaultPrevented);

    await vi.waitFor(() => expect(view.calls.filter(t => t === "reload")).toHaveLength(isMac ? 3 : 4));
    expect(pressed).toEqual([true, true, !isMac]);
  });

  it("opens an empty page on its workspace at the end of the row from the new page key, in the page and in the toolbar", async () => {
    const view: FakeWebView = await placeAsync();

    view.emitOther(WebViewEventKind.Key, { name: "newPage" });
    const pressed: KeyboardEvent = press(button("Back"), withMod("t", "KeyT"));
    const shown = await pages.showAsync(openedInstance());

    expect([pressed.defaultPrevented, context.opened.map(t => [t.title, t.after]), Object.isNull(shown) ? null : shown.controller.status.state, surface().views.at(-1)?.profileKey])
      .toEqual([true, [["https://one.example/", null], ["New tab", null], ["New tab", null]], PaneState.Empty, "workspace-1"]);
    expect(view.calls.filter(t => t === "reload")).toEqual([]);
  });

  it("opens an empty page on its workspace beside the page that holds the focus, in its toolbar or its view, when Noldova Desktop runs the new page command from its key, and none while the focus is outside every page", async () => {
    const view: FakeWebView = await placeAsync();
    view.element.tabIndex = -1;

    find(".before").focus();
    const outside: boolean = pages.canOpenBeside(null);
    pages.openBeside(null);
    button("Back").focus();
    const inToolbar: boolean = pages.canOpenBeside(null);
    pages.openBeside(null);
    view.element.focus();
    const inView: boolean = pages.canOpenBeside(null);
    pages.openBeside(null);
    const shown = await pages.showAsync(openedInstance());

    expect([outside, inToolbar, inView, find("nol-browser-page").getAttribute("data-instance") === context.opened[0]?.instance]).toEqual([false, true, true, true]);
    expect([context.opened.map(t => [t.title, t.after]), Object.isNull(shown) ? null : shown.controller.status.state, surface().views.at(-1)?.profileKey])
      .toEqual([[["https://one.example/", null], ["New tab", null], ["New tab", null]], PaneState.Empty, "workspace-1"]);
  });

  it("stops a loading page from Escape in the toolbar, and not from Escape in the address field, which puts back the page's address, or once it loaded", async () => {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewStateEvent("https://two.example/", "Two", true, true, false));
    await stableAsync();

    const inField: KeyboardEvent = press(field(), { key: "Escape", code: "Escape" });
    const inToolbar: KeyboardEvent = press(button("Back"), { key: "Escape", code: "Escape" });
    await vi.waitFor(() => expect(view.calls).toContain("stop"));
    view.emit(new ViewStateEvent("https://two.example/", "Two", false, true, false));
    await vi.waitFor(() => expect(find(".nol-browser-page-area").getAttribute("aria-busy")).toBeNull());
    const loaded: KeyboardEvent = press(button("Back"), { key: "Escape", code: "Escape" });

    expect([inField.defaultPrevented, inToolbar.defaultPrevented, loaded.defaultPrevented, view.calls.filter(t => t === "stop")]).toEqual([false, true, false, ["stop"]]);
  });

  it("stops a loading page from the stop key Noldova Desktop sends from the page, and does nothing for one that comes once the page has loaded", async () => {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewStateEvent("https://two.example/", "Two", true, true, false));
    await stableAsync();

    view.emitOther(WebViewEventKind.Key, { name: "stop" });
    await vi.waitFor(() => expect(view.calls).toContain("stop"));
    view.emit(new ViewStateEvent("https://two.example/", "Two", false, true, false));
    await stableAsync();
    view.emitOther(WebViewEventKind.Key, { name: "stop" });
    await stableAsync();

    expect([view.calls.filter(t => t === "stop"), button("Reload", "Stop").getAttribute("aria-label")]).toEqual([["stop"], "Reload"]);
  });

  it("focuses the address field with its whole address selected from the focus address key, in the page and in the toolbar, ahead of the app's commands", async () => {
    const view: FakeWebView = await placeAsync();
    const selection = (): (boolean | number | null)[] => [document.activeElement === field(), field().selectionStart, field().selectionEnd, field().value.length];

    view.emitOther(WebViewEventKind.Key, { name: "focusAddress" });
    await stableAsync();
    const fromPage = selection();
    field().setSelectionRange(2, 2);
    const inField: KeyboardEvent = press(field(), withMod("l", "KeyL"));
    const fromField = selection();
    button("Back").focus();
    const inToolbar: KeyboardEvent = press(button("Back"), withMod("l", "KeyL"));
    const length: number = field().value.length;

    expect([fromPage, inField.defaultPrevented, fromField, inToolbar.defaultPrevented, selection()])
      .toEqual([[true, 0, length, length], true, [true, 0, length, length], true, [true, 0, length, length]]);
  });

  for (const [name, openEmptyAsync] of [["with its new tab page", openNewPageAsync], ["with nothing to show", () => openAsync()]] as const)
    it(`hears its keys after a click in the empty area of a new tab ${name}, and shows no outline there`, async () => {
      const mod: string = navigator.platform.startsWith("Mac") ? "Meta" : "Control";
      await openEmptyAsync();
      await vi.waitFor(() => expect(document.activeElement).toBe(field()));
      const tabs: number = context.opened.length;
      const empty: HTMLElement = find(".nol-browser-page-view");
      const position = { x: 2, y: empty.getBoundingClientRect().height - 2 };

      await userEvent.click(empty, { position });
      const afterClick: readonly unknown[] = [document.activeElement === empty, getComputedStyle(empty).outlineStyle];
      await userEvent.keyboard(`{${mod}>}l{/${mod}}`);
      const isInField: boolean = document.activeElement === field();
      await userEvent.click(empty, { position });
      await userEvent.keyboard(`{${mod}>}t{/${mod}}`);

      expect([afterClick, isInField, context.opened.length - tabs]).toEqual([[true, "none"], true, 1]);
    });

  it("resets the page's zoom from Ctrl+0, or Cmd+0 on macOS, in the page and in the toolbar, to the one from Settings", async () => {
    const view: FakeWebView = await placeAsync();
    context.settings.set("browser.pageZoom", "125");
    context.raiseSettingChanged("browser.pageZoom", "125", null, true);
    await vi.waitFor(() => expect(view.calls).toContain("setZoom 1.25"));
    const resets = (): number => view.calls.filter(t => t === "setZoom 1.25").length;

    view.emit(new ViewZoomEvent(2));
    view.emitOther(WebViewEventKind.Key, { name: "resetZoom" });
    await vi.waitFor(() => expect(resets()).toBe(2));
    view.emit(new ViewZoomEvent(2));
    const inField: KeyboardEvent = press(field(), withMod("0", "Digit0"));
    await vi.waitFor(() => expect(resets()).toBe(3));

    expect(inField.defaultPrevented).toBe(true);
  });

  it("shows the person's zoom in a panel over the page's corner, under Find on page, and gives the page the focus as Escape closes the panel that holds it", async () => {
    const view: FakeWebView = await placeAsync();
    const panel: HTMLElement = find("nol-browser-zoom-panel");
    press(field(), withMod("f", "KeyF"));
    await vi.waitFor(() => expect(document.querySelector("nol-browser-find-bar")).not.toBeNull());

    view.emit(new ViewZoomEvent(1.5));
    await vi.waitFor(() => expect(panel.matches(":popover-open")).toBe(true));
    const [drawn, bar, area] = [panel, find("nol-browser-find-bar"), find(".nol-browser-page-view")].map(t => t.getBoundingClientRect());
    const reset: HTMLButtonElement | undefined = [...panel.querySelectorAll("button")].at(-1);
    reset?.focus();
    reset?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await vi.waitFor(() => expect(panel.matches(":popover-open")).toBe(false));

    expect([rem((drawn?.top ?? 0) - (area?.top ?? 0)), rem((area?.right ?? 0) - (drawn?.right ?? 0)), (drawn?.top ?? 0) >= (bar?.bottom ?? Infinity)]).toEqual([0.5, 0.5, true]);
    expect(document.activeElement).toBe(find("webview"));
  });

  it("closes the zoom panel from Escape on its button and lets the page load on, which the next Escape stops", async () => {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewStateEvent("https://two.example/", "Two", true, true, false));
    await stableAsync();
    view.emit(new ViewZoomEvent(1.5));
    const panel: HTMLElement = find("nol-browser-zoom-panel");
    await vi.waitFor(() => expect(panel.matches(":popover-open")).toBe(true));
    const zoomIn: HTMLButtonElement | undefined = [...panel.querySelectorAll("button")].at(1);
    zoomIn?.focus();

    const first: KeyboardEvent = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    zoomIn?.dispatchEvent(first);
    await vi.waitFor(() => expect(panel.matches(":popover-open")).toBe(false));
    const [stopped, focused]: [boolean, Element | null] = [view.calls.includes("stop"), document.activeElement];
    press(button("Back"), { key: "Escape", code: "Escape" });

    expect([first.defaultPrevented, stopped, focused, view.calls.includes("stop")]).toEqual([true, false, find("webview"), true]);
  });

  it("gives the toolbar the focus the zoom panel held as its page goes under a state", async () => {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewZoomEvent(1.5));
    const panel: HTMLElement = find("nol-browser-zoom-panel");
    await vi.waitFor(() => expect(panel.matches(":popover-open")).toBe(true));
    panel.querySelector("button")?.focus();

    view.crash();
    await vi.waitFor(() => expect(panel.matches(":popover-open")).toBe(false));

    expect(document.activeElement).toBe(button("Reload"));
  });

  it("opens the page's developer tools from their key in the page, and closes them from it in the toolbar: F12 or Ctrl+Shift+I, Cmd+Option+I on macOS", async () => {
    const isMac: boolean = navigator.platform.startsWith("Mac");
    const view: FakeWebView = await placeAsync();
    view.emitOther(WebViewEventKind.Key, { name: "developerTools" });
    await vi.waitFor(() => expect(view.calls).toContain("openDeveloperTools"));

    const inField: KeyboardEvent = press(field(), isMac ? { key: "ˆ", code: "KeyI", metaKey: true, altKey: true } : { key: "F12", code: "F12" });
    await vi.waitFor(() => expect(view.calls).toContain("closeDeveloperTools"));

    expect(inField.defaultPrevented).toBe(true);
  });

  it("opens no developer tools from their key in the toolbar of a new tab without a page, and opens them once it has one", async () => {
    const view: FakeWebView = await openNewPageAsync();
    const isMac: boolean = navigator.platform.startsWith("Mac");
    const key: KeyboardEventInit = isMac ? { key: "ˆ", code: "KeyI", metaKey: true, altKey: true } : { key: "F12", code: "F12" };
    const toolCalls = (): readonly string[] => view.calls.filter(t => t.endsWith("DeveloperTools"));

    const pressed: KeyboardEvent = press(field(), key);
    await stableAsync();
    const without: readonly string[] = toolCalls();
    find(".tile").click();
    await vi.waitFor(() => expect(view.calls).toContain("navigate https://docs.example.com/"));
    await stableAsync();
    press(field(), key);
    await vi.waitFor(() => expect(toolCalls()).toEqual(["openDeveloperTools"]));

    expect([pressed.defaultPrevented, without]).toEqual([true, []]);
  });

  it("shows the address of the link the person points at over the page's corner, and neither logs it nor sends it to the runtime part", async () => {
    const view: FakeWebView = await placeAsync();
    const [requests, logs] = [context.requests.length, context.logs.length];

    view.pointAt("https://two.example/tea", 10, 10);
    await vi.waitFor(() => expect(find("nol-browser-link-label").matches(":popover-open")).toBe(true));
    const label: DOMRect = find("nol-browser-link-label").getBoundingClientRect();
    const area: DOMRect = find(".nol-browser-page-view").getBoundingClientRect();
    const shown: readonly unknown[] = [find("nol-browser-link-label").textContent, rem(label.left - area.left), rem(area.bottom - label.bottom)];
    view.pointAt(null);
    await stableAsync();

    expect(shown).toEqual(["two.example/tea", 0.375, 0.375]);
    expect(find("nol-browser-link-label").matches(":popover-open")).toBe(false);
    expect([context.requests.length, context.logs.length]).toEqual([requests, logs]);
  });

  it("ends the link's address as the page goes under a state", async () => {
    const view: FakeWebView = await placeAsync();
    view.pointAt("https://two.example/tea");
    await vi.waitFor(() => expect(find("nol-browser-link-label").matches(":popover-open")).toBe(true));

    view.crash();
    await stableAsync();
    await vi.waitFor(() => expect(view.isShown).toBe(false));

    expect(find("nol-browser-link-label").matches(":popover-open")).toBe(false);
  });

  function findField(): HTMLInputElement {
    return find<HTMLInputElement>("nol-browser-find-bar input");
  }

  it("opens the find bar between the toolbar and the page area from the find key Noldova Desktop sends from the page, its field focused, and the view's place under it", async () => {
    const view: FakeWebView = await placeAsync();
    const tags = (parent: Element): string[] => [...parent.children].map(t => t.tagName.toLowerCase());

    view.emitOther(WebViewEventKind.Key, { name: "find" });
    await stableAsync();
    await vi.waitFor(() => expect(document.activeElement).toBe(findField()));
    const toolbar: DOMRect = find("nol-browser-toolbar").getBoundingClientRect();
    const bar: DOMRect = find("nol-browser-find-bar").getBoundingClientRect();
    const area: DOMRect = find(".nol-browser-page-view").getBoundingClientRect();

    expect(tags(find("nol-browser-page"))).toEqual(["nol-browser-toolbar", "nol-browser-find-bar", "div"]);
    expect([Math.round(bar.top - toolbar.bottom), Math.round(area.top - bar.bottom)]).toEqual([0, 0]);
    await vi.waitFor(() => expect(boundsOf(view.element.getBoundingClientRect())).toEqual(boundsOf(find(".nol-browser-page-view").getBoundingClientRect())));
  });

  it("opens the find bar from Ctrl+F, or Cmd+F, in the toolbar and from More's Find on page, and selects its text again from the key in its own field", async () => {
    const view: FakeWebView = await placeAsync();
    view.findAnswer = () => Promise.resolve(FakeWebView.found(1, 2));

    const inToolbar: KeyboardEvent = press(button("Back"), withMod("f", "KeyF"));
    await vi.waitFor(() => expect(document.activeElement).toBe(findField()));
    await userEvent.keyboard("plan");
    await stableAsync();
    findField().setSelectionRange(4, 4);
    const inField: KeyboardEvent = press(findField(), withMod("f", "KeyF"));
    const selected: (number | null)[] = [findField().selectionStart, findField().selectionEnd];
    button("Back").focus();
    button("More").click();
    await stableAsync();
    menuItem("Find on page")?.click();
    await stableAsync();

    expect([inToolbar.defaultPrevented, inField.defaultPrevented, selected, document.activeElement === findField(), document.querySelectorAll("nol-browser-find-bar").length])
      .toEqual([true, true, [0, 4], true, 1]);
    expect(view.calls.filter(t => t.startsWith("find"))).toEqual(["find p", "find pl", "find pla", "find plan"]);
  });

  it("opens the find bar with the focus each time the page's right-click menu asks for it", async () => {
    const view: FakeWebView = await placeAsync();
    const tab: PaneTab | null = pages.findTab(view.id);
    if (Object.isNull(tab))
      throw new MissingPartError("page's tab");
    tab.isFindAsked.set(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(findField()));
    const asked: boolean = tab.isFindAsked();
    press(findField(), { key: "Escape", code: "Escape" });
    await stableAsync();
    const closed: Element | null = document.querySelector("nol-browser-find-bar");
    tab.isFindAsked.set(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(findField()));

    expect([asked, closed, tab.isFindAsked()]).toEqual([false, null, false]);
  });

  it("closes the find bar on Escape, ending its search, and gives the focus to Reload without stopping a loading page", async () => {
    const view: FakeWebView = await placeAsync();
    view.emit(new ViewStateEvent("https://two.example/", "Two", true, true, false));
    await stableAsync();
    view.findAnswer = () => Promise.resolve(FakeWebView.found(1, 2));
    press(button("Back"), withMod("f", "KeyF"));
    await vi.waitFor(() => expect(document.activeElement).toBe(findField()));
    await userEvent.keyboard("a");
    await stableAsync();

    const closing: KeyboardEvent = press(findField(), { key: "Escape", code: "Escape" });
    await stableAsync();

    expect([closing.defaultPrevented, document.querySelector("nol-browser-find-bar"), document.activeElement, view.calls.filter(t => t === "stop" || t === "endFind")])
      .toEqual([true, null, button("Reload", "Stop"), ["endFind"]]);
  });

  it("opens no find bar for the find key while the page has nothing loaded", async () => {
    await openAsync();

    const pressed: KeyboardEvent = press(button("Back"), withMod("f", "KeyF"));
    await stableAsync();

    expect([pressed.defaultPrevented, document.querySelector("nol-browser-find-bar")]).toEqual([true, null]);
  });

  for (const name of [PaneState.Failed, PaneState.Refused, PaneState.Crashed]) {
    it(`opens no find bar for the find key on a ${name} page, whose Find on page under More is unavailable`, async () => {
      await stateAsync(name);

      const pressed: KeyboardEvent = press(button("Back"), withMod("f", "KeyF"));
      await stableAsync();
      button("More").click();
      await stableAsync();

      expect([pressed.defaultPrevented, document.querySelector("nol-browser-find-bar"), menuItem("Find on page")?.getAttribute("aria-disabled"), errors])
        .toEqual([true, null, "true", []]);
    });
  }

  for (const isCrash of [true, false]) {
    it(`closes the find bar when its page ${isCrash ? "crashes, giving its focus to Reload" : "loses its view, leaving a focus outside it alone"}`, async () => {
      const view: FakeWebView = await placeAsync();
      view.findAnswer = () => Promise.resolve(FakeWebView.found(1, 2));
      press(button("Back"), withMod("f", "KeyF"));
      await vi.waitFor(() => expect(document.activeElement).toBe(findField()));
      await userEvent.keyboard("a");
      await stableAsync();
      const focused: HTMLButtonElement = isCrash ? button("Reload", "Stop") : button("Back");
      if (!isCrash)
        focused.focus();

      if (isCrash)
        view.crash();
      else
        view.closeFromHost();
      await stableAsync();

      expect([document.querySelector("nol-browser-find-bar"), document.activeElement === focused, errors]).toEqual([null, true, []]);
    });
  }

  it("doesn't open the find bar again, or take the focus, when its page comes back from another window", async () => {
    const instance: string = pages.open("workspace-1", "https://one.example/");
    const record = { instance, profileKey: "workspace-1", url: "https://one.example/" };
    await showAsync(instance);
    press(button("Back"), withMod("f", "KeyF"));
    await vi.waitFor(() => expect(document.activeElement).toBe(findField()));
    context.openDocuments = [instance];
    answerWith(BrowserMethods.holdPages, () => ({ agents: [], refused: [instance] }));
    await pages.reportOpenAsync();
    await stableAsync();
    answerWith(BrowserMethods.claimPage, () => ({ agentName: null, isClaimed: true, isHere: false, record }));
    answerWith(BrowserMethods.readPage, () => record);

    await pages.openAsync("workspace-1", null, instance);
    await vi.waitFor(() => expect(element.querySelector("nol-browser-toolbar")).not.toBeNull());
    await vi.waitFor(() => expect(surface().views.at(-1)?.isShown).toBe(true));
    await stableAsync();

    expect([document.querySelector("nol-browser-find-bar"), errors]).toEqual([null, []]);
  });

  it("leaves alone an input method's key, a held key's repeats, a press already handled, another key, and a key it doesn't take", async () => {
    const view: FakeWebView = await placeAsync();
    button("Back").addEventListener("keydown", t => t.preventDefault(), { once: true });

    const handled: KeyboardEvent = press(button("Back"), withMod("r", "KeyR"));
    const pressed: boolean[] = [
      press(field(), withMod("r", "KeyR", { isComposing: true })), press(button("Back"), withMod("r", "KeyR", { repeat: true })),
      press(button("Back"), withMod("x", "KeyX")), press(button("Back"), { key: "Escape", code: "Escape" })
    ].map(t => t.defaultPrevented);
    view.emitOther(WebViewEventKind.Key, { name: "print" });
    await stableAsync();

    expect([handled.defaultPrevented, pressed, view.calls.filter(t => t === "reload" || t === "stop"), context.opened.length]).toEqual([true, [false, false, false, false], [], 1]);
  });

  it("keeps a tab awake while it is in view or its field holds typed text, and opens a sleeping one again as it comes into view", async () => {
    const instance: string = pages.open("links", "https://one.example/");
    await showAsync(instance);
    const first: FakeWebView | undefined = surface().views.at(-1);
    await vi.waitFor(() => expect(first?.isShown).toBe(true));
    const sleepAsync = async (): Promise<readonly string[]> => {
      await pages.sleeping.sleepAsync(instance);
      return [...pages.sleeping.instances()];
    };
    const inView: readonly string[] = await sleepAsync();
    field().value = "roses";
    field().dispatchEvent(new Event("input", { bubbles: true }));
    isShown.set(false);
    await stableAsync();
    const typed: readonly string[] = await sleepAsync();
    press(field(), { key: "Escape" });
    const free: readonly string[] = await sleepAsync();
    await stableAsync();
    const whileAsleep: number = surface().views.length;
    isShown.set(true);
    await vi.waitFor(() => expect(surface().views.at(-1)?.isShown).toBe(true));

    expect([inView, typed, free, whileAsleep, surface().views.length, first?.isClosed, [...pages.sleeping.instances()]]).toEqual([[], [], [instance], 1, 2, true, []]);
  });
});

@Component({
  imports: [PageComponent],
  template: `<button type="button" class="before">Before</button><div class="frame" style="width: 640px; height: 30rem"><nol-browser-page [instance]="instance()" /></div>`
})
class ColorsHostComponent {
  public readonly instance: WritableSignal<string> = signal("");
}

describe("PageComponent colors", () => {
  let context: WindowContext;
  let pages: Pages;
  let fixture: ComponentFixture<ColorsHostComponent> | null;
  let element: HTMLElement;

  function find(selector: string): HTMLElement {
    const found = element.querySelector<HTMLElement>(selector) ?? document.querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new MissingPartError(`element that matches ${selector}`);
    return found;
  }

  function button(...names: string[]): HTMLElement {
    const found: HTMLButtonElement | undefined = [...find("nol-browser-toolbar").querySelectorAll<HTMLButtonElement>("button")]
      .find(t => names.some(name => t.getAttribute("aria-label") === name));
    if (Object.isUndefined(found))
      throw new MissingPartError(`${names.join(" or ")} button on the toolbar`);
    return found;
  }

  function within(host: HTMLElement | undefined, selector: string): HTMLElement {
    const found: HTMLElement | null | undefined = host?.querySelector<HTMLElement>(selector);
    if (Object.isNullOrUndefined(found))
      throw new MissingPartError(`element that matches ${selector}`);
    return found;
  }

  function stateAction(name: string): HTMLElement {
    const found: HTMLElement | undefined = [...element.querySelectorAll<HTMLElement>(".nol-browser-page-state-action")]
      .find(t => t.textContent?.trim() === name);
    if (Object.isUndefined(found))
      throw new MissingPartError(`${name} action on the page's state`);
    return found;
  }

  function menuItem(name: string): HTMLElement | undefined {
    return [...document.querySelectorAll<HTMLElement>(".nol-browser-toolbar-menu button")]
      .find(t => t.querySelector(".nol-menu-item-label")?.textContent?.trim() === name);
  }

  function openedInstance(): string {
    const opened = context.opened.at(-1);
    if (Object.isUndefined(opened))
      throw new MissingPartError("page document opened");
    return opened.instance;
  }

  function field(): HTMLInputElement {
    const found = find("input.nol-browser-toolbar-field");
    if (!(found instanceof HTMLInputElement))
      throw new MissingPartError("input as the address field");
    return found;
  }

  async function openAsync(): Promise<FakeWebView> {
    fixture?.destroy();
    fixture = TestBed.createComponent(ColorsHostComponent);
    fixture.componentInstance.instance.set(pages.open("workspace-1", null));
    fixture.autoDetectChanges();
    const native: unknown = fixture.nativeElement;
    if (!(native instanceof HTMLElement))
      throw new MissingPartError("element in the fixture");
    element = native;
    await vi.waitFor(() => expect(element.querySelector("nol-browser-toolbar")).not.toBeNull());
    const view: FakeWebView | undefined = context.views.views.at(-1);
    if (Object.isUndefined(view))
      throw new MissingPartError("view the page opened");
    return view;
  }

  async function emitAsync(view: FakeWebView, ...events: Parameters<FakeWebView["emit"]>[0][]): Promise<void> {
    for (const event of events)
      view.emit(event);
    await fixture?.whenStable();
  }

  async function loadingPageAsync(): Promise<FakeWebView> {
    const view = await openAsync();
    await emitAsync(view, new ViewStateEvent("http://one.example/docs", "One", true, true, false),
      new ViewRequestRefusalEvent(RefusedRequest.Download, "http://one.example"));
    find("button.before").focus();
    await fixture?.whenStable();
    return view;
  }

  async function actAsync(state: "Acting" | "Ended"): Promise<void> {
    context.emit(BrowserEvents.pageActivity, { instance: openedInstance(), activity: "call-1", agentName: "Scout", action: "Reading", state,
      box: null, point: null, refusal: null, isHandedOver: false });
    await fixture?.whenStable();
  }

  async function failedPageAsync(): Promise<FakeWebView> {
    const view = await openAsync();
    await emitAsync(view, new ViewLoadFailureEvent("https://gone.example/", -105, "ERR_NAME_NOT_RESOLVED"));
    return view;
  }

  async function tabToAsync(target: HTMLElement): Promise<void> {
    find("button.before").focus();
    for (let index = 0; index < 8 && document.activeElement !== target; index++)
      await userEvent.tab();
    expect(document.activeElement).toBe(target);
  }

  async function refuseAddressAsync(): Promise<void> {
    await userEvent.click(field());
    await userEvent.keyboard("nas:8080{Enter}");
    await vi.waitFor(() => expect(field().getAttribute("aria-invalid")).toBe("true"));
    find("button.before").focus();
  }

  function below(pairs: readonly ContrastPair[]): string[] {
    return pairs.filter(t => t.ratio < t.minimum).map(t => `${t.name}: ${t.ratio.toFixed(2)} < ${t.minimum}`);
  }

  beforeEach(() => {
    fixture = null;
    context = new WindowContext();
    pages = new Pages(context);
    AppearanceFixture.apply();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true) }, { provide: WindowPartTokens.windowInFront, useValue: signal(true) }] });
  });

  afterEach(async () => {
    try {
      (await AppearanceFixture.parkPointerAsync()).remove();
    }
    finally {
      // Vitest skips Angular's own reset after a hook that rejects, so the next test could not configure its module.
      fixture?.destroy();
      TestBed.resetTestingModule();
      pages.close();
      AppearanceFixture.reset();
      await EmulatedMediaFixture.resetAsync();
    }
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    it(`keeps text at 4.5:1 and control edges, state cues and focus at 3:1 against what lies under them, in ${mode}`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await failedPageAsync();
      const pairs: ContrastPair[] = [
        new ContrastPair("the state's glyph", ContrastFixture.ofText(find(".nol-browser-page-state-glyph")), 3),
        new ContrastPair("the state's heading", ContrastFixture.ofText(find(".nol-browser-page-state-heading")), 4.5),
        new ContrastPair("the state's detail", ContrastFixture.ofText(find(".nol-browser-page-state-detail")), 4.5),
        new ContrastPair("Try again", ContrastFixture.ofText(stateAction("Try again")), 4.5),
        new ContrastPair("Copy address", ContrastFixture.ofText(stateAction("Copy address")), 4.5)
      ];
      await loadingPageAsync();
      pairs.push(
        new ContrastPair("Back's glyph", ContrastFixture.ofText(within(button("Back"), ".nol-toolbar-button-glyph")), 3),
        new ContrastPair("Stop's glyph", ContrastFixture.ofText(within(button("Reload", "Stop"), ".nol-toolbar-button-glyph")), 3),
        new ContrastPair("More's glyph", ContrastFixture.ofText(within(button("More"), ".nol-toolbar-button-glyph")), 3),
        new ContrastPair("Not secure", ContrastFixture.ofText(find(".nol-browser-toolbar-security")), 4.5),
        new ContrastPair("the address's host", ContrastFixture.ofText(find(".nol-browser-toolbar-host")), 4.5),
        new ContrastPair("the address's path", ContrastFixture.ofText(find(".nol-browser-toolbar-path")), 4.5),
        new ContrastPair("the notice's glyph", ContrastFixture.ofText(find(".nol-browser-request-notice-glyph")), 3),
        new ContrastPair("the notice", ContrastFixture.ofText(find(".nol-browser-request-notice-message")), 4.5),
        new ContrastPair("Open in external browser", ContrastFixture.ofText(find(".nol-browser-request-notice-action")), 4.5)
      );
      for (const row of [
        new FocusContrastCase("Back's focus ring", () => button("Back"), () => ContrastFixture.ofOutline(button("Back"))),
        new FocusContrastCase("the address field's focus border", () => field(), () => ContrastFixture.ofEdge(find(".nol-browser-toolbar-address"), "border-top-color")),
        new FocusContrastCase("the address while edited", () => field(), () => ContrastFixture.ofText(field())),
        new FocusContrastCase("More's focus ring", () => button("More"), () => ContrastFixture.ofOutline(button("More"))),
        new FocusContrastCase("the notice action's focus ring", () => find(".nol-browser-request-notice-action"), () => ContrastFixture.ofOutline(find(".nol-browser-request-notice-action")))
      ]) {
        await tabToAsync(row.target());
        pairs.push(new ContrastPair(row.name, row.measure(), row.name === "the address while edited" ? 4.5 : 3));
      }
      await actAsync("Acting");
      pairs.push(
        new ContrastPair("the bar's glyph", ContrastFixture.ofText(find(".nol-browser-agent-bar-glyph")), 3),
        new ContrastPair("the bar's message", ContrastFixture.ofText(find(".nol-browser-agent-bar-message")), 4.5),
        new ContrastPair("the bar's name", ContrastFixture.ofText(find(".nol-browser-agent-bar-name")), 4.5)
      );
      for (const row of [new BarActionCase("Take over", 1), new BarActionCase("Stop teammate", 2)]) {
        const target = (): HTMLElement => find(`.nol-browser-agent-bar-action:nth-of-type(${row.action})`);
        pairs.push(new ContrastPair(row.name, ContrastFixture.ofText(target()), 4.5));
        await tabToAsync(target());
        pairs.push(new ContrastPair(`${row.name}'s focus ring`, ContrastFixture.ofOutline(target()), 3));
      }
      await actAsync("Ended");
      button("More").click();
      await fixture?.whenStable();
      await vi.waitFor(() => expect(document.querySelectorAll(".nol-browser-toolbar-menu button[nol-menu-item]")).toHaveLength(9));
      pairs.push(new ContrastPair("Copy address in the menu", ContrastFixture.ofText(find(".nol-browser-toolbar-menu button[nol-menu-item] .nol-menu-item-label")), 4.5));
      pairs.push(new ContrastPair("Zoom's percent in the menu", ContrastFixture.ofText(within(menuItem("Zoom"), ".nol-menu-item-value")), 4.5));
      await userEvent.keyboard("{Escape}");
      await refuseAddressAsync();
      pairs.push(new ContrastPair("the invalid address field's border", ContrastFixture.ofEdge(find(".nol-browser-toolbar-address"), "border-top-color"), 3));

      expect(below(pairs)).toEqual([]);
    });
  }

  it("keeps a cue in system colors for focus, the invalid field, the notice and the menu's border under forced colors", async () => {
    await ForcedColorsFixture.activateAsync();
    const highlight = ForcedColorsFixture.resolve("Highlight");
    const text = ForcedColorsFixture.resolve("CanvasText");
    await loadingPageAsync();
    const bar = getComputedStyle(find(".nol-browser-request-notice-bar"));
    const cues: unknown[] = [
      ["notice", bar.outlineStyle, bar.outlineColor],
      ["address field", getComputedStyle(find(".nol-browser-toolbar-address")).borderTopStyle, getComputedStyle(find(".nol-browser-toolbar-address")).borderTopColor]
    ];
    for (const row of [
      new FocusCueCase("toolbar button", () => button("Back"), () => button("Back")),
      new FocusCueCase("address field", () => field(), () => find(".nol-browser-toolbar-address")),
      new FocusCueCase("notice action", () => find(".nol-browser-request-notice-action"), () => find(".nol-browser-request-notice-action"))
    ]) {
      await tabToAsync(row.target());
      const style = getComputedStyle(row.ring());
      cues.push([`${row.name} focus`, style.outlineStyle, style.outlineColor, Number.parseFloat(style.outlineWidth) >= 2]);
    }
    button("More").click();
    await fixture?.whenStable();
    const menu = await vi.waitFor(() => find(".nol-browser-toolbar-menu"));
    cues.push(["menu", getComputedStyle(menu).borderTopStyle, getComputedStyle(menu).borderTopColor, getComputedStyle(menu).boxShadow]);
    cues.push(["unavailable Forward", getComputedStyle(button("Forward")).color]);
    await userEvent.keyboard("{Escape}");
    await refuseAddressAsync();
    const invalid = getComputedStyle(find(".nol-browser-toolbar-address"));
    cues.push(["invalid field", invalid.borderTopStyle, invalid.borderTopColor, invalid.borderTopWidth]);

    expect(cues).toEqual([
      ["notice", "solid", text],
      ["address field", "solid", text],
      ["toolbar button focus", "solid", highlight, true],
      ["address field focus", "solid", highlight, true],
      ["notice action focus", "solid", highlight, true],
      ["menu", "solid", text, "none"],
      ["unavailable Forward", ForcedColorsFixture.resolve("GrayText")],
      ["invalid field", "dashed", text, "2px"]
    ]);
  });

  it("starts the page directly below the toolbar's row, also when a load starts and when it ends, with nothing moving, in Light, in Dark and under forced colors", async () => {
    const moves: unknown[] = [];
    for (const mode of [ThemeMode.Light, ThemeMode.Dark, null]) {
      if (Object.isNull(mode))
        await ForcedColorsFixture.activateAsync();
      else
        AppearanceFixture.apply(DefaultTheme.theme, mode);
      const view = await openAsync();
      const gap = (): number => find(".nol-browser-page-view").getBoundingClientRect().top - find(".nol-browser-toolbar-row").getBoundingClientRect().bottom;
      await emitAsync(view, new ViewStateEvent("https://one.example/", "One", false, false, false));
      const idle = gap();
      await emitAsync(view, new ViewStateEvent("https://one.example/", "One", true, false, false));
      const loading = gap();
      const moving = element.getAnimations({ subtree: true }).length;
      await emitAsync(view, new ViewStateEvent("https://one.example/", "One", false, false, false));
      moves.push([mode ?? "forced colors", idle, loading, gap(), moving]);
    }

    expect(moves).toEqual([[ThemeMode.Light, 0, 0, 0, 0], [ThemeMode.Dark, 0, 0, 0, 0], ["forced colors", 0, 0, 0, 0]]);
  });
});
