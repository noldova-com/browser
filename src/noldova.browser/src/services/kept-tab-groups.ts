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
import { Resources } from "../resources.ts";
import type { History } from "./history.ts";
import type { TabGroupStore } from "./tab-group-store.ts";

type HeldTab = readonly [ClosedTab, string];

// The groups of tabs the person closed, for all windows. A group stays on the disk until the window that opens it says that it has it, so an answer
// that never arrives loses nothing.
export class KeptTabGroups {
  private readonly history: History;
  // Writes the marks of each tab for its new instance, all of them or none.
  private readonly hold: (tabs: readonly HeldTab[]) => void;
  private readonly handOver: (tab: ClosedTab, instance: string, window: RequestContext) => ClosedPage;
  // Drops the marks of an instance that no window ever showed.
  private readonly drop: (instance: string) => void;
  private readonly openings: Map<string, TabGroupOpening> = new Map<string, TabGroupOpening>();
  // The single pages that a window opens from a group, and those a group lost while it opened, by their new instance, until the window shows them.
  private readonly pages: Map<string, TabGroupOpening> = new Map<string, TabGroupOpening>();

  public constructor(history: History, hold: (tabs: readonly HeldTab[]) => void,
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
    // A window that closed while the history was read gets nothing, so the group is free for the next one.
    if (window.signal.aborted || Object.isNull(group) || before?.holder.isOf(window) === false)
      return null;
    const opening: TabGroupOpening = before ?? this.begin(KeptTabGroups.withoutRepeats(group.tabs).map(t => [t, randomUUID()]), window);
    this.openings.set(id, opening);
    return new KeptTabGroup(id, group.name, group.color, opening.pairsOf(group.tabs).map(([tab, instance]) => this.handOver(tab, instance, window)), group.keptAt);
  }

  // The window has the group's tabs, so the group goes. A tab that left the group while it opened may be in no window, so its marks go with this one unless it shows it.
  public async finishAsync(id: string, window: RequestContext): Promise<void> {
    const opening: TabGroupOpening | undefined = this.openings.get(id);
    if (opening?.holder.isOf(window) !== true)
      return;
    const leftOut: readonly (readonly [string, string])[] = await this.history.changeGroupsAsync(groups => {
      const tabs: readonly ClosedTab[] = groups.find(id)?.tabs ?? [];
      groups.remove(id);
      return opening.leftOutOf(tabs);
    });
    // The window may have closed meanwhile, which dropped all of them.
    if (this.openings.get(id) !== opening)
      return;
    this.openings.delete(id);
    for (const [before, fresh] of leftOut)
      this.pages.set(fresh, new TabGroupOpening(opening.holder, new Map<string, string>([[before, fresh]])));
  }

  // The group stays. The window gets the same answer when it asks again before it shows the page.
  public async openPageAsync(instance: string, window: RequestContext): Promise<ClosedPage | null> {
    const tab: ClosedTab | null = await this.history.changeGroupsAsync(groups => groups.findTab(instance));
    if (window.signal.aborted || Object.isNull(tab))
      return null;
    const before: HeldTab | undefined = [...this.pages.values()].filter(t => t.holder.isOf(window)).flatMap(t => t.pairsOf([tab]))[0];
    if (!Object.isUndefined(before))
      return this.handOver(...before, window);
    const fresh: string = randomUUID();
    this.pages.set(fresh, this.begin([[tab, fresh]], window));
    return this.handOver(tab, fresh, window);
  }

  // The window shows the page, or closed it.
  public finishPage(instance: string): void {
    this.pages.delete(instance);
  }

  // Deletes a group, which can come back until the app stops.
  public deleteAsync(id: string): Promise<void> {
    return this.history.changeGroupsAsync(groups => groups.delete(id));
  }

  // Gives it back, unless it is too old by now.
  public restoreAsync(id: string): Promise<void> {
    return this.history.changeGroupsAsync(groups => groups.restore(id, Date.now() - Resources.keptHistoryMilliseconds));
  }

  // As the person starts to clear any of the history.
  public forgetDeleted(): void {
    this.history.forgetDeletedGroups();
  }

  // The history takes what the person clears out of the groups in its own turn. A group that closes meanwhile still shows it, so it goes once more.
  public async takeOutAsync(change: (groups: TabGroupStore) => void): Promise<void> {
    try {
      await this.history.changeGroupsAsync(groups => {
        this.forgetDeleted();
        change(groups);
      });
    }
    finally {
      // A change that failed leaves the deleted ones as they were.
      this.forgetDeleted();
    }
  }

  // What the window was opening stays in its group, for the next window that asks.
  public closeWindow(closure: ClientClosure): void {
    for (const openings of [this.openings, this.pages])
      for (const [id, opening] of [...openings].filter(([, t]) => t.holder.isClosedBy(closure))) {
        openings.delete(id);
        for (const instance of opening.instances)
          this.drop(instance);
      }
  }

  private begin(tabs: readonly HeldTab[], window: RequestContext): TabGroupOpening {
    this.hold(tabs);
    return new TabGroupOpening(new PageHolder(window), new Map<string, string>(tabs.map(([tab, fresh]) => [tab.page.instance, fresh])));
  }

  // Each tab once, so no mark is written for an instance that no window hears of.
  private static withoutRepeats(tabs: readonly ClosedTab[]): readonly ClosedTab[] {
    return [...new Map<string, ClosedTab>(tabs.map(t => [t.page.instance, t])).values()];
  }
}
