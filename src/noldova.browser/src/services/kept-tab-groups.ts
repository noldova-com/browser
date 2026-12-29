/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";

import { type ClosedPage, KeptTabGroup, KeptTabGroupListing } from "@noldova/browser.protocol";
import type { ClientClosure, RequestContext } from "@noldova/desktop.runtime";

import { HistoryNotOpenedException } from "../exceptions/history-not-opened.exception.ts";
import type { ClosedTab } from "../models/closed-tab.ts";
import { PageHolder } from "../models/page-holder.ts";
import { StoredTabGroup } from "../models/stored-tab-group.ts";
import { TabGroupOpening } from "../models/tab-group-opening.ts";
import type { History } from "./history.ts";
import type { TabGroupStore } from "./tab-group-store.ts";

type HeldTab = readonly [ClosedTab, string];

// The groups of tabs the person closed, for all windows. A group stays on the disk until the window that opens it says that it has it, so an answer
// that never arrives loses nothing.
export class KeptTabGroups {
  private readonly history: History;
  // Gives each tab a new instance with its marks, all of them or none.
  private readonly hold: (tabs: readonly ClosedTab[]) => readonly HeldTab[];
  private readonly handOver: (tab: ClosedTab, instance: string, window: RequestContext) => ClosedPage;
  // Drops the marks of an instance that no window ever showed.
  private readonly drop: (instance: string) => void;
  private readonly openings: Map<string, TabGroupOpening> = new Map<string, TabGroupOpening>();
  // The groups the person deleted since the app started, for taking it back. Clearing any of the history forgets them.
  private readonly deleted: Map<string, StoredTabGroup> = new Map<string, StoredTabGroup>();

  public constructor(history: History, hold: (tabs: readonly ClosedTab[]) => readonly HeldTab[],
    handOver: (tab: ClosedTab, instance: string, window: RequestContext) => ClosedPage, drop: (instance: string) => void) {
    this.history = history;
    this.hold = hold;
    this.handOver = handOver;
    this.drop = drop;
  }

  // None while the history's file can't be opened.
  public async listAsync(): Promise<KeptTabGroupListing> {
    try {
      return new KeptTabGroupListing(await this.history.changeGroupsAsync(groups => groups.list().map(t => new KeptTabGroup(t.id, t.name, t.color, t.tabs.map(u => u.page), t.keptAt))));
    }
    catch (error) {
      if (!(error instanceof HistoryNotOpenedException))
        throw error;
      return new KeptTabGroupListing([]);
    }
  }

  public keepAsync(name: string, color: string, tabs: readonly ClosedTab[]): Promise<void> {
    return this.history.changeGroupsAsync(groups => groups.keep(new StoredTabGroup(null, randomUUID(), name, color, tabs, Date.now())));
  }

  // The first window that asks gets the group, and the same answer when it asks again. The group stays until that window finishes.
  // The marks are in another file, so they are written after the history's turn: damage there must not start the history over.
  public async openAsync(id: string, window: RequestContext): Promise<KeptTabGroup | null> {
    const group: StoredTabGroup | null = await this.history.changeGroupsAsync(groups => groups.find(id));
    const before: TabGroupOpening | undefined = this.openings.get(id);
    if (Object.isNull(group) || before?.holder.isOf(window) === false)
      return null;
    const opening: TabGroupOpening = before ?? new TabGroupOpening(new PageHolder(window), this.hold(group.tabs));
    this.openings.set(id, opening);
    return new KeptTabGroup(id, group.name, group.color, opening.pairsOf(group.tabs).map(([tab, instance]) => this.handOver(tab, instance, window)), group.keptAt);
  }

  // The window has the group's tabs, so the group goes.
  public async finishAsync(id: string, window: RequestContext): Promise<void> {
    if (this.openings.get(id)?.holder.isOf(window) !== true)
      return;
    await this.history.changeGroupsAsync(groups => groups.remove(id));
    this.openings.delete(id);
  }

  public async openPageAsync(instance: string, window: RequestContext): Promise<ClosedPage | null> {
    const tab: ClosedTab | null = await this.history.changeGroupsAsync(groups => groups.findTab(instance));
    const [held]: readonly HeldTab[] = Object.isNull(tab) ? [] : this.hold([tab]);
    return Object.isUndefined(held) ? null : this.handOver(...held, window);
  }

  // Deletes a group, which can come back until the app stops.
  public deleteAsync(id: string): Promise<void> {
    return this.history.changeGroupsAsync(groups => {
      const group: StoredTabGroup | null = groups.find(id);
      if (Object.isNull(group))
        return;
      groups.remove(id);
      this.deleted.set(id, group);
    });
  }

  public async restoreAsync(id: string): Promise<void> {
    await this.history.changeGroupsAsync(groups => {
      const group: StoredTabGroup | undefined = this.deleted.get(id);
      if (!Object.isUndefined(group))
        groups.keep(group);
    });
    this.deleted.delete(id);
  }

  // As the person starts to clear any of the history.
  public forgetDeleted(): void {
    this.deleted.clear();
  }

  // The history takes what the person clears out of the groups in its own turn. A group that closes meanwhile still shows it, so it goes once more.
  public async takeOutAsync(change: (groups: TabGroupStore) => void): Promise<void> {
    await this.history.changeGroupsAsync(groups => {
      this.forgetDeleted();
      change(groups);
    });
  }

  // What the window was opening stays in its group, for the next window that asks.
  public closeWindow(closure: ClientClosure): void {
    for (const [id, opening] of [...this.openings].filter(([, t]) => t.holder.isClosedBy(closure))) {
      this.openings.delete(id);
      for (const instance of opening.instances)
        this.drop(instance);
    }
  }
}
