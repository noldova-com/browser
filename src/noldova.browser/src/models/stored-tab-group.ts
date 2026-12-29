/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ClosedTab } from "./closed-tab.ts";

// A group of tabs the person closed, as the disk keeps it.
export class StoredTabGroup {
  public readonly id: string;
  public readonly name: string;
  public readonly color: string;
  public readonly tabs: readonly ClosedTab[];
  public readonly keptAt: number;

  public constructor(id: string, name: string, color: string, tabs: readonly ClosedTab[], keptAt: number) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.tabs = tabs;
    this.keptAt = keptAt;
  }

  public withTabs(tabs: readonly ClosedTab[]): StoredTabGroup {
    return new StoredTabGroup(this.id, this.name, this.color, tabs, this.keptAt);
  }
}
