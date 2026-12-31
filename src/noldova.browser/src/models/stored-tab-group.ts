/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ClosedTab } from "./closed-tab.ts";

// A group of tabs the person closed, as it is kept.
export class StoredTabGroup {
  // The place among groups closed in the same moment, which a deleted group keeps. Null for one that wasn't kept yet.
  public readonly number: number | null;
  public readonly id: string;
  public readonly name: string;
  public readonly color: string;
  // Each once, whatever was stored: the first of those with one instance.
  public readonly tabs: readonly ClosedTab[];
  public readonly keptAt: number;
  // Closed while the person had saving off, so it never goes to the disk.
  public readonly isUnsaved: boolean;

  public constructor(number: number | null, id: string, name: string, color: string, tabs: readonly ClosedTab[], keptAt: number, isUnsaved: boolean = false) {
    this.number = number;
    this.id = id;
    this.name = name;
    this.color = color;
    const instances: Set<string> = new Set<string>();
    this.tabs = tabs.filter(({ page: { instance } }) => !instances.has(instance) && instances.add(instance).has(instance));
    this.keptAt = keptAt;
    this.isUnsaved = isUnsaved;
  }

  public withTabs(tabs: readonly ClosedTab[]): StoredTabGroup {
    return new StoredTabGroup(this.number, this.id, this.name, this.color, tabs, this.keptAt, this.isUnsaved);
  }
}
