/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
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
