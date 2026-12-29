/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { StoredTabGroup } from "../models/stored-tab-group.ts";

// The groups of tabs the person closed while saving is off, in memory only, until the runtime part stops.
export class UnsavedTabGroups {
  private readonly groups: Map<string, StoredTabGroup> = new Map<string, StoredTabGroup>();
  private last: number = 0;

  // The one closed last comes first.
  public list(): readonly StoredTabGroup[] {
    return [...this.groups.values()].sort((a, b) => b.keptAt - a.keptAt || Number(b.number) - Number(a.number));
  }

  // One that was here before gets its place back.
  public set({ number, id, name, color, tabs, keptAt, isUnsaved }: StoredTabGroup): void {
    this.groups.set(id, new StoredTabGroup(isUnsaved ? number : ++this.last, id, name, color, tabs, keptAt, true));
  }

  // Whether it was here.
  public delete(id: string): boolean {
    return this.groups.delete(id);
  }
}
