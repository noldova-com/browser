/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ClosedPage } from "@noldova/browser.protocol";

export class ClosedTab {
  public readonly page: ClosedPage;
  // Whether an agent acted in the tab, or in the one it came from, so it opens only the workspace's sites when it comes back.
  public readonly isHeld: boolean;
  // Whether the person is asked again there what a page may use.
  public readonly isAsking: boolean;
  public readonly closedAt: number;

  public constructor(page: ClosedPage, isHeld: boolean, isAsking: boolean, closedAt: number) {
    this.page = page;
    this.isHeld = isHeld;
    this.isAsking = isAsking;
    this.closedAt = closedAt;
  }
}
