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
import { Announcer } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";

import { PaneToolbarComponent } from "../../../../src/app/components/pane-toolbar/pane-toolbar.component.ts";
import { Downloads } from "../../../../src/app/services/downloads.ts";
import { PaneController } from "../../../../src/app/services/pane-controller.ts";
import { DownloadValues } from "../../../fixtures/download-values.fixture.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [PaneToolbarComponent],
  template: `<div [style.width.px]="width()"><nol-browser-toolbar [controller]="controller" [downloads]="downloads()" [viewId]="viewId()" (downloadPageOpened)="pages.push($event)" (addressEdited)="edits = edits + 1" /></div>`
})
class HostComponent {
  public readonly width: WritableSignal<number> = signal(640);
  public readonly downloads: WritableSignal<Downloads | null> = signal(null);
  public readonly viewId: WritableSignal<string | null> = signal("view-1");
  public readonly controller: PaneController = new PaneController(null);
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

  afterEach(() => {
    vi.restoreAllMocks();
    fixture.destroy();
    AppearanceFixture.reset();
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
