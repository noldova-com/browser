/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BrowserEvents } from "@noldova/browser.protocol";
import type { JsonObject } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { FilterListsComponent } from "../../../../src/app/components/filter-lists/filter-lists.component.ts";
import { Resources } from "../../../../src/resources.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [FilterListsComponent],
  template: "<div class=\"frame\" style=\"width: 46rem; padding: 1.5rem; box-sizing: border-box; background: var(--nol-panel)\"><nol-browser-filter-lists /></div>"
})
class HostComponent {}

describe("FilterListsComponent in the design's look", () => {
  const screenshots: string = "../../../../../../_build/window/screenshots";
  const titles: readonly string[] = ["EasyList", "EasyPrivacy", "uBlock filters", "uBlock filters: Privacy", "uBlock filters: Badware risks"];
  const states: readonly [string, JsonObject][] = [
    ["updated", { updatedAt: Date.UTC(2026, 11, 13, 12), isUpdating: false, hasFailed: false, lacksScriptlets: false }],
    ["failed", { updatedAt: null, isUpdating: false, hasFailed: true, lacksScriptlets: false }]
  ];

  afterEach(() => AppearanceFixture.reset());

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    for (const [name, state] of states)
      it(`draws the ${name} filter lists in the ${mode} theme`, async () => {
        AppearanceFixture.apply(DefaultTheme.theme, mode);
        const context: WindowContext = new WindowContext();
        TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
        const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
        fixture.autoDetectChanges();
        await vi.waitFor(() => expect(document.querySelector(".update button")?.textContent?.trim()).toBe(Resources.updateLists));
        context.emit(BrowserEvents.filterListsChanged, { titles: [...titles], ...state });
        await vi.waitFor(() => expect(document.querySelectorAll(".list")).toHaveLength(titles.length));

        await page.screenshot({ element: document.querySelector(".frame") as HTMLElement, path: `${screenshots}/filter-lists-${name}-${mode}.png` });
      });
});
