/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BrowserEvents } from "@noldova/browser.protocol";
import type { JsonObject } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FilterListsComponent } from "../../../../src/app/components/filter-lists/filter-lists.component.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

describe("FilterListsComponent", () => {
  let context: WindowContext;
  let fixture: ComponentFixture<FilterListsComponent>;

  function text(selector: string): string | undefined {
    return (fixture.nativeElement as HTMLElement).querySelector(selector)?.textContent?.trim();
  }

  function button(): HTMLButtonElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector("button");
  }

  async function tellAsync(state: JsonObject): Promise<void> {
    context.emit(BrowserEvents.filterListsChanged, { titles: ["EasyList", "EasyPrivacy"], updatedAt: null, isUpdating: false, hasFailed: false, lacksScriptlets: false, ...state });
    await fixture.whenStable();
  }

  beforeEach(async () => {
    context = new WindowContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(FilterListsComponent);
    fixture.autoDetectChanges();
    await vi.waitFor(() => expect(button()).not.toBeNull());
  });

  it("lists the lists and when they were updated, on the row Settings search finds", async () => {
    const before: string | undefined = text(".when");
    await tellAsync({ updatedAt: Date.UTC(2026, 11, 13, 12) });

    expect([before, [...document.querySelectorAll(".list")].map(t => t.textContent?.trim()), text(".when")])
      .toEqual(["Not downloaded yet", ["EasyList", "EasyPrivacy"], expect.stringMatching(/^Updated .*2026/u)]);
    expect(document.querySelector("[data-setting='browser.filterLists.update']")).not.toBeNull();
  });

  it("updates the lists from its button, which waits while an update runs", async () => {
    button()?.click();
    await vi.waitFor(() => expect([context.requests.at(-1)?.method, text(".when")?.startsWith("Updated ")]).toEqual(["browser.updateFilterLists", true]));
    await tellAsync({ isUpdating: true, hasFailed: true });
    const running: readonly unknown[] = [button()?.disabled, button()?.textContent?.trim(), text("[role='status']")];
    await tellAsync({});

    expect([running, button()?.disabled, button()?.textContent?.trim()]).toEqual([[true, "Updating…", ""], false, "Update now"]);
  });

  it("says that only the scriptlets are missing, or some lists too, and nothing while an update runs", async () => {
    const said: (string | undefined)[] = [];
    for (const state of [{ hasFailed: false }, { hasFailed: true }, { hasFailed: false, isUpdating: true }]) {
      await tellAsync({ updatedAt: 5, lacksScriptlets: true, ...state });
      said.push(text("[role='status']"));
    }

    expect(said).toEqual([
      "The lists are up to date, but the scriptlets couldn't be downloaded, so some ads can still show. Browser tries again within an hour, or update again now.",
      "Not every list could be updated, so those keep the version they had, and the scriptlets couldn't be downloaded, so some ads can still show. Browser tries again within an hour, or update again now.",
      ""
    ]);
  });

  it("says that a failed update left the lists before it, or none", async () => {
    await tellAsync({ hasFailed: true });
    const first: string | undefined = text("[role='status']");
    await tellAsync({ hasFailed: true, updatedAt: 5 });

    expect([first, text("[role='status']")]).toEqual([
      "The lists couldn't be downloaded, so nothing is blocked yet. Check the connection and update again.",
      "Not every list could be updated, so those keep the version they had. Browser tries again within an hour, or update again now."
    ]);
  });
});
