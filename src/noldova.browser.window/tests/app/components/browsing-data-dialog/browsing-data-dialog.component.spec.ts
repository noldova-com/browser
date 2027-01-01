/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DialogRef } from "@angular/cdk/dialog";
import { ApplicationRef, ErrorHandler } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { BrowserMethods } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import { DialogService } from "@noldova/ui.components.angular";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BrowsingDataDialogComponent } from "../../../../src/app/components/browsing-data-dialog/browsing-data-dialog.component.ts";
import { ClearingChoice } from "../../../../src/app/enums/clearing-choice.ts";
import { DataClearing } from "../../../../src/app/services/data-clearing.ts";
import { MissingPartError } from "../../../fixtures/missing-part.error.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

describe("BrowsingDataDialogComponent", () => {
  let context: WindowContext;
  let clearing: DataClearing;
  let dialog: DialogRef<unknown, BrowsingDataDialogComponent> | null = null;
  let errors: unknown[];
  let ends: number;

  function find<T extends HTMLElement = HTMLElement>(selector: string): T {
    const found: T | null = document.querySelector<T>(`nol-browser-browsing-data-dialog ${selector}`);
    if (Object.isNull(found))
      throw new MissingPartError(selector);
    return found;
  }

  function stableAsync(): Promise<void> {
    return TestBed.inject(ApplicationRef).whenStable();
  }

  function boxes(): readonly HTMLInputElement[] {
    return [...document.querySelectorAll<HTMLInputElement>("nol-browser-browsing-data-dialog input")];
  }

  function rows(): readonly (readonly (string | boolean | undefined)[])[] {
    return [...document.querySelectorAll("nol-browser-browsing-data-dialog .choice")].map(t => [t.querySelector(".name")?.textContent, t.querySelector(".detail")?.textContent, t.querySelector("input")?.checked]);
  }

  async function pressAsync(element: HTMLElement | undefined): Promise<void> {
    element?.click();
    await stableAsync();
  }

  function isUnavailable(selector: string): boolean {
    const button: HTMLButtonElement = find<HTMLButtonElement>(selector);
    return button.disabled || button.getAttribute("aria-busy") === "true";
  }

  function problem(): string | undefined {
    return document.querySelector("nol-browser-browsing-data-dialog [role=alert]")?.textContent?.trim();
  }

  async function openAsync(profileKey: string = "links", preset: readonly ClearingChoice[] = [ClearingChoice.History, ClearingChoice.SiteData]): Promise<void> {
    clearing = new DataClearing(context, profileKey);
    const opened: DialogRef<unknown, BrowsingDataDialogComponent> = TestBed.inject(DialogService).open(BrowsingDataDialogComponent, ".nol-browser-clear-data-cancel");
    dialog = opened;
    opened.componentRef?.setInput("clearing", clearing);
    opened.componentRef?.setInput("preset", preset);
    opened.componentInstance?.ended.subscribe(() => ends++);
    await stableAsync();
  }

  beforeEach(() => {
    errors = [];
    ends = 0;
    context = new WindowContext();
    context.answer("isBrowserApp", true);
    TestBed.configureTestingModule({ providers: [{ provide: ErrorHandler, useValue: { handleError: (t: unknown) => errors.push(t) } }] });
  });

  afterEach(() => {
    dialog?.close();
    dialog = null;
  });

  it("shows each kind with what clearing it means and the usual ones chosen, all of the time, and what stays", async () => {
    await openAsync();

    expect(rows()).toEqual([["History", "The pages you visited and the tabs you closed.", true], ["Cookies and sign-ins", "Signs you out of sites on this computer. Their saved pictures and files go too.", true],
      ["Saved pictures and files", "Sites may open a little slower the next time.", false], ["Your answers to sites", "Your answers about the camera, the microphone and copied text are removed, so sites ask again.", false]]);
    expect([find(".nol-dialog-title").textContent, find(".nol-select-value").textContent?.trim(), find(".kept").textContent]).toEqual(["Clear browsing data", "All time", "Your bookmarks and downloaded files stay."]);
  });

  it("shows no history and says that it stays for a workspace, and only what the caller chose", async () => {
    await openAsync("workspace-1", [ClearingChoice.History, ClearingChoice.Answers]);

    expect([rows().map(t => [t[0], t[2]]), document.querySelector("nol-browser-browsing-data-dialog nol-select"), find(".kept").textContent])
      .toEqual([[["Cookies and sign-ins", false], ["Saved pictures and files", false], ["Your answers to sites", true]], null, "Your history, bookmarks and downloaded files stay."]);
  });

  it("clears what is chosen with the time of the history, and ends once all of it is cleared, not before", async () => {
    const answered: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = () => answered.promise;
    await openAsync();
    await pressAsync(boxes()[1]);
    await pressAsync(boxes()[3]);
    await pressAsync(find(".nol-select-button"));
    await pressAsync([...document.querySelectorAll<HTMLElement>(".nol-select-option")].find(t => t.textContent?.trim() === "Last hour"));

    await pressAsync(find(".nol-browser-clear-data-clear"));
    await pressAsync(find(".nol-browser-clear-data-clear"));
    await pressAsync(find(".nol-dialog-close"));
    const meanwhile: readonly unknown[] = [ends, isUnavailable(".nol-browser-clear-data-clear"), isUnavailable(".nol-browser-clear-data-cancel")];
    answered.resolve(null);
    await vi.waitFor(() => expect(ends).toBe(1));

    expect(meanwhile).toEqual([0, true, true]);
    expect(context.requests.map(t => t.parameters)).toEqual([{ profileKey: "links", part: "History", since: expect.any(Number) }, { profileKey: "links", part: "Answers", since: null }]);
  });

  it("can't clear with nothing chosen, and leaves without clearing", async () => {
    await openAsync();
    await pressAsync(boxes()[0]);
    const withOne: boolean = isUnavailable(".nol-browser-clear-data-clear");
    await pressAsync(boxes()[1]);
    const withNone: boolean = isUnavailable(".nol-browser-clear-data-clear");
    await pressAsync(find(".nol-browser-clear-data-clear"));
    await pressAsync(find(".nol-browser-clear-data-cancel"));

    expect([withOne, withNone, context.requests, ends]).toEqual([false, true, [], 1]);
  });

  it("stays and says what wasn't cleared, with only that chosen, and ends once a second try clears it", async () => {
    context.answerRequest = (_method, parameters) => JSON.stringify(parameters).includes("Answers") ? Promise.reject(new Error("The profile wasn't cleared.")) : Promise.resolve(null);
    await openAsync("links", [ClearingChoice.History, ClearingChoice.SiteData, ClearingChoice.Answers]);
    find(".nol-browser-clear-data-clear").focus();
    await pressAsync(find(".nol-browser-clear-data-clear"));
    await vi.waitFor(() => expect(problem()).toBe("Not cleared: Your answers to sites. Try again. If that doesn't help, restart the app and try once more."));
    await stableAsync();
    const failed: readonly unknown[] = [ends, rows().map(t => t[2]), document.activeElement === find(".nol-browser-clear-data-clear")];
    context.answerRequest = () => Promise.resolve(null);
    await pressAsync(find(".nol-browser-clear-data-clear"));
    await vi.waitFor(() => expect(ends).toBe(1));

    expect([failed, problem(), context.requests.length]).toEqual([[0, [false, false, false, true], true], undefined, 4]);
  });

  it.each([[true, []], [false, ["SiteData"]]])("has a notification say what wasn't cleared when it closed meanwhile, and nothing when all was: %s", async (isCleared, said) => {
    const answered: PromiseWithResolvers<JsonValue> = Promise.withResolvers<JsonValue>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.clearBrowsingData && JSON.stringify(parameters).includes("SiteData") ? answered.promise : Promise.resolve(null);
    await openAsync();
    await pressAsync(find(".nol-browser-clear-data-clear"));
    dialog?.close();
    await stableAsync();
    if (isCleared)
      answered.resolve(null);
    else
      answered.reject(new Error("The profile wasn't cleared."));
    await vi.waitFor(() => expect(context.callsOf("setSettingNote")).toHaveLength(2));
    await stableAsync();

    expect([context.requests.filter(t => t.method === BrowserMethods.sayNotCleared).map(t => t.parameters), ends, errors])
      .toEqual([said.map(t => ({ profileKey: "links", part: t, since: null })), 0, []]);
  });

  it("hands an unexpected failure to the error handler, and can be used again", async () => {
    await openAsync();
    const failure: Error = new Error("gone");
    vi.spyOn(clearing, "clearAsync").mockRejectedValueOnce(failure);
    await pressAsync(find(".nol-browser-clear-data-clear"));

    await vi.waitFor(() => expect(errors).toEqual([failure]));
    await stableAsync();
    expect([ends, isUnavailable(".nol-browser-clear-data-clear")]).toEqual([0, false]);
  });
});
