/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A script a test runs in a page to move the view to another page.
export class PageMove {
  private static readonly PAGE_GONE = "Render frame was disposed before the request completed";

  // Waits until the script ran. The page can be gone before the script's answer comes back, and Electron then gives an error for the lost
  // page (#720). It is gone because the script did what it is for, so that error counts as the script's end; every other one stays one.
  public static async untilRunAsync(running: Promise<unknown>): Promise<void> {
    try {
      await running;
    }
    catch (error) {
      if (!String(error).includes(PageMove.PAGE_GONE))
        throw error;
    }
  }
}
