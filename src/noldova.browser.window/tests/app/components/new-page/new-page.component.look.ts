/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DialogRef } from "@angular/cdk/dialog";
import { Component, type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { Bookmark, BrowserMethods, ClosedPage, ClosedPageListing, SiteIcon } from "@noldova/browser.protocol";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DefaultTheme, DialogService, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { BookmarkDialogComponent } from "../../../../src/app/components/bookmark-dialog/bookmark-dialog.component.ts";
import { PageComponent } from "../../../../src/app/components/page/page.component.ts";
import { Pages } from "../../../../src/app/services/pages.ts";
import { BookmarkAnswers } from "../../../fixtures/bookmark-answers.fixture.ts";
import { ForcedColorsFixture } from "../../../fixtures/forced-colors.fixture.ts";
import { WindowContext } from "../../../fixtures/window-context.fixture.ts";

@Component({
  imports: [PageComponent],
  template: `<div class="frame" style="height: 34rem; background: var(--nol-panel)" [style.width.rem]="width()"><nol-browser-page [instance]="instance()" /></div>`
})
class HostComponent {
  public readonly instance: WritableSignal<string> = signal("");
  public readonly width: WritableSignal<number> = signal(60);
}

describe("NewPageComponent in the design's look", () => {
  const screenshots: string = "../../../../../../_build/window/screenshots";

  function iconOf(letter: string, color: string): string {
    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${color}"/>`
      + `<text x="16" y="23" font-family="sans-serif" font-size="20" font-weight="700" text-anchor="middle" fill="white">${letter}</text></svg>`)}`;
  }

  const FAVORITES: readonly Bookmark[] = [
    new Bookmark(1, null, "Reading", null, false), new Bookmark(2, 1, "Example News", "https://news.example.org/", true),
    new Bookmark(3, 1, "Getting started with the example documents", "https://docs.example.com/guide", true), new Bookmark(4, null, "Maps", "https://maps.example.net/", true),
    new Bookmark(5, null, "Not on the page", "https://hidden.example/", false), new Bookmark(6, null, "Calendar", "https://calendar.example.com/", true),
    new Bookmark(7, null, "Recipes", "https://cooking.example/", true), new Bookmark(8, null, "", "https://plain.example/notes", true),
    new Bookmark(9, null, "Weather", "https://weather.example/", true), new Bookmark(10, null, "Trains", "https://trains.example/", true)
  ];
  const ICONS: readonly SiteIcon[] = [
    new SiteIcon("news.example.org", iconOf("N", "#b3261e")), new SiteIcon("docs.example.com", iconOf("D", "#3451b2")), new SiteIcon("maps.example.net", iconOf("M", "#18794e")),
    new SiteIcon("calendar.example.com", iconOf("C", "#8250df")), new SiteIcon("cooking.example", iconOf("R", "#ad5700")), new SiteIcon("weather.example", iconOf("W", "#0b7285"))
  ];
  const CLOSED: readonly ClosedPage[] = [
    new ClosedPage("closed-1", "https://docs.example.com/pricing", "Plans and pricing - Example Docs", null),
    new ClosedPage("closed-2", "https://news.example.org/story", "A very long name of a story that goes on and on until it no longer fits beside its host in the row, whatever the width of the tab is", null),
    new ClosedPage("closed-3", "https://shop.example/cart", "Your cart", null), new ClosedPage("closed-4", "https://weather.example/week", "The week ahead", null),
    new ClosedPage("closed-5", "https://plain.example/a/page", "", null)
  ];

  // Pages of one site with one title, the same page twice, and an address that differs only after its question mark.
  const ALIKE: readonly ClosedPage[] = [
    ...[["home", "Home / Example"], ["home", "Home / Example"], ["explore", "Home / Example"], ["home/lists/reading", "Home / Example"]].map(([path, title], index) => new ClosedPage(`alike-${index}`, `https://social.example/${path}`, `${title}`, iconOf("S", "#1a1a1a"))),
    new ClosedPage("alike-4", "https://video.example/watch?v=k3Jd81xZ", "Example Video", iconOf("V", "#b3261e")), new ClosedPage("alike-5", "https://video.example/watch?v=81xZk3Jd&list=a-very-long-name-of-a-list-that-goes-on", "Example Video", iconOf("V", "#b3261e")),
    new ClosedPage("alike-6", "https://docs.example.com/pricing", "Plans and pricing - Example Docs", iconOf("D", "#3451b2"))
  ];

  afterEach(async () => {
    AppearanceFixture.reset();
    await ForcedColorsFixture.resetAsync();
  });

  const STATES: readonly [string, readonly Bookmark[], readonly ClosedPage[], number, boolean][] = [
    ["full", FAVORITES, CLOSED, 60, false], ["narrow", FAVORITES, CLOSED, 20, false], ["rows", FAVORITES, CLOSED, 14, false], ["favorites", FAVORITES, [], 60, false], ["closed", [], CLOSED, 60, false], ["empty", [], [], 60, false],
    ["alike", [], ALIKE, 60, false], ["alike-narrow", [], ALIKE, 14, false],
    ["forced", FAVORITES, CLOSED, 60, true]
  ];

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    for (const [name, bookmarks, closed, width, isForced] of STATES)
      it(`draws the ${name} new tab page in the ${mode} theme`, async () => {
        AppearanceFixture.apply(DefaultTheme.theme, mode);
        if (isForced)
          await ForcedColorsFixture.activateAsync();
        const context: WindowContext = new WindowContext();
        const declared: WindowContext["answerRequest"] = context.answerRequest;
        context.answerRequest = (method, parameters) => method === BrowserMethods.readClosedPages ? Promise.resolve(new ClosedPageListing(closed).toJson()) : declared(method, parameters);
        new BookmarkAnswers(context, bookmarks).icons = ICONS;
        const pages: Pages = new Pages(context);
        TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true) }, { provide: WindowPartTokens.windowInFront, useValue: signal(true) }] });
        const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
        fixture.componentInstance.width.set(width);
        fixture.componentInstance.instance.set(pages.open("links", null));
        fixture.autoDetectChanges();
        await vi.waitFor(() => expect([document.querySelectorAll(".tile").length, document.querySelectorAll(".row").length, document.querySelectorAll("nol-browser-page-state").length])
          .toEqual([bookmarks.filter(t => t.isFavorite).length, new Set(closed.map(t => t.url)).size, bookmarks.length + closed.length === 0 ? 1 : 0]));
        await vi.waitFor(() => expect(document.activeElement?.matches("input.nol-browser-toolbar-field")).toBe(true));
        await fixture.whenStable();
        // The picture before can leave the pointer over an entry, so it goes to the empty edge first.
        await userEvent.hover(document.querySelector(".frame") as HTMLElement, { position: { x: 1, y: 100 } });
        expect(document.querySelectorAll("nol-browser-new-page button:is(:hover, :focus-visible)"), "An entry is marked though nobody points at it.").toHaveLength(0);

        await page.screenshot({ element: document.querySelector(".frame") as HTMLElement, path: `${screenshots}/new-page-${name}-${mode}.png` });
        for (const part of name === "full" ? ["tile", "row"] : []) {
          await userEvent.hover(document.querySelector(`.${part}`) as HTMLElement);
          await page.screenshot({ element: document.querySelector(".frame") as HTMLElement, path: `${screenshots}/new-page-${part}-hover-${mode}.png` });
        }
        fixture.destroy();
        pages.close();
      });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    it(`draws the star's box and the edit dialog with their choice for the new tab page in the ${mode} theme`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const context: WindowContext = new WindowContext();
      new BookmarkAnswers(context, FAVORITES).icons = ICONS;
      const pages: Pages = new Pages(context);
      await vi.waitFor(() => expect(pages.bookmarks.isRead()).toBe(true));
      TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: signal(true) }, { provide: WindowPartTokens.windowInFront, useValue: signal(true) }] });
      const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
      fixture.componentInstance.instance.set(pages.open("links", "https://docs.example.com/guide"));
      fixture.autoDetectChanges();
      await vi.waitFor(() => expect(document.querySelector("[aria-label='Edit bookmark']")).not.toBeNull());
      document.querySelector<HTMLElement>("[aria-label='Edit bookmark']")?.click();
      await vi.waitFor(() => expect(document.querySelector("nol-browser-bookmark-box")).not.toBeNull());
      await fixture.whenStable();
      await page.screenshot({ element: document.body, path: `${screenshots}/new-page-star-${mode}.png` });
      document.querySelector<HTMLElement>("nol-browser-bookmark-box .done")?.click();
      await vi.waitFor(() => expect(document.querySelector("nol-browser-bookmark-box")).toBeNull());

      const dialog: DialogRef<unknown, BookmarkDialogComponent> = TestBed.inject(DialogService).open(BookmarkDialogComponent, "input");
      dialog.componentRef?.setInput("bookmarks", pages.bookmarks);
      dialog.componentRef?.setInput("bookmark", pages.bookmarks.tree().find(3));
      dialog.componentRef?.setInput("folder", 1);
      await vi.waitFor(() => expect(document.querySelector("nol-browser-bookmark-dialog nol-checkbox")).not.toBeNull());
      await fixture.whenStable();
      await page.screenshot({ element: document.body, path: `${screenshots}/new-page-edit-${mode}.png` });
      dialog.close();
      fixture.destroy();
      pages.close();
    });
});
