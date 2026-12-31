/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "../fixtures/app-test.ts";
import { browserAppTest } from "../fixtures/browser-app-test.ts";
import type { TestApp } from "../fixtures/test-app.ts";
import { TestProjects } from "../fixtures/test-projects.ts";

const ROW_REM = 2.5;
const MAC_BUTTONS_WIDTH = 52;
const MAC_BUTTONS_HEIGHT = 14;

interface IRowPlace {
  readonly isWindowRow: boolean;
  readonly height: number;
  readonly isClear: boolean;
}

// Whether the shown page's toolbar is the window's top row, how far below its top the page starts, in rem, and whether its controls are clear of the window's own buttons,
// both the ones the window draws and the system's, by where they are and not by the lengths the toolbar was given.
async function placeAsync(app: TestApp): Promise<IRowPlace> {
  // macOS draws its buttons itself and tells the page nothing about them, so their place comes from the window.
  const macButtons = await app.application.evaluate(({ BrowserWindow }) => {
    const [window] = BrowserWindow.getAllWindows();
    return process.platform === "darwin" ? window?.getWindowButtonPosition() ?? null : null;
  });
  const own = macButtons === null ? null : { ...macButtons, width: MAC_BUTTONS_WIDTH, height: MAC_BUTTONS_HEIGHT };
  return await app.window.evaluate(ownButtons => {
    const boxOf = (selector: string): DOMRect => [...document.querySelectorAll(selector)].find(t => t.getClientRects().length > 0)?.getBoundingClientRect() ?? new DOMRect(-1, -1);
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const toolbar = [...document.querySelectorAll("nol-browser-toolbar")].find(t => t.getClientRects().length > 0);
    const boxesOf = (parts: Iterable<Element>): readonly DOMRect[] => [...parts].filter(t => t.getClientRects().length > 0 && getComputedStyle(t).visibility !== "hidden").map(t => t.getBoundingClientRect());
    const controls = boxesOf(toolbar?.querySelectorAll("button, input") ?? []);
    const buttons = [...boxesOf(document.querySelectorAll("nol-window-row button")), ...ownButtons === null ? [] : [new DOMRect(ownButtons.x, ownButtons.y, ownButtons.width, ownButtons.height)]];
    const overlay = (navigator as { readonly windowControlsOverlay?: { readonly visible: boolean; getTitlebarAreaRect(): DOMRect } }).windowControlsOverlay;
    const free = overlay?.visible === true ? overlay.getTitlebarAreaRect() : null;
    const row = boxOf(".nol-browser-toolbar-row");
    return {
      isWindowRow: Math.abs(row.top) < 0.5,
      height: Math.round((boxOf(".nol-browser-page-view, nol-browser-new-page").top - row.top) / rem * 10) / 10,
      isClear: controls.length > 0 && controls.every(t => (free === null || t.top >= free.bottom || t.left >= free.left - 1 && t.right <= free.right + 1)
        && buttons.every(u => t.left >= u.right - 1 || t.right <= u.left + 1 || t.top >= u.bottom || t.bottom <= u.top))
    };
  }, own);
}

async function expectRowAsync(app: TestApp, isWindowRow: boolean, when: string): Promise<void> {
  await expect.poll(() => placeAsync(app), { message: `The address bar doesn't stand in its row ${when}.` }).toEqual({ isWindowRow, height: ROW_REM, isClear: true });
}

browserAppTest.describe("the address bar and the window's row", { tag: TestProjects.BROWSER_APP_TAG }, () => {
  browserAppTest("stands in the window's top row while the tabs are in a panel, open and folded, and below the tabs while they are on top", async ({ app }) => {
    await expectRowAsync(app, false, "with the tabs on top");
    await app.setSettingAsync("desktop.tabsSide", "Panel");
    await expectRowAsync(app, true, "beside the open panel");
    await app.window.getByRole("button", { name: "Hide the left dock", exact: true }).filter({ visible: true }).first().click();
    await expect(app.window.locator("nol-dock .nol-dock-strip nol-tab").first(), "The panel didn't fold to its strip.").toBeVisible();
    await expectRowAsync(app, true, "beside the folded panel");
    const roomAsync = (length: string): Promise<void> => app.window.evaluate(t => {
      for (const toolbar of document.querySelectorAll<HTMLElement>("nol-browser-toolbar"))
        for (const name of ["--nol-document-row-start", "--nol-document-row-end"])
          toolbar.style.setProperty(name, t);
    }, length);
    await roomAsync("0px");
    await expect.poll(async () => (await placeAsync(app)).isClear, { message: "The check doesn't notice a toolbar that keeps no room for the window's buttons." }).toBe(false);
    await roomAsync("");
    await expectRowAsync(app, true, "with its room back");
    await app.setSettingAsync("desktop.tabsSide", "Top");

    await expectRowAsync(app, false, "with the tabs on top again");
  });
});
