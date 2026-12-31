/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPage } from "@noldova/browser.protocol";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import type { MigratedDatabase } from "@noldova/desktop.runtime";

import { TabGroupTooLargeException } from "../exceptions/tab-group-too-large.exception.ts";
import { ClosedTab } from "../models/closed-tab.ts";
import { StoredTabGroup } from "../models/stored-tab-group.ts";
import { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";
import { TabGroupMemory } from "./tab-group-memory.ts";
import { UnseenTabs } from "./unseen-tabs.ts";

// The groups of tabs the person closed, with what each tab was held to: in the history's file, and in memory those closed while saving is off. A change goes
// through `transact`.
export class TabGroupStore {
  private readonly database: Pick<MigratedDatabase, "readAll" | "run" | "transaction">;
  private readonly memory: TabGroupMemory;
  private readonly isSaving: boolean;
  private isChangedValue: boolean = false;
  private hasRemovedValue: boolean = false;

  public constructor(database: Pick<MigratedDatabase, "readAll" | "run" | "transaction">, memory: TabGroupMemory = new TabGroupMemory(), isSaving: boolean = true) {
    this.database = database;
    this.memory = memory;
    this.isSaving = isSaving;
  }

  public get isChanged(): boolean {
    return this.isChangedValue;
  }

  // Whether the file may still hold something that was taken out here.
  public get hasRemoved(): boolean {
    return this.hasRemovedValue;
  }

  // Changes the file and the memory, both or neither.
  public transact<T>(change: () => T & ([T] extends [PromiseLike<unknown>] ? never : unknown)): T {
    return this.memory.change(() => this.database.transaction<T>(change));
  }

  // The one closed last comes first.
  public list(): readonly StoredTabGroup[] {
    return [...this.memory.list(), ...this.listSaved()].sort((a, b) => b.keptAt - a.keptAt);
  }

  public find(id: string): StoredTabGroup | null {
    return this.list().find(t => t.id === id) ?? null;
  }

  // The ids of the deleted groups that can still come back.
  public listRestorable(since: number): readonly string[] {
    return this.memory.listDeleted().filter(t => t.keptAt >= since).map(t => t.id);
  }

  // A tab of a kept group by the instance it had.
  public findTab(instance: string): ClosedTab | null {
    return this.list().flatMap(t => t.tabs).find(t => t.page.instance === instance) ?? null;
  }

  // One that is too large goes without its icons. The oldest groups in the same place make room for it, those in the file or those in memory, so
  // all of them always fit in one answer to a window. One that comes back goes where it was, at its place among the others, and may be the one that has to go.
  public keep(group: StoredTabGroup): void {
    const kept: StoredTabGroup = TabGroupStore.lengthOf(group) > Resources.maximumTabGroupLength ? TabGroupStore.withoutIcons(group) : group;
    if (TabGroupStore.lengthOf(kept) > Resources.maximumTabGroupLength)
      throw new TabGroupTooLargeException();
    const isNew: boolean = Object.isNull(kept.number);
    const isInMemory: boolean = kept.isUnsaved || isNew && !this.isSaving;
    if (isInMemory)
      this.memory.set(kept);
    else
      this.write(kept);
    this.isChangedValue = true;
    const listed: readonly StoredTabGroup[] = isInMemory ? this.memory.list() : this.listSaved();
    // The clock may have gone back since the others closed.
    for (const { id } of TabGroupStore.excessOf(isNew ? [kept, ...listed.filter(t => t.id !== kept.id)] : listed))
      this.remove(id);
  }

  // Deletes a group, which can come back while the runtime part runs, as one of the last that were deleted. Returns whether it can.
  public delete(id: string): boolean {
    const group: StoredTabGroup | null = this.find(id);
    if (!Object.isNull(group)) {
      this.remove(id);
      this.memory.addDeleted(group);
      for (const one of TabGroupStore.excessOf(this.memory.listDeleted()))
        this.memory.removeDeleted(one.id);
    }
    return this.memory.listDeleted().some(t => t.id === id);
  }

  // Gives a deleted group back, unless it closed before then. Returns whether it is kept now.
  public restore(id: string, since: number): boolean {
    this.cleanDeleted(since);
    const group: StoredTabGroup | undefined = this.memory.listDeleted().find(t => t.id === id);
    if (!Object.isUndefined(group)) {
      this.keep(group);
      this.memory.removeDeleted(id);
    }
    return !Object.isNull(this.find(id));
  }

  public remove(id: string): void {
    this.isChangedValue = true;
    if (this.memory.delete(id))
      return;
    this.database.run(Resources.deleteTabGroupStatement, id);
    this.noteRemoval();
  }

  // The address is the one the history keeps for a page, which can lack a part of the tab's own, such as the one after `#`.
  public removePage(url: string): void {
    this.filter(t => Visit.read(t.page.url, 0)?.url !== url);
  }

  public removeSite(host: string): void {
    this.filter(t => URL.parse(t.page.url)?.host !== host);
  }

  // Those closed since then, or all of them without a time.
  public clear(since: number | null): void {
    this.filter(t => !Object.isNull(since) && t.closedAt < since);
  }

  // Those closed before then, also among the deleted ones.
  public clean(since: number): void {
    this.filter(t => t.closedAt >= since);
    if (this.cleanDeleted(since))
      this.isChangedValue = true;
  }

  // Returns whether any was that old.
  private cleanDeleted(since: number): boolean {
    const old: readonly StoredTabGroup[] = this.memory.listDeleted().filter(t => t.keptAt < since);
    for (const { id } of old)
      this.memory.removeDeleted(id);
    return old.length > 0;
  }

  private filter(stays: (tab: ClosedTab) => boolean): void {
    for (const group of this.list()) {
      const tabs: readonly ClosedTab[] = group.tabs.filter(stays);
      if (tabs.length === group.tabs.length)
        continue;
      if (tabs.length === 0)
        this.remove(group.id);
      else if (group.isUnsaved) {
        this.memory.set(group.withTabs(tabs));
        this.isChangedValue = true;
      }
      else {
        this.database.run(Resources.writeTabGroupTabsStatement, TabGroupStore.format(tabs), group.id);
        this.noteRemoval();
      }
    }
  }

  private listSaved(): readonly StoredTabGroup[] {
    return this.database.readAll(Resources.readTabGroupsStatement).map(row => {
      const keptAt: number = Number(row[Resources.keptAtColumn]);
      const tabs: JsonReader = JsonReader.fromValue({ [Resources.groupTabsColumn]: JSON.parse(String(row[Resources.groupTabsColumn])) });
      return new StoredTabGroup(Number(row[Resources.groupNumberColumn]), String(row[Resources.idColumn]), String(row[Resources.nameColumn]), String(row[Resources.groupColorColumn]),
        tabs.readObjectArray(Resources.groupTabsColumn).map(t => TabGroupStore.readTab(t, keptAt)), keptAt);
    });
  }

  private write(group: StoredTabGroup): void {
    // A file that started over gives the numbers again.
    const number: number | null = this.listSaved().some(t => t.number === group.number) ? null : group.number;
    this.database.run(Resources.addTabGroupStatement, number, group.id, group.name, group.color, group.keptAt, TabGroupStore.format(group.tabs));
  }

  private noteRemoval(): void {
    this.database.run(Resources.noteRemovalStatement);
    this.isChangedValue = true;
    this.hasRemovedValue = true;
  }

  // Those beyond the limits. The groups come in the order in which they stay.
  private static excessOf(groups: readonly StoredTabGroup[]): readonly StoredTabGroup[] {
    let length: number = 0;
    return groups.filter((t, index) => {
      length += TabGroupStore.lengthOf(t);
      return index >= Resources.maximumTabGroups || length > Resources.maximumTabGroupsLength;
    });
  }

  private static withoutIcons(group: StoredTabGroup): StoredTabGroup {
    return group.withTabs(group.tabs.map(({ page: { instance, url, title, isLed }, isHeld, isAsking, closedAt, unseenFrom }) =>
      new ClosedTab(new ClosedPage(instance, url, title, null, isLed), isHeld, isAsking, closedAt, unseenFrom)));
  }

  private static lengthOf({ name, color, tabs }: Pick<StoredTabGroup, "name" | "color" | "tabs">): number {
    return JSON.stringify([name, color]).length + TabGroupStore.format(tabs).length;
  }

  private static format(tabs: readonly ClosedTab[]): string {
    const stored: readonly JsonObject[] = tabs.map(t => ({
      [Resources.pageField]: t.page.toJson(), [Resources.groupHeldField]: t.isHeld, [Resources.groupAskingField]: t.isAsking, [Resources.openerColumn]: t.unseenFrom
    }));
    return JSON.stringify(stored);
  }

  private static readTab(tab: JsonReader, keptAt: number): ClosedTab {
    return new ClosedTab(ClosedPage.fromJson(tab.readObject(Resources.pageField).toJson()), tab.readBoolean(Resources.groupHeldField), tab.readBoolean(Resources.groupAskingField),
      keptAt, UnseenTabs.readOpener(tab.readNullableString(Resources.openerColumn)));
  }
}
