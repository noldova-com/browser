/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type Signal, type WritableSignal, signal, viewChild } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WebViewDownloadFailure, WebViewDownloadState } from "@noldova/desktop.protocol";
import { WebViewDismissal } from "@noldova/desktop.window";
import { Announcer, DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PaneToolbarComponent } from "../../../../src/app/components/pane-toolbar/pane-toolbar.component.ts";
import { Downloads } from "../../../../src/app/services/downloads.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { ContrastFixture } from "../../../fixtures/contrast.fixture.ts";
import { DownloadValues } from "../../../fixtures/download-values.fixture.ts";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture.ts";
import { type FakeWebView, FakeWebViews } from "../../../fixtures/fake-web-views.fixture.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { MotionFixture } from "../../../fixtures/motion.fixture.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [PaneToolbarComponent],
  template: `<div [style.width.px]="width()"><nol-browser-toolbar [controller]="controller()" [downloads]="downloads()" [viewId]="viewId()" (downloadPageOpened)="pages.push($event)" (addressEdited)="edits = edits + 1" /></div>`
})
class HostComponent {
  public readonly width: WritableSignal<number> = signal(640);
  public readonly downloads: WritableSignal<Downloads | null> = signal(null);
  public readonly viewId: WritableSignal<string | null> = signal("view-1");
  public readonly controller: WritableSignal<PaneController> = signal(new PaneController(null));
  public readonly pages: string[] = [];
  public edits: number = 0;
  public readonly toolbar: Signal<PaneToolbarComponent> = viewChild.required(PaneToolbarComponent);
}

