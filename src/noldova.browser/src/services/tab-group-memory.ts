/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { StoredTabGroup } from "../models/stored-tab-group.ts";

// What of the closed groups of tabs is in memory only, until the runtime part stops: those closed while saving is off, and those the person deleted, for taking it back.
export class TabGroupMemory {
  private unsaved: Map<string, StoredTabGroup> = new Map<string, StoredTabGroup>();
  private deleted: Map<string, StoredTabGroup> = new Map<string, StoredTabGroup>();
  private last: number = 0;

  // The one closed last comes first.
  public list(): readonly StoredTabGroup[] {
    return [...this.unsaved.values()].sort((a, b) => b.keptAt - a.keptAt || Number(b.number) - Number(a.number));
  }

  // One that was here before gets its place back.
  public set({ number, id, name, color, tabs, keptAt, isUnsaved }: StoredTabGroup): void {
    this.unsaved.set(id, new StoredTabGroup(isUnsaved ? number : ++this.last, id, name, color, tabs, keptAt, true));
  }

  // Whether it was here.
  public delete(id: string): boolean {
    return this.unsaved.delete(id);
  }

  // The one deleted last comes first.
  public listDeleted(): readonly StoredTabGroup[] {
    return [...this.deleted.values()].reverse();
  }

  public addDeleted(group: StoredTabGroup): void {
    this.deleted.set(group.id, group);
  }

  public removeDeleted(id: string): void {
    this.deleted.delete(id);
  }

  public clearDeleted(): void {
    this.deleted.clear();
  }

  // A change that fails leaves all of it as it was.
  public change<T>(work: () => T): T {
    const unsaved: Map<string, StoredTabGroup> = new Map<string, StoredTabGroup>(this.unsaved);
    const deleted: Map<string, StoredTabGroup> = new Map<string, StoredTabGroup>(this.deleted);
    try {
      return work();
    }
    catch (error) {
      this.unsaved = unsaved;
      this.deleted = deleted;
      throw error;
    }
  }
}
