/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FrameFacts } from "./frame-facts.ts";
import type { PendingLoad } from "./pending-load.ts";

// The page a navigate leaves: the document its frame shows and, when the navigate takes the place of a load whose document hasn't come, that
// load. The frame then comes from the view's history, which gives no document id.
export class LeftPage {
  public readonly frame: FrameFacts;
  public readonly load: PendingLoad | null;

  public constructor(frame: FrameFacts, load: PendingLoad | null = null) {
    this.frame = frame;
    this.load = load;
  }
}