describe("PaneToolbarComponent's downloads", () => {
  let context: WindowContext;
  let fixture: ComponentFixture<HostComponent>;
  let element: HTMLElement;
  let said: string[];

  async function raiseAsync(...raised: readonly Parameters<WindowContext["webViews"]["raiseDownload"]>[0][]): Promise<void> {
    for (const download of raised)
      context.webViews.raiseDownload(download);
    await fixture.whenStable();
  }

  function trigger(): HTMLButtonElement | null {
    return element.querySelector<HTMLButtonElement>(".nol-browser-toolbar-downloads button");
  }

  function bar(): HTMLElement {
    const found: HTMLElement | null = element.querySelector<HTMLElement>(".nol-browser-toolbar-downloads .nol-progress-bar");
    if (Object.isNull(found))
      throw new MissingPartError("the download's bar");
    return found;
  }

  function list(): HTMLElement | null {
    return document.querySelector<HTMLElement>("nol-browser-downloads");
  }

  beforeEach(async () => {
    said = [];
    context = new WindowContext();
    AppearanceFixture.apply();
    vi.spyOn(TestBed.inject(Announcer), "announce").mockImplementation(t => void said.push(t));
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.downloads.set(new Downloads(context, () => DownloadValues.page, () => undefined));
    fixture.autoDetectChanges();
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    fixture.destroy();
    AppearanceFixture.reset();
    await EmulatedMediaFixture.resetAsync();
  });

  it("shows the button with the first download, with how far it is, also in a narrow pane, and says each change once", async () => {
    const before: HTMLButtonElement | null = trigger();
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Progressing));
    const running: string | null | undefined = element.querySelector(".nol-browser-toolbar-downloads nol-progress")?.getAttribute("aria-valuenow");
    fixture.componentInstance.width.set(200);
    await vi.waitFor(() => expect(element.querySelector(".nol-browser-toolbar-narrow")).not.toBeNull());
    const narrow: boolean = (trigger()?.getBoundingClientRect().width ?? 0) > 0;
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed));

    expect([before, running, narrow, element.querySelector(".nol-browser-toolbar-downloads nol-progress"), list(), said])
      .toEqual([null, "0.25", true, null, null, ["Downloading report.pdf.", "Downloaded report.pdf."]]);
  });

  it("keeps the download's bar at 3:1 against the toolbar in Light and Dark, and in a system color under forced colors", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Progressing));
    const row: HTMLElement = bar().closest<HTMLElement>(".nol-browser-toolbar-row") ?? element;
    const ratios: number[] = [ThemeMode.Light, ThemeMode.Dark].map(t => {
      AppearanceFixture.apply(DefaultTheme.theme, t);
      return ContrastFixture.ofFills(bar(), row);
    });
    await ForcedColorsFixture.activateAsync();

    expect([ratios.filter(t => t < 3), getComputedStyle(bar()).backgroundColor]).toEqual([[], ForcedColorsFixture.resolve("Highlight")]);
  });

  it("stops the movement of the download's bar, the toolbar's only animation, when reduced motion is preferred", async () => {
    await raiseAsync(DownloadValues.sized(WebViewDownloadState.Progressing, 1, 0));
    const moving: number = element.getAnimations({ subtree: true }).length;
    await MotionFixture.reduceAsync();
    await fixture.whenStable();

    expect([moving > 0, element.getAnimations({ subtree: true }), getComputedStyle(bar()).animationName]).toEqual([true, [], "none"]);
  });

  it("opens the list below the button, and closes it from the list", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed));

    trigger()?.click();
    await fixture.whenStable();
    const opened: boolean = (list()?.getBoundingClientRect().top ?? 0) >= (trigger()?.getBoundingClientRect().bottom ?? Number.POSITIVE_INFINITY);
    list()?.querySelector<HTMLButtonElement>(".close")?.click();
    await fixture.whenStable();

    expect([opened, list()]).toEqual([true, null]);
  });

  it("opens the list for a download its own page asks about, once, and not for another tab's", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting, "other", "other.zip", "view-2"));
    const forOther: HTMLElement | null = list();
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting, "own"));
    const forOwn: boolean = !Object.isNull(list());
    list()?.querySelector<HTMLButtonElement>(".close")?.click();
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting, "own"));

    expect([forOther, forOwn, list()]).toEqual([null, true, null]);
  });

  it("leaves the focus where the person is as a download's question opens the list", async () => {
    const field: HTMLInputElement | null = element.querySelector("input");
    field?.focus();

    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting));

    expect([list() !== null, document.activeElement === field && field !== null]).toEqual([true, true]);
  });

  for (const reason of [WebViewDismissal.Click, WebViewDismissal.Escape])
    it(`closes the list on the person's ${reason} in the page, also after the page navigated under it, and waits for none while it is closed`, async () => {
      const view: FakeWebView = new FakeWebViews().open("workspace-1");
      fixture.componentInstance.controller.set(new PaneController(view));
      await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed));
      const before: number = view.dismissalWatches;
      trigger()?.click();
      await fixture.whenStable();

      view.raiseDismissal(WebViewDismissal.Navigation);
      await fixture.whenStable();
      const stays: boolean = list() !== null;
      const waits: number = view.dismissalWatches;
      view.raiseDismissal(reason);
      await fixture.whenStable();

      expect([before, stays, waits, list(), view.dismissalWatches]).toEqual([0, true, 1, null, 0]);
    });

  it("stops waiting for the page once the list closes another way", async () => {
    const view: FakeWebView = new FakeWebViews().open("workspace-1");
    fixture.componentInstance.controller.set(new PaneController(view));
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed));
    trigger()?.click();
    await fixture.whenStable();
    const waits: number = view.dismissalWatches;

    list()?.querySelector<HTMLButtonElement>(".close")?.click();
    await fixture.whenStable();

    expect([waits, view.dismissalWatches]).toEqual([1, 0]);
  });

  it("closes the list as it opens a failed download's page again", async () => {
    await raiseAsync(DownloadValues.failed(WebViewDownloadFailure.Stopped));
    trigger()?.click();
    await fixture.whenStable();

    list()?.querySelector<HTMLButtonElement>(".actions button")?.click();
    await fixture.whenStable();

    expect([fixture.componentInstance.pages, list()]).toEqual([[DownloadValues.page], null]);
  });

  it("shows nothing without the window's downloads or a view, and tells when the person types in the address field", async () => {
    fixture.componentInstance.viewId.set(null);
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting));
    const opened: HTMLElement | null = list();
    fixture.componentInstance.downloads.set(null);
    await fixture.whenStable();
    fixture.componentInstance.toolbar().focusAddress();
    await userEvent.keyboard("a");

    expect([opened, trigger(), fixture.componentInstance.edits]).toEqual([null, null, 1]);
  });
});
