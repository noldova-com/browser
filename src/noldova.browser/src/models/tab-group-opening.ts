/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ClosedTab } from "./closed-tab.ts";
import type { PageHolder } from "./page-holder.ts";

// A kept group that a window opens again, or one page of it, with the instance each of its tabs gets there, until the window says that it has them. It keeps the instances alone,
// so nothing of a tab the person clears meanwhile stays.
export class TabGroupOpening {
  public readonly holder: PageHolder;
  // The new instance of each tab by the one it had.
  private readonly fresh: ReadonlyMap<string, string>;

  public constructor(holder: PageHolder, fresh: ReadonlyMap<string, string>) {
    this.holder = holder;
    this.fresh = fresh;
  }

  public get instances(): readonly string[] {
    return [...this.fresh.values()];
  }

  // Those of the tabs that the group still has.
  public pairsOf(tabs: readonly ClosedTab[]): readonly (readonly [ClosedTab, string])[] {
    const current: ReadonlyMap<string, ClosedTab> = new Map<string, ClosedTab>(tabs.map(t => [t.page.instance, t]));
    return [...this.fresh].flatMap(([before, instance]) => {
      const tab: ClosedTab | undefined = current.get(before);
      return Object.isUndefined(tab) ? [] : [[tab, instance] as const];
    });
  }

  // The new instances whose tabs the group lost since, by the ones they had.
  public leftOutOf(tabs: readonly ClosedTab[]): readonly (readonly [string, string])[] {
    const current: ReadonlySet<string> = new Set<string>(tabs.map(t => t.page.instance));
    return [...this.fresh].filter(([before]) => !current.has(before));
  }
}
