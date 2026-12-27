/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISiteSource } from "../interfaces/i-site-source.ts";
import type { OpenTab } from "../models/open-tab.ts";
import { SuggestedSite } from "../models/suggested-site.ts";

// The tabs open in this window, the latest first.
export class OpenTabs implements ISiteSource {
  private readonly read: () => readonly OpenTab[];

  public constructor(read: () => readonly OpenTab[]) {
    this.read = read;
  }

  public find(typed: string): readonly SuggestedSite[] {
    return this.read().map(t => SuggestedSite.match(typed, t.url, t.title, t.instance, false, t.image)).filter(t => !Object.isNull(t)).reverse();
  }
}
