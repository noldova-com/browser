/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { Bookmark } from "@noldova/browser.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { BookmarksComponent } from "../../../../src/app/components/bookmarks/bookmarks.component.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { BookmarkAnswers } from "../../../fixtures/bookmark-answers.fixture.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [BookmarksComponent],
  template: "<div class=\"frame\" style=\"width: 60rem; height: 30rem; background: var(--nol-panel)\"><nol-browser-bookmarks instance=\"bookmarks\" /></div>"
})
class HostComponent {}

describe("BookmarksComponent in the design's look", () => {
  const screenshots: string = "../../../../../../_build/window/screenshots";

  afterEach(() => AppearanceFixture.reset());

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    for (const name of ["pages", "none"])
      it(`draws the bookmarks with ${name} in the ${mode} theme`, async () => {
        AppearanceFixture.apply(DefaultTheme.theme, mode);
        const kept: readonly Bookmark[] = name === "none" ? [] : [
          new Bookmark(1, null, "Reading", null, false), new Bookmark(2, 1, "Languages", null, false), new Bookmark(3, 2, "Getting started - Example Docs", "https://docs.example.com/guide", false),
          new Bookmark(4, 1, "A very long name of a page that goes on and on until it no longer fits beside its host and its button in the row at all", "https://maps.example.net/", false),
          new Bookmark(5, null, "Example News", "https://news.example.org/", false), new Bookmark(6, null, "", "https://example.com/blank", false)
        ];
        const context: WindowContext = new WindowContext();
        const runtime: BookmarkAnswers = new BookmarkAnswers(context, kept);
        const pages: Pages = new Pages(runtime.context);
        TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
        const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
        fixture.autoDetectChanges();
        await vi.waitFor(() => expect(document.querySelector(kept.length === 0 ? ".state" : ".row")?.textContent?.trim()).toBeTruthy());
        for (const id of kept.length === 0 ? [] : [1, 2]) {
          document.querySelector<HTMLElement>(`[data-bookmark="${id}"]`)?.click();
          await fixture.whenStable();
        }

        await page.screenshot({ element: document.querySelector(".frame") as HTMLElement, path: `${screenshots}/bookmarks-${name}-${mode}.png` });
        fixture.destroy();
        pages.close();
      });
});
