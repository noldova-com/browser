/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PaneStatus } from "./pane-status.ts";
import type { PaneTab } from "./pane-tab.ts";

export class FileNotice {
  public readonly tab: PaneTab;
  public readonly status: PaneStatus;
  public readonly address: string;

  public constructor(tab: PaneTab, status: PaneStatus, address: string) {
    this.tab = tab;
    this.status = status;
    this.address = address;
  }
}
