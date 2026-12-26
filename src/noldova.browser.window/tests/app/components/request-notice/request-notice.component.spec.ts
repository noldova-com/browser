/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { AnnouncementPoliteness, Announcer, DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RequestNoticeComponent } from "../../../../src/app/components/request-notice/request-notice.component.ts";
import { AddressRefusal } from "../../../../src/app/enums/address-refusal.ts";
import { RefusedRequest } from "../../../../src/app/enums/refused-request.ts";
import { ViewFilesEvent } from "../../../../src/app/models/view-files-event.ts";
import { ViewRequestRefusalEvent } from "../../../../src/app/models/view-request-refusal-event.ts";
import { ViewStateEvent } from "../../../../src/app/models/view-state-event.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { Resources } from "../../../../src/resources.ts";
import { FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";
import { ZoomFixture } from "../../../fixtures/zoom.fixture.ts";

@Component({
  imports: [RequestNoticeComponent],
  template: `<div class="frame" style="width: 640px"><nol-browser-request-notice [controller]="controller()" [browserName]="browserName()" [isHeld]="isHeld()" [isAgents]="isAgents()" [isBrowserApp]="isBrowserApp()" (focusLeaving)="leaves = leaves + 1"
    (externalOpened)="links.push($event)" (pdfAsked)="asks = asks + 1" (siteAllowed)="sites.push($event)" /></div>
    <div class="probe" style="background: var(--nol-raised); border: 1px solid var(--nol-card-border); color: var(--nol-warning)"></div>`
})
class HostComponent {
  public readonly controller: WritableSignal<PaneController> = signal(new PaneController(null));
  public readonly browserName: WritableSignal<string | null> = signal("Fixture App's browser");
  public readonly isHeld: WritableSignal<boolean> = signal(false);
  public readonly isAgents: WritableSignal<boolean> = signal(false);
  public readonly isBrowserApp: WritableSignal<boolean> = signal(false);
  public readonly links: string[] = [];
  public readonly sites: string[] = [];
  public leaves: number = 0;
  public asks: number = 0;
}

describe("RequestNoticeComponent", () => {
  let fixture: ComponentFixture<HostComponent>;
  let element: HTMLElement;
  let view: FakeWebView;
  let said: [string, AnnouncementPoliteness][];

  function shown(): [string | undefined, string | undefined, (string | undefined)[]] {
    return [
      element.querySelector(".nol-browser-request-notice-glyph")?.textContent?.trim(),
      element.querySelector(".nol-browser-request-notice-message")?.textContent?.trim(),
      [...element.querySelectorAll("button:not(.nol-browser-request-notice-close)")].map(t => t.textContent?.trim())
    ];
  }

  function find(selector: string): HTMLElement {
    const found: HTMLElement | null = element.querySelector<HTMLElement>(selector);
    if (found === null)
      throw new Error(`The notice has no ${selector}.`);
    return found;
  }

  function rem(pixels: number): number {
    return Math.round(pixels / Number.parseFloat(getComputedStyle(document.documentElement).fontSize) * 10000) / 10000;
  }

  async function loadAsync(): Promise<void> {
    view.emit(new ViewStateEvent("https://docs.example.com/pricing", "Plans", true, false, false));
    view.emit(new ViewStateEvent("https://docs.example.com/pricing", "Plans", false, false, false));
    await fixture.whenStable();
  }

  // The pane's own refusal comes from the window part, never from a view's event.
  async function refuseAsync(request: RefusedRequest): Promise<void> {
    if (request === RefusedRequest.PopupSite)
      fixture.componentInstance.controller().refuseRequest(request, "http://192.168.1.20");
    else if (Resources.settingRequests.includes(request))
      fixture.componentInstance.controller().refuseRequest(request);
    else
      view.emit(new ViewRequestRefusalEvent(request, "https://one.example"));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    said = [];
    AppearanceFixture.apply();
    const announcer: Announcer = TestBed.inject(Announcer);
    const announce = announcer.announce.bind(announcer);
    vi.spyOn(announcer, "announce").mockImplementation((message, politeness, options) => {
      said.push([message, politeness]);
      announce(message, politeness, options);
    });
    view = new FakeWebViews().open("workspace-1");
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
      fixture.destroy();
    }
    finally {
      AppearanceFixture.reset();
      await Promise.all([ForcedColorsFixture.resetAsync(), ZoomFixture.resetAsync()]);
    }
  });

  it("shows nothing and says nothing while no notice stands", () => {
    expect([element.querySelector("nol-browser-request-notice")?.childElementCount, said]).toEqual([0, []]);
  });

  it("names each refused request with its glyph, as the app's browser doesn't have it, and offers the page in the system's browser", async () => {
    const notices: [string | undefined, string | undefined][] = [];
    await loadAsync();
    for (const request of Object.values(RefusedRequest).filter(t => t !== RefusedRequest.PopupSite)) {
      await refuseAsync(request);
      const [glyph, message, buttons] = shown();
      expect(buttons).toEqual(Resources.settingRequests.includes(request) ? [] : ["Open in external browser"]);
      notices.push([glyph, message]);
    }

    expect(notices).toEqual([
      ["download", "This page can't download files here."],
      ["tab", "This page asked for a new window, and Fixture App's browser didn't open it."],
      ["location_off", "This page asked for something it can't use here."],
      ["upload_file", "This page didn't get the file. Only you can add files, and not while an agent uses this tab."],
      ["folder_off", "You can't drop a folder on a page yet. Use the page's own button to choose it."],
      ["folder_off", "This page didn't get the folder. The part that asked for it doesn't say which website it belongs to."],
      ["key_off", "Sign-in dialogs aren't available in Fixture App's browser yet."],
      ["gpp_bad", "This page's certificate wasn't accepted, so Fixture App's browser didn't open it."],
      ["web_asset_off", "Pages shown inside other pages aren't available in Fixture App's browser yet."],
      ["block", "Settings didn't add this site to Allow pop-ups, so Fixture App's browser still blocks its pop-ups."],
      ["shield", "Settings didn't save whether ads are blocked on this site, so nothing changed."],
      ["shield", "Settings didn't save whether cross-site tracking is stopped on this site, so nothing changed."],
      ["shield", "Your choice for this site wasn't saved, so nothing changed."],
      ["videocam_off", "This computer's privacy settings don't let this app use the camera or microphone. You can change that there."]
    ]);
    await refuseAsync(RefusedRequest.Download);
    find("button").click();
    expect(fixture.componentInstance.links).toEqual(["https://docs.example.com/pricing"]);
  });

  it("names the site a pop-up was closed for, and offers to allow it", async () => {
    await loadAsync();
    fixture.componentInstance.controller().refuseRequest(RefusedRequest.PopupSite, "https://sso.company.example");
    await fixture.whenStable();
    const notice = shown();

    find("button").click();

    expect(notice).toEqual(["block",
      "A pop-up was closed because it went to https://sso.company.example. This workspace doesn't allow that site yet. Allow it, then open the pop-up again.", ["Allow"]]);
    expect(said.at(-1)).toEqual([notice[1], AnnouncementPoliteness.Polite]);
    expect([fixture.componentInstance.sites, fixture.componentInstance.links]).toEqual([["https://sso.company.example"], []]);
  });

  it.each(["http://192.168.1.20", "http://localhost:3000", "http://169.254.169.254"])("offers nothing for a pop-up closed for %s, which Allow can't add", async origin => {
    await loadAsync();
    fixture.componentInstance.controller().refuseRequest(RefusedRequest.PopupSite, origin);
    await fixture.whenStable();

    expect(shown()).toEqual(["block", `A pop-up was closed because it went to ${origin}. Fixture App's browser doesn't open that address.`, []]);
  });

  it("names no workspace for a closed pop-up in an app that is a browser itself, and says why a page can't open a local address there", async () => {
    fixture.componentInstance.isBrowserApp.set(true);
    await loadAsync();
    fixture.componentInstance.browserName.set("Fixture Browser");
    const notices: ReturnType<typeof shown>[] = [];
    for (const origin of ["https://sso.company.example", "http://192.168.1.20", "http://169.254.169.254", "null"]) {
      fixture.componentInstance.controller().refuseRequest(RefusedRequest.PopupSite, origin);
      await fixture.whenStable();
      notices.push(shown());
    }

    expect(notices).toEqual([
      ["block", "A pop-up was closed because it went to https://sso.company.example. This tab doesn't allow that site yet. Allow it, then open the pop-up again.", ["Allow"]],
      ["block", "A pop-up was closed because it went to http://192.168.1.20. It is on this computer or its network, so a page can't open it.", []],
      ["block", "A pop-up was closed because it went to http://169.254.169.254. Fixture Browser never opens this address.", []],
      ["block", "A pop-up was closed because it went to a page Fixture Browser doesn't open.", []]
    ]);
  });

  it("offers a new window that didn't open at its own address in the system's browser, not at the page that asked for it", async () => {
    await loadAsync();
    fixture.componentInstance.controller().refuseRequest(RefusedRequest.NewWindow, "https://status.example.com/");
    await fixture.whenStable();

    find("button").click();

    expect([shown()[1], fixture.componentInstance.links])
      .toEqual(["This page asked for a new window, and Fixture App's browser didn't open it.", ["https://status.example.com/"]]);
  });

  it("names the browser the person is in while the app's name is unknown, and the app once it is known", async () => {
    fixture.componentInstance.browserName.set(null);
    await refuseAsync(RefusedRequest.Authentication);

    expect(shown()[1]).toBe("Sign-in dialogs aren't available in this browser yet.");
    fixture.componentInstance.browserName.set("Fixture App's browser");
    await fixture.whenStable();
    expect(shown()[1]).toBe("Sign-in dialogs aren't available in Fixture App's browser yet.");
  });

  it("says how to download in a tab an agent acted in, and nothing else of the tab's other refusals", async () => {
    fixture.componentInstance.isHeld.set(true);
    await refuseAsync(RefusedRequest.Download);
    const download: string | undefined = shown()[1];
    await refuseAsync(RefusedRequest.Certificate);

    expect([download, shown()[1]]).toEqual(["Take over the tab to download here.", "This page's certificate wasn't accepted, so Fixture App's browser didn't open it."]);
  });

  it("starts every refused request's notice with a capital while the app's name is unknown", async () => {
    const starts: string[] = [];
    fixture.componentInstance.browserName.set(null);
    await loadAsync();
    for (const request of Object.values(RefusedRequest)) {
      await refuseAsync(request);
      starts.push(shown()[1]?.charAt(0) ?? "");
    }

    expect([starts.length, starts.filter(t => !/^[A-Z]/.test(t))]).toEqual([Object.values(RefusedRequest).length, []]);
    await refuseAsync(RefusedRequest.PopupSite);
    expect(shown()[1]).toBe("A pop-up was closed because it went to http://192.168.1.20. This browser doesn't open that address.");
  });

  it("shows no notice for a blocked pop-up, which the address bar offers, and keeps a refused request's notice beside it", async () => {
    await loadAsync();
    fixture.componentInstance.controller().offerPopup("https://ads.example.com/", null);
    await fixture.whenStable();
    const alone: ReturnType<typeof shown> = shown();
    await refuseAsync(RefusedRequest.Download);
    fixture.componentInstance.controller().offerPopup("https://more-ads.example.com/", null);
    await fixture.whenStable();

    expect([alone, shown()[1]]).toEqual([[undefined, undefined, []], "This page can't download files here."]);
  });

  it("says why the pane didn't go to an address, each reason in its own words, with no action, in place of a refused request", async () => {
    const controller: PaneController = fixture.componentInstance.controller();
    await refuseAsync(RefusedRequest.Download);
    const texts: (string | undefined)[] = [];
    for (const reason of Object.values(AddressRefusal)) {
      controller.refuseAddress(reason, "http://192.168.1.20");
      await fixture.whenStable();
      const [glyph, message, buttons] = shown();
      expect([glyph, buttons]).toEqual(["error", []]);
      texts.push(message);
    }

    expect(texts).toEqual([
      "Type a web address, such as example.com.",
      "Fixture App's browser opens only addresses that start with http: or https:.",
      "This address is too long to open.",
      "Fixture App's browser doesn't open addresses with a user name or password.",
      "Fixture App's browser opens an address on this computer or its network only once Settings names its site, under Sites on this computer or network.",
      "Fixture App's browser never opens this address.",
      "http://192.168.1.20 is on this computer or its network, so a page can't open it. Type its address to open it.",
      "Fixture App's browser couldn't open this address. Try again.",
      "Browser couldn’t open the link from another program.",
      "Fixture App's browser couldn't start the search. Try again.",
      "This text is too long to search for."
    ]);
    expect([controller.status.refusedRequest, said.at(-1)]).toEqual([null, ["This text is too long to search for.", AnnouncementPoliteness.Polite]]);
  });

  it("says that the page is a PDF while an agent keeps it hidden, offers to show it once the agent is done, and goes with the next page", async () => {
    const pdf = (isLoading: boolean, isPdfHidden: boolean): ViewStateEvent => new ViewStateEvent("https://docs.example.com/plan.pdf", "", isLoading, false, false, isPdfHidden);
    fixture.componentInstance.isAgents.set(true);
    view.emit(pdf(true, true));
    await fixture.whenStable();
    const loading: ReturnType<typeof shown> = shown();
    view.emit(pdf(false, true));
    await fixture.whenStable();
    const waiting: ReturnType<typeof shown> = shown();
    fixture.componentInstance.isAgents.set(false);
    await fixture.whenStable();
    const ready: ReturnType<typeof shown> = shown();
    find("button").click();
    view.emit(pdf(false, false));
    await fixture.whenStable();

    expect([loading, waiting, ready, shown()]).toEqual([
      [undefined, undefined, []],
      ["picture_as_pdf", "This page is a PDF. You can see it once the agent stops using this tab.", []],
      ["picture_as_pdf", "This page is a PDF.", ["Show it"]],
      [undefined, undefined, []]
    ]);
    expect([fixture.componentInstance.asks, fixture.componentInstance.links]).toEqual([1, []]);
  });

  it("shows a refused request before the PDF's line", async () => {
    view.emit(new ViewStateEvent("https://docs.example.com/plan.pdf", "", true, false, false));
    view.emit(new ViewStateEvent("https://docs.example.com/plan.pdf", "", false, false, false, true));
    await refuseAsync(RefusedRequest.Download);

    expect(shown()[1]).toBe("This page can't download files here.");
  });

  it("goes with the tab's next load, and tells the page only while it holds the focus", async () => {
    await refuseAsync(RefusedRequest.Download);
    await fixture.componentInstance.controller().navigateAsync("https://two.example/");
    await fixture.whenStable();

    expect([shown(), fixture.componentInstance.leaves]).toEqual([[undefined, undefined, []], 0]);
  });

  it("announces each new notice politely, once, without taking focus", async () => {
    const before = document.activeElement;

    await refuseAsync(RefusedRequest.Download);
    await refuseAsync(RefusedRequest.Download);
    await refuseAsync(RefusedRequest.Certificate);

    expect(said).toEqual([
      ["This page can't download files here.", AnnouncementPoliteness.Polite],
      ["This page's certificate wasn't accepted, so Fixture App's browser didn't open it.", AnnouncementPoliteness.Polite]
    ]);
    expect(document.activeElement).toBe(before);
  });

  it("doesn't announce its notice again when the page's status changes but the notice's text doesn't", async () => {
    await loadAsync();
    await refuseAsync(RefusedRequest.Download);
    view.emit(new ViewStateEvent("https://docs.example.com/pricing", "Plans and prices", false, false, false));
    view.emit(new ViewStateEvent("https://docs.example.com/pricing", "Plans and prices", false, true, false));
    await fixture.whenStable();

    expect([shown()[1], said]).toEqual([
      "This page can't download files here.",
      [["This page can't download files here.", AnnouncementPoliteness.Polite]]
    ]);
  });

  it("follows the controller it is given, and leaves the one before", async () => {
    const previous = fixture.componentInstance.controller();
    await refuseAsync(RefusedRequest.Download);
    const next = new FakeWebViews().open("workspace-1");
    fixture.componentInstance.controller.set(new PaneController(next));
    await fixture.whenStable();

    expect(shown()).toEqual([undefined, undefined, []]);
    view.emit(new ViewRequestRefusalEvent(RefusedRequest.NewWindow, "https://one.example"));
    next.emit(new ViewRequestRefusalEvent(RefusedRequest.NestedView, "https://two.example"));
    await fixture.whenStable();

    expect([shown()[1], previous.status.refusedRequest]).toEqual(["Pages shown inside other pages aren't available in Fixture App's browser yet.", RefusedRequest.NewWindow]);
  });

  it("closes a file's and a closed pop-up's line with its own button, and gives no other line one", async () => {
    const lines: [string | null | undefined, string | undefined, number][] = [];
    for (const request of Resources.closableRequests) {
      await refuseAsync(request);
      const close: HTMLElement = find("button.nol-browser-request-notice-close");
      const leaves: number = fixture.componentInstance.leaves;
      close.focus();
      close.click();
      await fixture.whenStable();
      lines.push([close.getAttribute("aria-label"), shown()[1], fixture.componentInstance.leaves - leaves]);
    }
    const others: string[] = [];
    for (const request of Object.values(RefusedRequest).filter(t => !Resources.closableRequests.includes(t))) {
      await refuseAsync(request);
      others.push(...[...element.querySelectorAll(".nol-browser-request-notice-close")].map(() => request));
    }

    expect([lines, others]).toEqual([Resources.closableRequests.map(() => ["Close", undefined, 1]), []]);
    expect([fixture.componentInstance.sites, fixture.componentInstance.links]).toEqual([[], []]);
  });

  it("counts a press only for the notice it was on, when another one took its place before the window drew it", async () => {
    const controller: PaneController = fixture.componentInstance.controller();
    await loadAsync();
    const presses: [string, (() => void)][] = [
      ["https://one.example", () => controller.refuseRequest(RefusedRequest.PopupSite, "https://two.example")],
      ["https://one.example", () => controller.refuseRequest(RefusedRequest.Download)]
    ];
    for (const [origin, replace] of presses) {
      controller.refuseRequest(RefusedRequest.PopupSite, origin);
      await fixture.whenStable();
      const [action, close]: HTMLElement[] = [find("button.nol-browser-request-notice-action"), find("button.nol-browser-request-notice-close")];
      replace();
      const replaced: RefusedRequest | null = controller.status.refusedRequest;
      action?.click();
      close?.click();
      expect(controller.status.refusedRequest).toBe(replaced);
      await fixture.whenStable();
      expect([action?.isConnected, close?.isConnected]).toEqual([false, false]);
    }

    expect([fixture.componentInstance.sites, fixture.componentInstance.links]).toEqual([[], []]);
  });

  it("opens only the address the notice stood for as the press began, when the page changes its own without a load", async () => {
    const controller: PaneController = fixture.componentInstance.controller();
    await loadAsync();
    controller.refuseRequest(RefusedRequest.Download);
    await fixture.whenStable();
    const first: HTMLElement = find("button.nol-browser-request-notice-action");
    view.emit(new ViewStateEvent("https://docs.example.com/pricing", "Plans and prices", false, false, false));
    await fixture.whenStable();
    const isKept: boolean = find("button.nol-browser-request-notice-action") === first;
    view.emit(new ViewStateEvent("https://docs.example.com/plans", "Plans and prices", false, false, false));
    first.click();
    await fixture.whenStable();
    first.click();
    const before: string[] = [...fixture.componentInstance.links];
    find("button.nol-browser-request-notice-action").click();

    expect([isKept, first.isConnected, before, fixture.componentInstance.links]).toEqual([true, false, [], ["https://docs.example.com/plans"]]);
  });

  it("gives a new notice buttons of its own and lets the focus go, and keeps both through a change of the page's title", async () => {
    const controller: PaneController = fixture.componentInstance.controller();
    await loadAsync();
    controller.refuseRequest(RefusedRequest.PopupSite, "https://one.example");
    await fixture.whenStable();
    const first: HTMLElement = find("button.nol-browser-request-notice-action");
    first.focus();
    view.emit(new ViewStateEvent("https://docs.example.com/pricing", "Plans and prices", false, false, false));
    await fixture.whenStable();
    const kept: [boolean, number] = [document.activeElement === find("button.nol-browser-request-notice-action"), fixture.componentInstance.leaves];
    controller.refuseRequest(RefusedRequest.PopupSite, "https://two.example");
    await fixture.whenStable();
    const second: HTMLElement = find("button.nol-browser-request-notice-action");
    second.click();

    expect([kept, first.isConnected, second === first, fixture.componentInstance.leaves, fixture.componentInstance.sites]).toEqual([[true, 0], false, false, 1, ["https://two.example"]]);
  });

  it("gives a closed pop-up's line the same height with Allow and without it, on one row", async () => {
    find(".frame").style.width = `${AppearanceFixture.toPixels(80)}px`;
    await loadAsync();
    const heights: number[] = [];
    for (const origin of ["https://sso.company.example", "http://192.168.1.20"]) {
      fixture.componentInstance.controller().refuseRequest(RefusedRequest.PopupSite, origin);
      await fixture.whenStable();
      const bar: DOMRect = find(".nol-browser-request-notice-bar").getBoundingClientRect();
      const close: DOMRect = find("button.nol-browser-request-notice-close").getBoundingClientRect();
      heights.push(rem(bar.height));
      expect([Math.round(close.top - bar.top) === Math.round(bar.bottom - close.bottom), rem(bar.right - close.right)]).toEqual([true, 0.8125]);
    }

    expect([heights[1], shown()[2]]).toEqual([heights[0], []]);
  });

  it("closes the line about an address a page asked for, shows it again for the next one, and gives a typed address's line no button", async () => {
    const controller: PaneController = fixture.componentInstance.controller();
    const lines: [string | undefined, number][] = [];
    for (let time = 0; time < 2; time++) {
      controller.refuseAddress(AddressRefusal.LocalFromPage, "http://192.168.1.20");
      await fixture.whenStable();
      const line: string | undefined = shown()[1];
      const leaves: number = fixture.componentInstance.leaves;
      const close: HTMLElement = find("button.nol-browser-request-notice-close");
      close.focus();
      close.click();
      await fixture.whenStable();
      lines.push([line, fixture.componentInstance.leaves - leaves]);
      expect([shown()[1], controller.status.refusedAddress]).toEqual([undefined, null]);
    }
    controller.refuseAddress(AddressRefusal.Credentials);
    await fixture.whenStable();

    const line: string = "http://192.168.1.20 is on this computer or its network, so a page can't open it. Type its address to open it.";
    expect(lines).toEqual([[line, 1], [line, 1]]);
    expect([element.querySelectorAll(".nol-browser-request-notice-message").length, element.querySelectorAll(".nol-browser-request-notice-close").length]).toEqual([1, 0]);
  });

  it("takes a file's line away once its page got a file, keeps another tab's line, and tells the page when the button had the focus", async () => {
    const other = new FakeWebViews().open("workspace-1");
    const next: PaneController = new PaneController(other);
    other.emit(new ViewRequestRefusalEvent(RefusedRequest.DroppedFolder, "https://two.example"));
    const lines: [string | undefined, number][] = [];
    for (const request of Resources.fileRequests) {
      await refuseAsync(request);
      const leaves: number = fixture.componentInstance.leaves;
      find("button.nol-browser-request-notice-close").focus();
      view.emit(new ViewFilesEvent());
      await fixture.whenStable();
      lines.push([shown()[1], fixture.componentInstance.leaves - leaves]);
    }
    await refuseAsync(RefusedRequest.Download);
    view.emit(new ViewFilesEvent());
    await fixture.whenStable();
    const download: string | undefined = shown()[1];
    fixture.componentInstance.controller.set(next);
    await fixture.whenStable();

    expect(lines).toEqual(Resources.fileRequests.map(() => [undefined, 1]));
    expect([download, shown()[1]]).toEqual(["This page can't download files here.", "You can't drop a folder on a page yet. Use the page's own button to choose it."]);
  });

  it("shows a file's line again when the page is refused one after the person closed it", async () => {
    await refuseAsync(RefusedRequest.DroppedFolder);
    find("button.nol-browser-request-notice-close").click();
    await fixture.whenStable();
    await refuseAsync(RefusedRequest.DroppedFolder);

    expect(shown()[1]).toBe("You can't drop a folder on a page yet. Use the page's own button to choose it.");
  });

  it("takes the refused file's line away once no agent uses the tab, and keeps a dropped folder's and another tab's", async () => {
    const lines: (string | undefined)[] = [];
    for (const request of [RefusedRequest.FileChooser, RefusedRequest.DroppedFolder]) {
      fixture.componentInstance.isHeld.set(true);
      await refuseAsync(request);
      fixture.componentInstance.isHeld.set(false);
      await fixture.whenStable();
      lines.push(shown()[1]);
    }
    fixture.componentInstance.isHeld.set(true);
    await fixture.whenStable();
    const next = new PaneController(new FakeWebViews().open("workspace-1"));
    next.refuseRequest(RefusedRequest.FileChooser);
    fixture.componentInstance.controller.set(next);
    fixture.componentInstance.isHeld.set(false);
    await fixture.whenStable();

    expect([...lines, shown()[1]]).toEqual([
      undefined,
      "You can't drop a folder on a page yet. Use the page's own button to choose it.",
      "This page didn't get the file. Only you can add files, and not while an agent uses this tab."
    ]);
  });

  for (const zoom of [1, 2]) {
    it(`fits the pane's smallest width, 10rem${zoom === 2 ? ", at 200% zoom" : ""}: the glyph beside the message, the action whole under it at 24 pixels or more, and nothing scrolls sideways`, async () => {
      const ratio: number = devicePixelRatio;
      await ZoomFixture.zoomAsync(zoom);
      await vi.waitFor(() => expect(devicePixelRatio).toBe(ratio * zoom));
      find(".frame").style.width = `${AppearanceFixture.toPixels(10)}px`;
      await loadAsync();
      await refuseAsync(RefusedRequest.Authentication);
      const frame: DOMRect = find(".frame").getBoundingClientRect();
      const bar: HTMLElement = find(".nol-browser-request-notice-bar");
      const box: DOMRect = bar.getBoundingClientRect();
      const glyph: DOMRect = find(".nol-browser-request-notice-glyph").getBoundingClientRect();
      const message: DOMRect = find(".nol-browser-request-notice-message").getBoundingClientRect();
      const action: DOMRect = find(".nol-browser-request-notice-action").getBoundingClientRect();

      expect([
        bar.scrollWidth <= bar.clientWidth && box.left >= frame.left && box.right <= frame.right + 0.5,
        action.left >= box.left - 0.5 && action.right <= box.right + 0.5 && action.width >= 24 && action.height >= 24,
        action.top >= message.bottom - 0.5,
        glyph.right <= message.left && glyph.top < message.bottom && glyph.bottom > message.top
      ]).toEqual([true, true, true, true]);
    });
  }

  it("keeps the notice under forced colours: its place and insets, an edge all round and its glyph and message in the system's text colour", async () => {
    await loadAsync();
    await refuseAsync(RefusedRequest.Download);
    await ForcedColorsFixture.activateAsync();
    const frame: DOMRect = find(".frame").getBoundingClientRect();
    const bar: HTMLElement = find(".nol-browser-request-notice-bar");
    const box: DOMRect = bar.getBoundingClientRect();
    const mark: DOMRect = find(".nol-browser-request-notice-glyph").getBoundingClientRect();
    const action: DOMRect = find("button").getBoundingClientRect();
    const style: CSSStyleDeclaration = getComputedStyle(bar);
    const text: string = ForcedColorsFixture.resolve("CanvasText");

    expect([rem(box.left - frame.left), rem(frame.right - box.right), rem(mark.left - box.left), rem(box.right - action.right)]).toEqual([0.25, 0.25, 0.8125, 0.8125]);
    expect([style.borderTopStyle, style.borderRightStyle, style.borderBottomStyle, style.borderLeftStyle, Number.parseFloat(style.borderLeftWidth)])
      .toEqual(["solid", "solid", "solid", "solid", 1]);
    expect([style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor, getComputedStyle(find(".nol-browser-request-notice-glyph")).color,
      getComputedStyle(find(".nol-browser-request-notice-message")).color]).toEqual([text, text, text, text, text, text]);
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    it(`lays out the notice in rem, on the raised surface with its glyph in the warning colour, in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await loadAsync();
      await refuseAsync(RefusedRequest.Download);
      const frame: DOMRect = find(".frame").getBoundingClientRect();
      const bar: HTMLElement = find(".nol-browser-request-notice-bar");
      const box: DOMRect = bar.getBoundingClientRect();
      const glyph: HTMLElement = find(".nol-browser-request-notice-glyph");
      const mark: DOMRect = glyph.getBoundingClientRect();
      const message: DOMRect = find(".nol-browser-request-notice-message").getBoundingClientRect();
      const action: DOMRect = find("button").getBoundingClientRect();
      const style: CSSStyleDeclaration = getComputedStyle(bar);
      const probe: CSSStyleDeclaration = getComputedStyle(find(".probe"));

      expect([rem(box.left - frame.left), rem(frame.right - box.right), rem(mark.left - box.left), rem(box.right - action.right)]).toEqual([0.25, 0.25, 0.8125, 0.8125]);
      expect([rem(message.left - mark.right), rem(Number.parseFloat(style.paddingTop)), rem(Number.parseFloat(style.marginBottom)), Math.round(action.top - box.top) === Math.round(box.bottom - action.bottom)])
        .toEqual([0.5, 0.375, 0.25, true]);
      expect([style.backgroundColor, style.borderTopColor, getComputedStyle(glyph).color]).toEqual([probe.backgroundColor, probe.borderTopColor, probe.color]);
    });
  }
});
