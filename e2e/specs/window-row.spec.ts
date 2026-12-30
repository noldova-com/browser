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

interface IRowPlace {
  readonly isWindowRow: boolean;
  readonly height: number;
  readonly isClear: boolean;
}

// Whether the shown page's toolbar is the window's top row, how far below its top the page starts, in rem, and whether its controls are clear of the window's own buttons.
function placeAsync(app: TestApp): Promise<IRowPlace> {
  return app.window.evaluate(() => {
    const boxOf = (selector: string): DOMRect => [...document.querySelectorAll(selector)].find(t => t.getClientRects().length > 0)?.getBoundingClientRect() ?? new DOMRect(-1, -1);
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const toolbar = [...document.querySelectorAll("nol-browser-toolbar")].find(t => t.getClientRects().length > 0);
    const lengthOf = (name: string): number => Number.parseFloat(toolbar === undefined ? "" : getComputedStyle(toolbar).getPropertyValue(name)) || 0;
    const [row, whole] = [boxOf(".nol-browser-toolbar-row"), boxOf("nol-browser-toolbar")];
    return {
      isWindowRow: Math.abs(row.top) < 0.5,
      height: Math.round((boxOf(".nol-browser-page-view, nol-browser-new-page").top - row.top) / rem * 10) / 10,
      isClear: Math.abs(row.left - whole.left - lengthOf("--nol-document-row-start")) < 1 && Math.abs(whole.right - row.right - lengthOf("--nol-document-row-end")) < 1
    };
  });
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
    await app.setSettingAsync("desktop.tabsSide", "Top");

    await expectRowAsync(app, false, "with the tabs on top again");
  });
});
