/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BrowserMethods } from "@noldova/browser.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NoTabComponent } from "../../../../src/app/components/no-tab/no-tab.component.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

describe("NoTabComponent", () => {
  let context: WindowContext;
  let pages: Pages;
  let fixture: ComponentFixture<NoTabComponent>;

  function texts(): readonly string[] {
    const host: HTMLElement = fixture.nativeElement as HTMLElement;
    return [...host.children].map(t => t.textContent?.trim() ?? "");
  }

  function render(): void {
    fixture = TestBed.createComponent(NoTabComponent);
    fixture.autoDetectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    AppearanceFixture.apply();
    context = new WindowContext();
    context.answer("isBrowserApp", true);
    context.answer("keyOf", () => signal({ label: "Ctrl+T", ariaKeyShortcuts: "Control+T" }));
    context.answer("closeWindowAsync", () => Promise.resolve());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    pages = new Pages(context);
  });

  afterEach(() => {
    fixture.destroy();
    AppearanceFixture.reset();
    vi.useRealTimers();
  });

  it("says that no tab is open and opens one with its button, once the window has started", async () => {
    render();
    const before: readonly string[] = texts();
    context.openDocuments = ["page-1"];
    await pages.start.startAsync();
    fixture.detectChanges();
    const after: readonly string[] = texts();
    const button: HTMLButtonElement | null = (fixture.nativeElement as HTMLElement).querySelector("button");
    button?.click();

    expect([before, after, button?.getAttribute("aria-keyshortcuts")]).toEqual([[], ["No tab is open", "New tab", "Ctrl+T"], "Control+T"]);
    expect(context.opened.map(t => t.title)).toEqual(["New tab"]);
  });

  it("closes the window whose last tab closed where the person wants that, and says that no tab is open when it stays open", async () => {
    context.settings.set("browser.lastTab", "CloseWindow");
    context.openDocuments = ["page-1"];
    await pages.start.startAsync();
    render();
    await vi.advanceTimersByTimeAsync(500);
    const closing: readonly string[] = texts();
    await vi.advanceTimersByTimeAsync(1000);
    fixture.detectChanges();

    expect([context.callsOf("closeWindowAsync").length, closing, texts()[0]]).toEqual([1, [], "No tab is open"]);
  });

  it("keeps the window open while it starts, with another choice and in an app that isn't a browser", async () => {
    context.settings.set("browser.lastTab", "CloseWindow");
    render();
    fixture.destroy();
    context.openDocuments = ["page-1"];
    await pages.start.startAsync();
    context.settings.set("browser.lastTab", "NoTab");
    render();
    fixture.destroy();
    context.settings.set("browser.lastTab", "CloseWindow");
    context.answer("isBrowserApp", false);
    render();

    expect(context.callsOf("closeWindowAsync")).toEqual([]);
  });

  it("has the last tab kept for the next start before the window closes, and closes it all the same when that fails, which it logs", async () => {
    context.settings.set("browser.lastTab", "CloseWindow");
    context.openDocuments = ["page-1"];
    await pages.start.startAsync();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    let closedBefore: number = -1;
    context.answerRequest = (method, parameters) => {
      if (method !== BrowserMethods.keepLastPage)
        return declared(method, parameters);
      closedBefore = context.callsOf("closeWindowAsync").length;
      return Promise.reject(new TypeError("gone"));
    };
    context.closeByPerson("page-1", "browser.page");
    render();
    await vi.advanceTimersByTimeAsync(500);

    expect([closedBefore, context.callsOf("closeWindowAsync").length, context.logs]).toEqual([0, 1, ["The window's last tab wasn't kept for the next start: TypeError."]]);
  });

  it.each([["is kept", null], ["can't be kept", new TypeError("gone")]] as const)("leaves the window open, without a word later, when a tab opens before the last one %s", async (_name, failure) => {
    context.settings.set("browser.lastTab", "CloseWindow");
    context.openDocuments = ["page-1"];
    await pages.start.startAsync();
    const declared: WindowContext["answerRequest"] = context.answerRequest;
    const keeping: PromiseWithResolvers<null> = Promise.withResolvers<null>();
    context.answerRequest = (method, parameters) => method === BrowserMethods.keepLastPage ? keeping.promise : declared(method, parameters);
    context.closeByPerson("page-1", "browser.page");
    render();
    fixture.destroy();
    if (Object.isNull(failure))
      keeping.resolve(null);
    else
      keeping.reject(failure);
    await vi.advanceTimersByTimeAsync(0);

    expect([context.callsOf("closeWindowAsync"), vi.getTimerCount()]).toEqual([[], 0]);
  });

  it("starts no timer once a tab opened while the window was asked to close", async () => {
    context.settings.set("browser.lastTab", "CloseWindow");
    const closing: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    context.answer("closeWindowAsync", () => closing.promise);
    context.openDocuments = ["page-1"];
    await pages.start.startAsync();
    render();
    await vi.advanceTimersByTimeAsync(0);
    fixture.destroy();
    closing.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect([context.callsOf("closeWindowAsync").length, vi.getTimerCount()]).toEqual([1, 0]);
  });

  it("logs a window that didn't close", async () => {
    context.settings.set("browser.lastTab", "CloseWindow");
    context.answer("closeWindowAsync", () => Promise.reject(new TypeError("gone")));
    context.openDocuments = ["page-1"];
    await pages.start.startAsync();
    render();
    await vi.advanceTimersByTimeAsync(1000);

    expect(context.logs).toEqual(["The window didn't close after its last tab: TypeError."]);
  });
});
