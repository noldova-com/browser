/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PaneTab } from "./pane-tab.ts";

// The page that another tab opens from, as its tab showed it then, since the tab may go on before the new one opens.
export class OpenerPage {
  public readonly instance: string;
  public readonly url: string;
  public readonly title: string;

  public constructor(tab: PaneTab) {
    this.instance = tab.id;
    this.url = tab.controller.status.url;
    this.title = tab.pageTitle;
  }
}
