/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { BrowserMethods } from "@noldova/browser.protocol";
import type { JsonObject } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { FakeTimeFormats } from "@noldova/desktop.window/testing";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { HistoryComponent } from "../../../../src/app/components/history/history.component.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [HistoryComponent],
  template: "<div class=\"frame\" style=\"width: 60rem; height: 30rem; background: var(--nol-panel)\"><nol-browser-history instance=\"history\" /></div>"
})
class HostComponent {}

describe("HistoryComponent in the design's look", () => {
  const screenshots: string = "../../../../../../_build/window/screenshots";

  function visitOf(id: number, url: string, title: string, moment: Date): JsonObject {
    return { id, url, title, visitedAt: moment.getTime() };
  }

  afterEach(() => AppearanceFixture.reset());

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    for (const name of ["pages", "none"])
      it(`draws the history with ${name} in the ${mode} theme`, async () => {
        AppearanceFixture.apply(DefaultTheme.theme, mode);
        const now: Date = new Date();
        const at = (days: number, hour: number, minute: number): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, minute);
        const visits: readonly JsonObject[] = name === "none" ? [] : [
          visitOf(1, "https://docs.example.com/guide", "Getting started - Example Docs", at(0, 14, 5)), visitOf(2, "https://news.example.org/", "Example News", at(0, 9, 41)),
          visitOf(3, "https://maps.example.net/", "A very long title of a page that goes on and on until it no longer fits beside its host and its time in the row at all", at(0, 9, 2)),
          visitOf(4, "https://shop.example.com/cart", "Your cart", at(1, 20, 15)), visitOf(5, "https://example.com/blank", "", at(6, 8, 30))
        ];
        const context: WindowContext = new WindowContext();
        const declared: WindowContext["answerRequest"] = context.answerRequest;
        context.answerRequest = (method, parameters) => method === BrowserMethods.readHistory ? Promise.resolve({ visits: [...visits], icons: [], hasMore: false }) : declared(method, parameters);
        const pages: Pages = new Pages(context);
        TestBed.configureTestingModule({ providers: [new FakeTimeFormats().provider, { provide: WindowPartTokens.context, useValue: context }] });
        const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
        fixture.autoDetectChanges();
        await vi.waitFor(() => expect(document.querySelector(visits.length === 0 ? ".state" : ".open")?.textContent?.trim()).toBeTruthy());

        await page.screenshot({ element: document.querySelector(".frame") as HTMLElement, path: `${screenshots}/history-${name}-${mode}.png` });
        fixture.destroy();
        pages.close();
      });
});
