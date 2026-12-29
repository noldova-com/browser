/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ClosedTab } from "./closed-tab.ts";
import type { PageHolder } from "./page-holder.ts";

// A kept group that a window opens again, with the instance each of its tabs gets there, until the window says that it has them.
export class TabGroupOpening {
  public readonly holder: PageHolder;
  private readonly pairs: readonly (readonly [ClosedTab, string])[];

  public constructor(holder: PageHolder, pairs: readonly (readonly [ClosedTab, string])[]) {
    this.holder = holder;
    this.pairs = pairs;
  }

  public get instances(): readonly string[] {
    return this.pairs.map(([, t]) => t);
  }

  // Those of the tabs that the group still has.
  public pairsOf(tabs: readonly ClosedTab[]): readonly (readonly [ClosedTab, string])[] {
    const kept: ReadonlySet<string> = new Set<string>(tabs.map(t => t.page.instance));
    return this.pairs.filter(([t]) => kept.has(t.page.instance));
  }
}
