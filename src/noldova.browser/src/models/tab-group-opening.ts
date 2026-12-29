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
  private readonly fresh: ReadonlyMap<string, string>;

  public constructor(holder: PageHolder, tabs: readonly (readonly [ClosedTab, string])[]) {
    this.holder = holder;
    this.fresh = new Map<string, string>(tabs.map(([tab, instance]) => [tab.page.instance, instance]));
  }

  public get instances(): readonly string[] {
    return [...this.fresh.values()];
  }

  // Those of the tabs that the group still has.
  public pairsOf(tabs: readonly ClosedTab[]): readonly (readonly [ClosedTab, string])[] {
    return tabs.flatMap(t => {
      const instance: string | undefined = this.fresh.get(t.page.instance);
      return Object.isUndefined(instance) ? [] : [[t, instance] as const];
    });
  }
}
