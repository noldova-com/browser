/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, ErrorHandler, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { AnnouncementPoliteness, Announcer, ClipboardWriter, DefaultTheme, ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, ClipboardWriterFixture, PointerFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PageStateComponent } from "../../../../src/app/components/page-state/page-state.component.ts";
import { RefusalCause } from "../../../../src/app/enums/refusal-cause.ts";
import { RefusedPage } from "../../../../src/app/models/refused-page.ts";
import { ViewCrashEvent } from "../../../../src/app/models/view-crash-event.ts";
import type { ViewEvent } from "../../../../src/app/models/view-event.ts";
import { ViewLoadFailureEvent } from "../../../../src/app/models/view-load-failure-event.ts";
import { ViewRefusalEvent } from "../../../../src/app/models/view-refusal-event.ts";
import { ViewStateEvent } from "../../../../src/app/models/view-state-event.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { AccessibilityTreeFixture } from "../../../fixtures/accessibility-tree.fixture.ts";
import { FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";
import { ZoomFixture } from "../../../fixtures/zoom.fixture.ts";

@Component({
  imports: [PageStateComponent],
  template: `<div class="frame" style="width: 640px; height: 400px"><nol-browser-page-state [controller]="controller()" [isForgotten]="isForgotten()"
    [isElsewhere]="isElsewhere()" [refusal]="refusal()" [browserName]="browserName()" [agentName]="agentName()" [isBrowserApp]="isBrowserApp()"
    [appName]="appName()" [platform]="platform()" (focusLeaving)="leaves = leaves + 1" (chooseFile)="choices = choices + 1" (closed)="closes = closes + 1" (refusalAnswered)="answers.push($event)" /></div><div class="panel" style="background: var(--nol-panel); color: var(--nol-text-muted)"></div>`
})
class HostComponent {
  public readonly controller: WritableSignal<PaneController | null> = signal(new PaneController(null));
  public readonly isForgotten: WritableSignal<boolean> = signal(false);
  public readonly isElsewhere: WritableSignal<boolean> = signal(false);
  public readonly refusal: WritableSignal<RefusedPage | null> = signal(null);
  public readonly browserName: WritableSignal<string | null> = signal(null);
  public readonly agentName: WritableSignal<string | null> = signal(null);
  public readonly isBrowserApp: WritableSignal<boolean> = signal(false);
  public readonly appName: WritableSignal<string | null> = signal(null);
  public readonly platform: WritableSignal<string | null> = signal(null);
  public readonly answers: (string | null)[] = [];
  public leaves: number = 0;
  public choices: number = 0;
  public closes: number = 0;
}

describe("PageStateComponent", () => {
  const CANT_REACH: string = "The address may be mistyped, or the site is down.";
  let fixture: ComponentFixture<HostComponent>;
  let element: HTMLElement;
  let views: FakeWebViews;
  let view: FakeWebView;
  let errors: unknown[];
  let checkedErrors: number;
  let said: [string, AnnouncementPoliteness][];
  let clipboard: ClipboardWriterFixture;

  function expectErrors(expected: readonly unknown[]): void {
    expect(errors).toEqual(expected);
    checkedErrors = errors.length;
  }

  function shown(): [string | undefined, string | undefined, (string | undefined)[], (string | undefined)[]] {
    return [
      element.querySelector(".nol-browser-page-state-glyph")?.textContent?.trim(),
      element.querySelector(".nol-browser-page-state-heading")?.textContent?.trim(),
      [...element.querySelectorAll(".nol-browser-page-state-detail")].map(t => t.textContent?.trim()),
      [...element.querySelectorAll("button")].map(t => t.textContent?.trim())
    ];
  }

  function find(selector: string): HTMLElement {
    const found: HTMLElement | null = element.querySelector<HTMLElement>(selector);
    if (found === null)
      throw new Error(`The state has no ${selector}.`);
    return found;
  }

  function button(index: number = 0): HTMLButtonElement {
    const found: HTMLButtonElement | undefined = [...element.querySelectorAll<HTMLButtonElement>("button.nol-browser-page-state-action")][index];
    if (found === undefined)
      throw new Error(`The state has no button ${index}.`);
    return found;
  }

  function rem(pixels: number): number {
    return Math.round(pixels / Number.parseFloat(getComputedStyle(document.documentElement).fontSize) * 10000) / 10000;
  }

  function state(canGoBack: boolean): ViewEvent {
    return new ViewStateEvent("https://one.example/", "One", false, canGoBack, false);
  }

  function failed(description: string, address: string = "https://docs.example.com/pricing"): ViewEvent {
    return new ViewLoadFailureEvent(address, -105, description);
  }

  async function showAsync(...events: ViewEvent[]): Promise<void> {
    for (const event of events)
      view.emit(event);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    errors = [];
    checkedErrors = 0;
    said = [];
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
      announce(message, politeness, options);
    });
    views = new FakeWebViews();
    view = views.open("workspace-1");
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.controller.set(new PaneController(view));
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

  it("asks for an address on an empty page, with no action", () => {
    expect(shown()).toEqual(["travel_explore", "Search or type an address", [], []]);
  });

  it("offers a fresh choice for a closed file, with only the safe name in the heading", async () => {
    for (const [encoded, expected] of [["My%20%0Apage.html", "My page.html"], ["A%E2%80%AE%01B.html", "AB.html"],
      ["", "This file"], ["a".repeat(120) + ".html", "a".repeat(80) + "…" + "a".repeat(14) + ".html"]]) {
      await showAsync(new ViewLoadFailureEvent(`file:///private/folder/${encoded}`, -6, "ERR_FILE_ACCESS_DENIED"));
      expect(shown()).toEqual(["file_open", expected, ["Choose the file again to open it here."], ["Choose file…"]]);
    }
    button().click();
    expect(fixture.componentInstance.choices).toBe(1);
    expect(view.calls).toEqual([]);
  });

  it("offers a new tab when choosing the file would leave other history behind", async () => {
    const address = "file:///Trip.html#section";
    for (const back of [true, false]) {
      await showAsync(new ViewStateEvent(address, "Trip", false, back, !back), new ViewLoadFailureEvent(address, -6, "ERR_FILE_ACCESS_DENIED"));
      expect(shown()).toEqual(["file_open", "Trip.html", ["Choose the file again to open it in a new tab."], ["Choose file…"]]);
    }
  });

  it("names only the saved file when it cannot open and lets the person retry", async () => {
    for (const [encoded, name] of [["My%20page.html", "My page.html"], ["100%.htm", "100%.htm"]]) {
      await showAsync(new ViewLoadFailureEvent(`file:///private/folder/${encoded}`, -6, "ERR_FILE_NOT_FOUND"));
      expect(shown()).toEqual(["file_open", "Can't open this file", [`${name} — The file is missing or can't be read.`], ["Try again", "Copy address"]]);
      expect(element.textContent).not.toContain("private");
    }
    button().click();
    await vi.waitFor(() => expect(view.calls).toEqual(["reload"]));
  });

  it("says it can't reach the page's host, why, and tries again", async () => {
    await showAsync(failed("ERR_NAME_NOT_RESOLVED"));

    expect(shown()).toEqual(["cloud_off", "Can't reach docs.example.com", [`${CANT_REACH} The server couldn't be found (DNS).`], ["Try again", "Copy address"]]);
    button().click();

    await vi.waitFor(() => expect(view.calls).toEqual(["reload"]));
    expect(fixture.componentInstance.leaves).toBe(1);
  });

  it("says why for each failure a person can act on, names any other, and names an address without a host whole", async () => {
    const details: (string | undefined)[] = [];
    for (const description of ["ERR_CONNECTION_REFUSED", "ERR_CONNECTION_TIMED_OUT", "ERR_TIMED_OUT", "ERR_INTERNET_DISCONNECTED", "ERR_ADDRESS_UNREACHABLE", "ERR_FAILED"]) {
      await showAsync(failed(description));
      details.push(shown()[2][0]);
    }
    await showAsync(failed("ERR_FAILED", "data:text/html,page"));

    expect(details).toEqual([
      `${CANT_REACH} The server refused the connection.`, `${CANT_REACH} The server took too long to answer.`, `${CANT_REACH} The server took too long to answer.`,
      `${CANT_REACH} This computer isn't connected to the internet.`, `${CANT_REACH} The server's address can't be reached from this network.`,
      `${CANT_REACH} The page didn't load (ERR_FAILED).`
    ]);
    expect(shown()[1]).toBe("Can't reach data:text/html,page");
  });

  it("names macOS' Local Network setting with the app's own name when a device on the person's network can't be reached there", async () => {
    fixture.componentInstance.appName.set("Harbor");
    fixture.componentInstance.browserName.set("Harbor's browser");
    fixture.componentInstance.platform.set("darwin");

    await showAsync(failed("ERR_ADDRESS_UNREACHABLE", "http://192.168.1.1/admin"));

    expect(shown()).toEqual(["cloud_off", "Can't reach 192.168.1.1", ["The device may be off, or macOS doesn't let Harbor open devices on your network. "
      + "To allow it, open System Settings, then Privacy & Security, then Local Network, and turn on Harbor."], ["Try again", "Copy address"]]);
  });

  it("keeps the usual reason for another failure, address or system, and while the app's name is unknown", async () => {
    const details: (string | undefined)[] = [];
    async function readAsync(platform: string, appName: string | null, description: string, address: string): Promise<void> {
      fixture.componentInstance.platform.set(platform);
      fixture.componentInstance.appName.set(appName);
      await showAsync(failed(description, address));
      details.push(shown()[2][0]);
    }

    await readAsync("darwin", "Harbor", "ERR_CONNECTION_REFUSED", "http://192.168.1.1/");
    await readAsync("darwin", "Harbor", "ERR_ADDRESS_UNREACHABLE", "https://docs.example.com/");
    await readAsync("darwin", "Harbor", "ERR_ADDRESS_UNREACHABLE", "http://127.0.0.1:8080/");
    await readAsync("win32", "Harbor", "ERR_ADDRESS_UNREACHABLE", "http://192.168.1.1/");
    await readAsync("linux", "Harbor", "ERR_ADDRESS_UNREACHABLE", "http://192.168.1.1/");
    await readAsync("darwin", null, "ERR_ADDRESS_UNREACHABLE", "http://192.168.1.1/");

    const unreachable: string = `${CANT_REACH} The server's address can't be reached from this network.`;
    expect(details).toEqual([`${CANT_REACH} The server refused the connection.`, ...Array.from({ length: 5 }, () => unreachable)]);
  });

  it("copies the address of a page it can't reach through the window's clipboard, and says so", async () => {
    await showAsync(failed("ERR_NAME_NOT_RESOLVED"));

    button(1).click();

    await vi.waitFor(() => expect(said.at(-1)).toEqual(["Address copied.", AnnouncementPoliteness.Polite]));
    expect([clipboard.texts, view.calls, fixture.componentInstance.leaves]).toEqual([["https://docs.example.com/pricing"], [], 0]);
  });

  it("says the address wasn't copied when the window's clipboard refuses it", async () => {
    clipboard.answer = () => Promise.resolve(false);
    await showAsync(failed("ERR_NAME_NOT_RESOLVED"));

    button(1).click();

    await vi.waitFor(() => expect(said.at(-1)).toEqual(["The address wasn't copied.", AnnouncementPoliteness.Polite]));
    expect([clipboard.texts, fixture.componentInstance.leaves]).toEqual([["https://docs.example.com/pricing"], 0]);
  });

  it("says that the tab is shared with a teammate and that taking over opens any site, naming one the app gave no name as a teammate", async () => {
    fixture.componentInstance.agentName.set("Scout");
    await showAsync(state(false), new ViewRefusalEvent("https://blocked.example/page", "https://blocked.example", false));
    const named: (string | undefined)[] = shown()[2];
    fixture.componentInstance.agentName.set(" ");
    await fixture.whenStable();

    expect([...named, ...shown()[2]]).toEqual(["Scout", "a teammate"].map(t => `This tab is shared with ${t}, so it opens only the sites this workspace allows. Take over to open any site.`));
    expect(shown()[1]).toBe("This workspace doesn't allow https://blocked.example");
  });

  it("says in a tab that opens any public site that the site's name wasn't found or leads inside, whoever it is shared with, and nothing of a list", async () => {
    fixture.componentInstance.controller.set(new PaneController(view, () => false));
    fixture.componentInstance.agentName.set("Scout");
    fixture.componentInstance.browserName.set("Fixture App's browser");
    await showAsync(state(false), new ViewRefusalEvent("https://gone.example/page", "https://gone.example", false));
    const named: unknown = shown();
    await showAsync(new ViewRefusalEvent("http://192.168.1.2/", "http://192.168.1.2", false));

    expect(named).toEqual(["block", "Fixture App's browser doesn't open https://gone.example", ["The site's name wasn't found, or it leads to this computer or its network."], []]);
    expect(shown()[2]).toEqual(["Its address isn't one Fixture App's browser opens."]);
  });

  it("names the origin the browser refused, and goes back only while the tab has history", async () => {
    await showAsync(state(false), new ViewRefusalEvent("https://blocked.example/page", "https://blocked.example", false));

    expect(shown()).toEqual(["block", "This workspace doesn't allow https://blocked.example",
      ["This address isn't among the sites this workspace allows. Type it in the address field to open it."], []]);
    await showAsync(state(true), new ViewRefusalEvent("https://other.example/", "https://other.example", false));

    expect(shown()[3]).toEqual(["Back"]);
    button().click();

    await vi.waitFor(() => expect(view.calls).toEqual(["back"]));
    expect(fixture.componentInstance.leaves).toBe(1);
  });

  it("names no workspace when an app that is a browser itself refuses a site that isn't on the list", async () => {
    fixture.componentInstance.isBrowserApp.set(true);
    fixture.componentInstance.browserName.set("Fixture Browser");

    await showAsync(state(false), new ViewRefusalEvent("https://blocked.example/page", "https://blocked.example", false));

    expect(shown()).toEqual(["block", "Fixture Browser didn't open https://blocked.example", ["Type its address in the address field to open it."], []]);
  });

  it("says in an app that is a browser what opens an address on this computer or its network, and a device whose name doesn't", async () => {
    fixture.componentInstance.isBrowserApp.set(true);
    fixture.componentInstance.browserName.set("Fixture Browser");

    await showAsync(state(false), new ViewRefusalEvent("http://192.168.1.20/admin", "http://192.168.1.20", false));
    const local: unknown = shown();
    fixture.componentInstance.controller()?.refuseNavigation("https://nas.home", "https://nas.home/", RefusalCause.Name);
    await fixture.whenStable();

    expect([local, shown()]).toEqual([
      ["block", "Fixture Browser didn't open http://192.168.1.20", ["It is on this computer or its network."], []],
      ["block", "Fixture Browser can't open https://nas.home",
        ["The site's name wasn't found, or it leads to this computer or its network. To open a device on your network, type its number, such as 192.168.1.1."], []]
    ]);
  });

  it("offers Reload for the address on this computer or its network a tab came back with", async () => {
    fixture.componentInstance.controller()?.waitForPerson("http://192.168.1.20/status");
    await fixture.whenStable();
    const waiting: unknown = shown();
    button().click();

    await vi.waitFor(() => expect(view.openedLocal).toEqual(["http://192.168.1.20/status"]));
    expect(waiting).toEqual(["lan", "http://192.168.1.20 is on this computer or its network", ["Reload to open it again."], ["Reload"]]);
  });

  it("names the app's browser in its refusal and in a page that can't open again, once the app has a name", async () => {
    fixture.componentInstance.browserName.set("Fixture App's browser");
    await showAsync(state(false), new ViewRefusalEvent("about:srcdoc", "null", false));
    const refused: (string | undefined)[] = [shown()[1], ...shown()[2]];
    fixture.componentInstance.isForgotten.set(true);
    await fixture.whenStable();

    expect([...refused, ...shown()[2]]).toEqual(["Fixture App's browser doesn't open about:srcdoc", "Its address isn't one Fixture App's browser opens.",
      "Fixture App's browser no longer knows where it belonged. Close it, and open the page again from where you found it."]);
  });

  it("names a refused address whose origin is opaque, and calls one with no address this page", async () => {
    await showAsync(state(false), new ViewRefusalEvent("about:srcdoc", "null", false));
    const named: string | undefined = shown()[1];
    view.emit(new ViewStateEvent("https://one.example/", "One", true, false, false));
    await fixture.whenStable();
    fixture.componentInstance.controller()?.refuseNavigation("null");
    await fixture.whenStable();

    expect([named, shown()[1]]).toEqual(["This browser doesn't open about:srcdoc", "This browser doesn't open this page"]);
  });

  it("says an address of a kind the browser never opens is one it doesn't open, whatever the workspace's sites", async () => {
    const texts: (string | undefined)[] = [];
    const refusals: readonly (readonly [string, string])[] = [["http://127.0.0.1:4173/", "http://127.0.0.1:4173"], ["http://192.168.1.1/", "http://192.168.1.1"],
      ["about:srcdoc", "null"], ["data:text/html,x", "null"], ["ftp://example.org/", "ftp://example.org"], ["http://[fd00::1]/", "http://[fd00::1]"],
      ["http://localhost:4173/", "http://localhost:4173"], ["https://user:secret@example.org/", "https://example.org"], ["https://:secret@example.org/", "https://example.org"],
      ["https://user@example.org/", "https://example.org"],
      [`https://example.org/${"a".repeat(32_768)}`, "https://example.org"], ["no address", "https://example.org"]];
    for (const [address, origin] of refusals) {
      await showAsync(state(false), new ViewRefusalEvent(address, origin, false));
      texts.push(...shown()[2]);
    }
    fixture.componentInstance.controller()?.refuseNavigation("null");
    await fixture.whenStable();

    expect([...texts, ...shown()[2]]).toEqual(new Array<string>(13).fill("Its address isn't one this browser opens."));
  });

  it("says a public site the view's own navigate or Back refused isn't one the browser opens, when the answer doesn't say why", async () => {
    const controller: PaneController | null = fixture.componentInstance.controller();
    if (controller === null)
      throw new Error("The page has no controller.");
    view.mount(document.createElement("div"));
    views.script("https://exampel.org/", { kind: "refuse" });
    await controller.navigateAsync("https://exampel.org/");
    await fixture.whenStable();
    const typed: ReturnType<typeof shown> = shown();
    await controller.navigateAsync("https://listed.example/");
    await controller.navigateAsync("https://one.example/");
    views.script("https://listed.example/", { kind: "refuse" });
    await controller.goBackAsync();
    await fixture.whenStable();

    expect([typed, shown()]).toEqual([
      ["block", "This browser doesn't open https://exampel.org", ["Its address isn't one this browser opens."], []],
      ["block", "This browser doesn't open https://listed.example", ["Its address isn't one this browser opens."], ["Back"]]
    ]);
  });

  it("says in a tab that keeps to the workspace's sites that an allowed site's name wasn't found or leads inside, after a link, a redirect and the view's own navigate", async () => {
    const controller: PaneController | null = fixture.componentInstance.controller();
    if (controller === null)
      throw new Error("The page has no controller.");
    const said: ReturnType<typeof shown>[] = [];
    for (const isRedirect of [false, true]) {
      await showAsync(state(false), new ViewRefusalEvent("https://intranet.example/", "https://intranet.example", isRedirect, false, true));
      said.push(shown());
    }
    view.mount(document.createElement("div"));
    views.script("https://intranet.example/", { kind: "refuse", isUnreachable: true });
    await controller.navigateAsync("https://intranet.example/");
    await fixture.whenStable();

    expect([...said, shown()].map(t => t.slice(0, 3))).toEqual(new Array<unknown>(3).fill(
      ["block", "This browser doesn't open https://intranet.example", ["The site's name wasn't found, or it leads to this computer or its network."]]));
  });

  it("says a page stopped working, and loads its address again", async () => {
    await showAsync(state(false), new ViewCrashEvent());

    expect(shown()).toEqual(["sentiment_dissatisfied", "This page stopped working", ["Its content process ended. Reload to open it again; anything typed into it is lost."], ["Reload"]]);
    button().click();

    await vi.waitFor(() => expect(view.calls).toEqual(["reload", "navigate https://one.example/"]));
    expect(fixture.componentInstance.leaves).toBe(1);
  });

  it("says a page the module no longer knows can't open again, and closes it, keeping the focus", async () => {
    fixture.componentInstance.controller.set(null);
    fixture.componentInstance.isForgotten.set(true);
    await fixture.whenStable();

    expect(shown()).toEqual(["history", "This page can't open again",
      ["This browser no longer knows where it belonged. Close it, and open the page again from where you found it."], ["Close"]]);
    button().focus();
    button().click();
    await fixture.whenStable();

    expect([fixture.componentInstance.closes, fixture.componentInstance.leaves]).toEqual([1, 0]);
  });

  it("says another window has the page, what to do, and closes this tab, keeping the focus", async () => {
    fixture.componentInstance.controller.set(null);
    fixture.componentInstance.isElsewhere.set(true);
    await fixture.whenStable();

    expect(shown()).toEqual(["tab", "This page moved to another window",
      ["A page shows in one window at a time. Open it again from where you found it to show it here, or close this tab."], ["Close"]]);
    button().focus();
    button().click();
    await fixture.whenStable();

    expect([fixture.componentInstance.closes, fixture.componentInstance.leaves]).toEqual([1, 0]);
  });

  it("puts a denied site's state in a heading, a paragraph and its two buttons, in the accessibility tree", async () => {
    await showAsync(state(true));
    fixture.componentInstance.refusal.set(new RefusedPage("Scout", "https://docs.example.com/pricing", "https://docs.example.com"));
    await fixture.whenStable();

    expect(await AccessibilityTreeFixture.readAsync(find(".frame"))).toEqual([
      "heading \"Scout can't open docs.example.com\" level=2",
      "paragraph",
      "  StaticText \"This address isn't among the sites this workspace allows. Scout asked to open it; you can allow it, or type it yourself to open it.\"",
      "button \"Allow this site for the workspace\"",
      "button \"Not now\""
    ]);
  });

  for (const zoom of [1, 2]) {
    it(`fits the pane's smallest width, 10rem${zoom === 2 ? ", at 200% zoom" : ""}: the heading, detail and buttons inside the state, at least 24 pixels tall, and nothing scrolling sideways`, async () => {
      const ratio: number = devicePixelRatio;
      await ZoomFixture.zoomAsync(zoom);
      await vi.waitFor(() => expect(devicePixelRatio).toBe(ratio * zoom));
      find(".frame").style.width = `${AppearanceFixture.toPixels(10)}px`;
      await showAsync(state(true), failed("ERR_NAME_NOT_RESOLVED"));
      const failing: string[] = fits();
      fixture.componentInstance.refusal.set(new RefusedPage("Scout", "https://docs.example.com/pricing", "https://docs.example.com"));
      await fixture.whenStable();

      expect([failing, fits()]).toEqual([[], []]);
    });
  }

  const buttonStates: readonly (readonly [string, () => Promise<void>])[] = [
    ["a page the module no longer knows", async () => {
      fixture.componentInstance.controller.set(null);
      fixture.componentInstance.isForgotten.set(true);
      await fixture.whenStable();
    }],
    ["a page another window has", async () => {
      fixture.componentInstance.controller.set(null);
      fixture.componentInstance.isElsewhere.set(true);
      await fixture.whenStable();
    }],
    ["a denied site", async () => {
      fixture.componentInstance.refusal.set(new RefusedPage("Scout", "https://docs.example.com/pricing", "https://docs.example.com"));
      await fixture.whenStable();
    }],
    ["a page that didn't load", () => showAsync(failed("ERR_NAME_NOT_RESOLVED"))],
    ["a refused page with history", () => showAsync(state(true), new ViewRefusalEvent("https://other.example/", "https://other.example", false))],
    ["a page that stopped working", () => showAsync(state(false), new ViewCrashEvent())]
  ];

  function tooltips(): (string | undefined)[] {
    return [...document.querySelectorAll(".cdk-overlay-container nol-tooltip")].map(t => t.textContent?.trim());
  }

  function tooltipOf(target: HTMLButtonElement): TooltipDirective {
    const found: TooltipDirective | undefined = fixture.debugElement.queryAll(By.directive(TooltipDirective)).find(t => t.nativeElement === target)?.injector.get(TooltipDirective);
    if (found === undefined)
      throw new Error("The button has no tooltip.");
    return found;
  }

  function labelOf(target: HTMLButtonElement): HTMLElement {
    const found: HTMLElement | null = target.querySelector<HTMLElement>("[data-truncates]");
    if (found === null)
      throw new Error("The button has no label that the kit cuts.");
    return found;
  }

  function inside(part: DOMRect, box: DOMRect): boolean {
    return part.left >= box.left - 0.5 && part.right <= box.right + 0.5 && part.top >= box.top - 0.5 && part.bottom <= box.bottom + 0.5;
  }

  for (const [name, showStateAsync] of buttonStates)
    it(`gives each of ${name}'s buttons a tooltip of its own label, shown only while cut, keeps the buttons and their labels inside the state at 7rem, cuts a label that doesn't fit with an ellipsis, and shows it whole in the tooltip`, async () => {
      find(".frame").style.width = `${AppearanceFixture.toPixels(7)}px`;
      await showStateAsync();
      const box: DOMRect = find("nol-browser-page-state").getBoundingClientRect();
      const buttons: HTMLButtonElement[] = [...element.querySelectorAll<HTMLButtonElement>("button.nol-browser-page-state-action")];
      const cut: HTMLButtonElement[] = buttons.filter(t => labelOf(t).scrollWidth > labelOf(t).clientWidth);

      expect([buttons.length > 0, buttons.map(t => [tooltipOf(t).text(), tooltipOf(t).isTruncatedOnly()])]).toEqual([true, buttons.map(t => [t.textContent?.trim(), true])]);
      expect(buttons.map(t => [inside(t.getBoundingClientRect(), box), inside(labelOf(t).getBoundingClientRect(), t.getBoundingClientRect())]))
        .toEqual(buttons.map(() => [true, true]));
      expect(cut.map(t => getComputedStyle(labelOf(t)).textOverflow)).toEqual(cut.map(() => "ellipsis"));
      for (const target of cut) {
        await PointerFixture.hoverAsync(target);
        await vi.waitFor(() => expect(tooltips()).toContain(target.textContent?.trim()));
      }
    });

  it("cuts the denied site's long label at 7rem, so its tooltip is the one that shows", async () => {
    find(".frame").style.width = `${AppearanceFixture.toPixels(7)}px`;
    fixture.componentInstance.refusal.set(new RefusedPage("Scout", "https://docs.example.com/pricing", "https://docs.example.com"));
    await fixture.whenStable();
    const label: HTMLElement = labelOf(button());

    expect([label.scrollWidth > label.clientWidth, getComputedStyle(label).textOverflow]).toEqual([true, "ellipsis"]);
    await PointerFixture.hoverAsync(button());
    await vi.waitFor(() => expect(tooltips()).toContain("Allow this site for the workspace"));
  });

  it("shows no tooltip for a label that fits, as Not now does at 10rem, while the cut label beside it shows its own", async () => {
    find(".frame").style.width = `${AppearanceFixture.toPixels(10)}px`;
    fixture.componentInstance.refusal.set(new RefusedPage("Scout", "https://docs.example.com/pricing", "https://docs.example.com"));
    await fixture.whenStable();
    const notNow: HTMLButtonElement = button(1);
    const label: HTMLElement = labelOf(notNow);
    tooltipOf(notNow).show();
    const shownForUncut: (string | undefined)[] = tooltips();
    tooltipOf(button()).show();
    const allow: HTMLElement = labelOf(button());

    expect([notNow.textContent?.trim(), label.scrollWidth <= label.clientWidth, shownForUncut, allow.scrollWidth > allow.clientWidth]).toEqual(["Not now", true, [], true]);
    await vi.waitFor(() => expect(tooltips()).toEqual(["Allow this site for the workspace"]));
  });

  function fits(): string[] {
    const host: HTMLElement = find("nol-browser-page-state");
    const box: DOMRect = host.getBoundingClientRect();
    const parts: HTMLElement[] = [...host.querySelectorAll<HTMLElement>(".nol-browser-page-state-heading, .nol-browser-page-state-detail, button")];
    return [
      ...host.scrollWidth > host.clientWidth ? ["the state scrolls sideways"] : [],
      ...parts.flatMap(t => {
        const part: DOMRect = t.getBoundingClientRect();
        const name: string = t.textContent?.trim() ?? "";
        return [
          ...part.left < box.left - 0.5 || part.right > box.right + 0.5 ? [`${name} leaves the state`] : [],
          ...t.scrollWidth > t.clientWidth ? [`${name} is cut short`] : [],
          ...t instanceof HTMLButtonElement && part.height < 24 ? [`${name} is under 24 pixels tall`] : []
        ];
      })
    ];
  }

  it("says a teammate can't open a site the person denied, and why, and gives its address to allow or nothing for Not now", async () => {
    await showAsync(state(true));
    fixture.componentInstance.refusal.set(new RefusedPage("Scout", "https://docs.example.com/pricing", "https://docs.example.com"));
    await fixture.whenStable();

    expect(shown()).toEqual(["block", "Scout can't open docs.example.com",
      ["This address isn't among the sites this workspace allows. Scout asked to open it; you can allow it, or type it yourself to open it."],
      ["Allow this site for the workspace", "Not now"]]);
    button(0).focus();
    button(0).click();
    button(1).click();
    await fixture.whenStable();

    expect([fixture.componentInstance.answers, fixture.componentInstance.leaves, said.at(-1)])
      .toEqual([["https://docs.example.com/pricing", null], 0, ["Scout can't open docs.example.com", AnnouncementPoliteness.Polite]]);
  });

  it("names a teammate the app gave no name as a teammate on the page it couldn't open", async () => {
    fixture.componentInstance.refusal.set(new RefusedPage("", "https://docs.example.com/pricing", "https://docs.example.com"));
    await fixture.whenStable();

    expect(shown()[1]).toBe("A teammate can't open docs.example.com");
  });

  it("keeps the focus on the main action while another takes its place, and says the focus is leaving before a change takes the actions away", async () => {
    await showAsync(state(true), new ViewCrashEvent());
    const first = button();
    first.focus();
    await showAsync(failed("ERR_NAME_NOT_RESOLVED"));

    expect([shown()[3], button(), document.activeElement, fixture.componentInstance.leaves]).toEqual([["Try again", "Copy address"], first, first, 0]);
    await showAsync(new ViewRefusalEvent("https://other.example/", "https://other.example", false));

    expect([shown()[3], button(), fixture.componentInstance.leaves]).toEqual([["Back"], first, 0]);
    fixture.componentInstance.controller.set(new PaneController(new FakeWebViews().open("workspace-2")));
    await fixture.whenStable();

    expect([shown()[3], fixture.componentInstance.leaves]).toEqual([[], 1]);
  });

  it("leaves the focus alone when the actions go while the focus is elsewhere", async () => {
    await showAsync(state(false), new ViewCrashEvent());
    await showAsync(new ViewRefusalEvent("https://other.example/", "https://other.example", false));

    expect([shown()[3], fixture.componentInstance.leaves]).toEqual([[], 0]);
  });

  it("says the browser can't show pages without a view or a controller, with no action", async () => {
    fixture.componentInstance.controller.set(new PaneController(null));
    await fixture.whenStable();
    const withoutView = shown();
    fixture.componentInstance.controller.set(null);
    await fixture.whenStable();

    expect([withoutView, shown()]).toEqual([["web_asset_off", "This browser can't show pages here", [], []], ["web_asset_off", "This browser can't show pages here", [], []]]);
  });

  it("announces each new heading politely, once, without taking focus", async () => {
    const before = document.activeElement;
    await showAsync(state(false), new ViewCrashEvent());
    await showAsync(new ViewCrashEvent());

    expect([said, document.activeElement]).toEqual([[["Search or type an address", AnnouncementPoliteness.Polite], ["This page stopped working", AnnouncementPoliteness.Polite]], before]);
  });

  it("announces the heading again for another tab in the same state", async () => {
    fixture.componentInstance.controller.set(new PaneController(new FakeWebViews().open("workspace-2")));
    await fixture.whenStable();

    expect(said).toEqual([["Search or type an address", AnnouncementPoliteness.Polite], ["Search or type an address", AnnouncementPoliteness.Polite]]);
  });

  it("hands an action or a copy that failed to the error handler", async () => {
    const failure = new Error("The bridge is gone.");
    const copyFailure = new Error("No clipboard.");
    clipboard.answer = () => Promise.reject(copyFailure);
    await showAsync(failed("ERR_NAME_NOT_RESOLVED"));
    view.failNextCall(failure);

    button(1).click();
    button().click();

    await vi.waitFor(() => expectErrors([copyFailure, failure]));
  });

  it("follows a new controller and stops following the old one", async () => {
    const next = new FakeWebViews().open("workspace-2");
    fixture.componentInstance.controller.set(new PaneController(next));
    await fixture.whenStable();
    await showAsync(new ViewCrashEvent());

    expect(shown()[1]).toBe("Search or type an address");
    next.crash();
    await fixture.whenStable();

    expect(shown()[1]).toBe("This page stopped working");
  });

  it("keeps the page's state under forced colours: its sizes and gaps, the glyph centred, and the glyph, heading and detail in the system's text colour on its canvas", async () => {
    await showAsync(failed("ERR_NAME_NOT_RESOLVED"));
    await ForcedColorsFixture.activateAsync();
    const host: HTMLElement = find("nol-browser-page-state");
    const glyph: HTMLElement = find(".nol-browser-page-state-glyph");
    const heading: HTMLElement = find(".nol-browser-page-state-heading");
    const detail: HTMLElement = find(".nol-browser-page-state-detail");
    const box: DOMRect = host.getBoundingClientRect();
    const mark: DOMRect = glyph.getBoundingClientRect();
    const title: DOMRect = heading.getBoundingClientRect();
    const text: DOMRect = detail.getBoundingClientRect();
    const actions: DOMRect = find(".nol-browser-page-state-actions").getBoundingClientRect();
    const canvasText: string = ForcedColorsFixture.resolve("CanvasText");

    expect([rem(mark.width), rem(mark.height), rem(title.top - mark.bottom), rem(text.top - title.bottom), rem(actions.top - text.bottom)]).toEqual([2.5, 2.5, 0.5, 0.5, 0.75]);
    expect([rem(button(1).getBoundingClientRect().left - button().getBoundingClientRect().right), Math.round(mark.left + mark.width / 2 - (box.left + box.width / 2))]).toEqual([0.5, 0]);
    expect([getComputedStyle(host).backgroundColor, getComputedStyle(glyph).color, getComputedStyle(heading).color, getComputedStyle(detail).color])
      .toEqual([ForcedColorsFixture.resolve("Canvas"), canvasText, canvasText, canvasText]);
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    for (const reason of ["ERR_FILE_ACCESS_DENIED", "ERR_FILE_NOT_FOUND"]) {
      it(`keeps the file name and actions inside the panel for ${reason} in the ${mode} theme`, async () => {
        AppearanceFixture.apply(DefaultTheme.theme, mode);
        await showAsync(new ViewLoadFailureEvent(`file:///${"x".repeat(120)}.html`, -6, reason));
        const host = find("nol-browser-page-state");
        const glyph = find(".nol-browser-page-state-glyph");
        const title = find(".nol-browser-page-state-heading").getBoundingClientRect();
        const text = find(".nol-browser-page-state-detail").getBoundingClientRect();
        const actions = find(".nol-browser-page-state-actions").getBoundingClientRect();
        const box = host.getBoundingClientRect();
        const mark = glyph.getBoundingClientRect();
        expect([rem(title.top - mark.bottom), rem(text.top - title.bottom), rem(actions.top - text.bottom)]).toEqual([0.5, 0.5, 0.75]);
        for (const row of [mark, title, text, actions]) {
          expect(Math.abs(row.left + row.width / 2 - (box.left + box.width / 2))).toBeLessThan(0.5);
          expect(rem(row.left - box.left)).toBeGreaterThanOrEqual(2);
        }
        expect(rem(box.bottom - actions.bottom)).toBeGreaterThanOrEqual(2);
        expect(getComputedStyle(glyph).color).toBe(AppearanceFixture.readColor(DefaultTheme.theme, mode, "icon-color"));
        expect(host.scrollWidth).toBe(host.clientWidth);
      });
    }

    it(`lays out the page's state in rem, centred on the panel, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await showAsync(failed("ERR_NAME_NOT_RESOLVED"));
      const host: HTMLElement = find("nol-browser-page-state");
      const glyph: HTMLElement = find(".nol-browser-page-state-glyph");
      const heading: DOMRect = find(".nol-browser-page-state-heading").getBoundingClientRect();
      const detail: HTMLElement = find(".nol-browser-page-state-detail");
      const actions: DOMRect = find(".nol-browser-page-state-actions").getBoundingClientRect();
      const box: DOMRect = host.getBoundingClientRect();
      const mark: DOMRect = glyph.getBoundingClientRect();
      const text: DOMRect = detail.getBoundingClientRect();
      const first: DOMRect = button().getBoundingClientRect();
      const second: DOMRect = button(1).getBoundingClientRect();
      const panel: CSSStyleDeclaration = getComputedStyle(find(".panel"));

      expect([rem(mark.width), rem(mark.height), rem(heading.top - mark.bottom), rem(text.top - heading.bottom), rem(actions.top - text.bottom)]).toEqual([2.5, 2.5, 0.5, 0.5, 0.75]);
      expect([rem(text.width) <= 28, rem(second.left - first.right), Math.round(mark.left + mark.width / 2 - (box.left + box.width / 2))]).toEqual([true, 0.5, 0]);
      expect([box.width, box.height, rem(Number.parseFloat(getComputedStyle(host).paddingTop))]).toEqual([640, 400, 2]);
      expect([getComputedStyle(host).backgroundColor, getComputedStyle(glyph).color, getComputedStyle(detail).color]).toEqual([panel.backgroundColor, AppearanceFixture.readColor(DefaultTheme.theme, mode, "icon-color"), panel.color]);
    });
  }
});
