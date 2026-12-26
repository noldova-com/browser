/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISiteSource } from "../interfaces/i-site-source.ts";
import type { PaneTab } from "../models/pane-tab.ts";
import { SuggestedSite } from "../models/suggested-site.ts";

// The pages open in this window, the latest first.
export class OpenTabs implements ISiteSource {
  private readonly read: () => readonly PaneTab[];

  public constructor(read: () => readonly PaneTab[]) {
    this.read = read;
  }

  public find(typed: string): readonly SuggestedSite[] {
    return this.read().map(t => SuggestedSite.match(typed, t.controller.status.url, t.controller.status.title, t.id, false, t.controller.favicon)).filter(t => !Object.isNull(t)).reverse();
  }
}
