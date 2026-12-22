/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MainFrame } from "./main-frame.ts";
import type { TabShare } from "./tab-share.ts";

// One navigation of a view's main frame whose document hasn't come. Each navigation has its own, so a caller that kept one knows whether the
// frame still waits for the same document.
export class PendingLoad {
  public readonly url: string;
  // The share under which the agent's own navigate started it in a tab of the person's, or null for any other start.
  public readonly share: TabShare | null;

  // The frame that waits, with the address it still shows.
  public readonly frame: MainFrame;

  public constructor(url: string, share: TabShare | null, frame: MainFrame) {
    this.url = url;
    this.share = share;
    this.frame = frame;
  }
}
