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
  private readonly fresh: Map<string, string>;

  public constructor(holder: PageHolder, fresh: Iterable<readonly [string, string]> = []) {
    this.holder = holder;
    this.fresh = new Map<string, string>(fresh);
  }

  public get instances(): readonly string[] {
    return [...this.fresh.values()];
  }

  // Each of the tabs that has an instance here, in their order.
  public pairsOf(tabs: readonly ClosedTab[]): readonly (readonly [ClosedTab, string])[] {
    return tabs.flatMap(t => {
      const instance: string | undefined = this.fresh.get(t.page.instance);
      return Object.isUndefined(instance) ? [] : [[t, instance] as const];
    });
  }

  // Each of the tabs that has none, as at first, or since the window closed it.
  public missingOf(tabs: readonly ClosedTab[]): readonly ClosedTab[] {
    return tabs.filter(t => !this.fresh.has(t.page.instance));
  }

  public add(tabs: readonly (readonly [ClosedTab, string])[]): void {
    for (const [tab, instance] of tabs)
      this.fresh.set(tab.page.instance, instance);
  }

  // The window closed the tab, which took its marks, so that instance is never given out again.
  public forget(instance: string): void {
    for (const [before] of [...this.fresh].filter(([, t]) => t === instance))
      this.fresh.delete(before);
  }

  // The new instances whose tabs the group lost since, by the ones they had.
  public leftOutOf(tabs: readonly ClosedTab[]): readonly (readonly [string, string])[] {
    const current: ReadonlySet<string> = new Set<string>(tabs.map(t => t.page.instance));
    return [...this.fresh].filter(([before]) => !current.has(before));
  }
}
