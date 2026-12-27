/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import type { TestApp } from "./test-app.ts";

// The place of the page that shows, which moves down as a notice comes above it.
export class ViewPlace {
  private static readonly VIEW: string = ".nol-browser-page-view";

  // Waits until the page has the place the window gives it. For some milliseconds after a notice came, the engine still hands a press on it to the page, which was there before.
  public static async settleAsync(app: TestApp, url: string): Promise<void> {
    const view = app.window.locator(ViewPlace.VIEW).filter({ visible: true });
    await expect.poll(async () => Number(await app.viewPages.runAtAsync(url, "innerHeight")) - Math.round((await view.boundingBox())?.height ?? -1),
      { message: "The page never took the height the window gives it." }).toBe(0);
    await app.window.evaluate(() => new Promise(t => { requestAnimationFrame(() => requestAnimationFrame(t)); }));
  }
}
