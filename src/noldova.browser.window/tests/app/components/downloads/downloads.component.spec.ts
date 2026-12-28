/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ErrorHandler } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WebViewDownloadFailure, WebViewDownloadState } from "@noldova/desktop.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { type MockInstance, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DownloadsComponent } from "../../../../src/app/components/downloads/downloads.component.ts";
import { Downloads } from "../../../../src/app/services/downloads.ts";
import { DownloadValues } from "../../../fixtures/download-values.fixture.ts";
import { IconColorFixture } from "../../../fixtures/icon-color.fixture.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

describe("DownloadsComponent", () => {
  let context: WindowContext;
  let downloads: Downloads;
  let fixture: ComponentFixture<DownloadsComponent>;
  let element: HTMLElement;
  let calls: string[];
  let errors: unknown[];

  const answer = (name: string) => (id: string): Promise<boolean> => {
    calls.push(`${name} ${id}`);
    return Promise.resolve(true);
  };

  function labels(): readonly (string | null)[] {
    return [...element.querySelectorAll(".actions button")].map(t => t.getAttribute("aria-label"));
  }

  function press(label: string): void {
    [...element.querySelectorAll<HTMLButtonElement>("button")].find(t => (t.getAttribute("aria-label") ?? t.textContent?.trim()) === label)?.click();
  }

  async function raiseAsync(...raised: readonly Parameters<WindowContext["webViews"]["raiseDownload"]>[0][]): Promise<void> {
    for (const download of raised)
      context.webViews.raiseDownload(download);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    calls = [];
    errors = [];
    context = new WindowContext();
    context.webViews.answer("allowDownloadAsync", answer("allow"));
    context.webViews.answer("pauseDownloadAsync", answer("pause"));
    context.webViews.answer("resumeDownloadAsync", answer("resume"));
    context.webViews.answer("cancelDownloadAsync", answer("cancel"));
    context.webViews.answer("openDownloadAsync", answer("open"));
    context.webViews.answer("showDownloadAsync", answer("show"));
    context.webViews.answer("removeDownloadAsync", answer("remove"));
    downloads = new Downloads(context, () => DownloadValues.page, () => undefined);
    AppearanceFixture.apply();
    TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: { handleError: (error: unknown) => errors.push(error) } }] });
    fixture = TestBed.createComponent(DownloadsComponent);
    fixture.componentRef.setInput("label", "Downloads");
    fixture.componentRef.setInput("downloads", downloads);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    vi.useRealTimers();
    fixture.destroy();
    AppearanceFixture.reset();
    expect(errors).toEqual([]);
  });

  it("starts a waiting download only half a second after its row came, so a press meant for the page starts nothing", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting));

    press("Download: report.pdf");
    vi.advanceTimersByTime(499);
    press("Download: report.pdf");
    const early: readonly string[] = [...calls];
    vi.advanceTimersByTime(1);
    press("Download: report.pdf");
    press("Cancel: report.pdf");

    expect([early, calls, element.querySelector(".detail")?.textContent]).toEqual([[], ["allow download-1", "cancel download-1"], "docs.example.com wants to download this"]);
  });

  it("doesn't hold a waiting download back longer when another one comes", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting));
    vi.advanceTimersByTime(300);
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting, "download-2", "plan.pdf"));

    vi.advanceTimersByTime(200);
    press("Download: report.pdf");
    press("Download: plan.pdf");

    expect(calls).toEqual(["allow download-1"]);
  });

  it("opens a finished file only half a second after a waiting row came, since that row shows the list or moves the others", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed));
    press("Open: report.pdf");
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Waiting, "download-2", "plan.pdf"));

    press("Open: report.pdf");
    vi.advanceTimersByTime(499);
    press("Open: report.pdf");
    const early: readonly string[] = [...calls];
    vi.advanceTimersByTime(1);
    press("Open: report.pdf");

    expect([early, calls]).toEqual([["open download-1"], ["open download-1", "open download-1"]]);
  });

  it("offers for each state what can be done with it", async () => {
    const offered: unknown[] = [];
    for (const download of [DownloadValues.of(WebViewDownloadState.Progressing), DownloadValues.of(WebViewDownloadState.Paused), DownloadValues.unresumable(),
      DownloadValues.of(WebViewDownloadState.Completed), DownloadValues.of(WebViewDownloadState.Cancelled), DownloadValues.failed(WebViewDownloadFailure.Stopped)]) {
      await raiseAsync(download);
      offered.push([labels(), element.querySelector("nol-progress")?.getAttribute("aria-valuenow") ?? null]);
    }

    expect(offered).toEqual([
      [["Pause: report.pdf", "Cancel: report.pdf"], "0.25"], [["Resume: report.pdf", "Cancel: report.pdf"], "0.25"], [["Cancel: report.pdf"], "0.5"],
      [["Open: report.pdf", "Show in folder: report.pdf"], null], [[], null], [["Open page again: report.pdf"], null]]);
  });

  it("draws a download's icon in the kit's icon color", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed));
    const icons: readonly HTMLElement[] = [...element.querySelectorAll<HTMLElement>(".glyph")];

    expect(icons).toHaveLength(1);
    await IconColorFixture.expectKitColorAsync(...icons);
  });

  it("draws a failed download's icon in the kit's error color", async () => {
    await raiseAsync(DownloadValues.failed(WebViewDownloadFailure.Stopped));
    const icons: readonly HTMLElement[] = [...element.querySelectorAll<HTMLElement>(".glyph")];

    expect(icons).toHaveLength(1);
    await IconColorFixture.expectColorAsync("error", ...icons);
  });

  it("offers Resume beside a download that was interrupted, marked as a failed one", async () => {
    await raiseAsync(DownloadValues.interrupted());

    expect([labels(), element.querySelector(".glyph.failed")?.textContent, element.querySelector(".detail")?.textContent])
      .toEqual([["Resume: report.pdf", "Cancel: report.pdf"], "error", "The download was interrupted. 12 of 48 MB"]);
  });

  it("says on the row that a file is gone after Show in folder, and still offers it, until the file is shown", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed));
    const said: unknown[] = [];
    for (const isShown of [false, true]) {
      context.webViews.answer("showDownloadAsync", () => Promise.resolve(isShown));
      press("Show in folder: report.pdf");
      await vi.waitFor(() => expect(downloads.rows()[0]?.isNotShown).toBe(!isShown));
      await fixture.whenStable();
      said.push([element.querySelector(".detail")?.textContent, labels()]);
    }

    const offered: readonly string[] = ["Open: report.pdf", "Show in folder: report.pdf"];
    expect(said).toEqual([["The file couldn't be shown. It may have been moved or deleted.", offered], [expect.stringMatching(/^48 MB, /u), offered]]);
  });

  it("does what the person presses, and names the page to open again", async () => {
    const pages: string[] = [];
    fixture.componentInstance.pageOpened.subscribe(t => pages.push(t));
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Progressing));
    press("Pause: report.pdf");
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Paused));
    press("Resume: report.pdf");
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed));
    press("Open: report.pdf");
    press("Show in folder: report.pdf");
    await raiseAsync(DownloadValues.failed(WebViewDownloadFailure.Stopped));
    press("Open page again: report.pdf");

    expect([calls, pages]).toEqual([["pause download-1", "resume download-1", "open download-1", "show download-1"], [DownloadValues.page]]);
  });

  it("clears the ended ones from the top, keeps the focus in the list as the button goes, and closes", async () => {
    let closes: number = 0;
    fixture.componentInstance.closed.subscribe(() => closes++);
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Progressing, "a"));
    const before: number = element.querySelectorAll(".clear").length;
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed, "b"));
    element.querySelector<HTMLButtonElement>(".clear")?.focus();

    press("Clear the list");
    await vi.waitFor(() => expect(element.querySelectorAll(".row")).toHaveLength(1));
    await fixture.whenStable();
    await vi.waitFor(() => expect(document.activeElement).toBe(element));
    press("Close downloads");

    expect([before, calls, element.querySelectorAll(".clear").length, closes]).toEqual([0, ["remove b"], 0, 1]);
  });

  it("leaves the focus alone when the list closed before its action ended", async () => {
    const pause: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();
    context.webViews.answer("pauseDownloadAsync", () => pause.promise);
    const act: MockInstance<Downloads["pauseAsync"]> = vi.spyOn(downloads, "pauseAsync");
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Progressing));
    const focus: MockInstance<HTMLElement["focus"]> = vi.spyOn(element, "focus");
    press("Pause: report.pdf");

    fixture.destroy();
    pause.resolve(true);
    await act.mock.results[0]?.value;
    await Promise.resolve();

    expect(focus).not.toHaveBeenCalled();
  });

  it("cuts a long name before its ending, keeps each row's icon and buttons on its first line, and draws no line between rows", async () => {
    await raiseAsync(DownloadValues.of(WebViewDownloadState.Completed, "a", `${"long-".repeat(30)}name.pdf`), DownloadValues.of(WebViewDownloadState.Progressing, "b"));
    const row: Element | undefined = [...element.querySelectorAll(".row")].at(-1);
    const box = (selector: string): DOMRect => row?.querySelector(selector)?.getBoundingClientRect() ?? new DOMRect();
    const middle = (selector: string): number => Math.round(box(selector).top + box(selector).height / 2);

    expect([box(".name").height, box(".glyph").height]).toEqual([AppearanceFixture.toPixels(1.5), AppearanceFixture.toPixels(1.5)]);
    expect([Math.abs(middle(".glyph") - middle(".name")) <= 1, Math.abs(middle(".actions button") - middle(".name")) <= 1]).toEqual([true, true]);
    expect([box(".end").right <= box(".name").right + 0.5, row?.querySelector(".end")?.textContent, getComputedStyle(row ?? element).borderTopWidth]).toEqual([true, "ong-name.pdf", "0px"]);
  });
});
