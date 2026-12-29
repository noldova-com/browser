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
import { UnsavedTabGroups } from "./unsaved-tab-groups.ts";
import { UnseenTabs } from "./unseen-tabs.ts";

// The groups of tabs the person closed, with what each tab was held to: in the history's file, and in memory those closed while saving is off. The caller wraps a change in a
// transaction.
export class TabGroupStore {
  private readonly database: Pick<MigratedDatabase, "readAll" | "run">;
  private readonly unsaved: UnsavedTabGroups;
  private readonly isSaving: boolean;
  private isChangedValue: boolean = false;
  private hasRemovedValue: boolean = false;

  public constructor(database: Pick<MigratedDatabase, "readAll" | "run">, unsaved: UnsavedTabGroups = new UnsavedTabGroups(), isSaving: boolean = true) {
    this.database = database;
    this.unsaved = unsaved;
    this.isSaving = isSaving;
  }

  public get isChanged(): boolean {
    return this.isChangedValue;
  }

  // Whether the file may still hold something that was taken out here.
  public get hasRemoved(): boolean {
    return this.hasRemovedValue;
  }

  // The one closed last comes first.
  public list(): readonly StoredTabGroup[] {
    return [...this.unsaved.list(), ...this.listSaved()].sort((a, b) => b.keptAt - a.keptAt);
  }

  public find(id: string): StoredTabGroup | null {
    return this.list().find(t => t.id === id) ?? null;
  }

  // A tab of a kept group by the instance it had.
  public findTab(instance: string): ClosedTab | null {
    return this.list().flatMap(t => t.tabs).find(t => t.page.instance === instance) ?? null;
  }

  // One that is too large goes without its icons. The oldest groups make room for it, so all of them always fit in one answer to a window.
  public keep(group: StoredTabGroup): void {
    const kept: StoredTabGroup = TabGroupStore.lengthOf(group) > Resources.maximumTabGroupLength ? TabGroupStore.withoutIcons(group) : group;
    if (TabGroupStore.lengthOf(kept) > Resources.maximumTabGroupLength)
      throw new TabGroupTooLargeException();
    this.write(kept);
    this.isChangedValue = true;
    let length: number = 0;
    let count: number = 0;
    for (const one of [kept, ...this.list().filter(t => t.id !== kept.id)]) {
      count += 1;
      length += TabGroupStore.lengthOf(one);
      if (count > Resources.maximumTabGroups || length > Resources.maximumTabGroupsLength)
        this.remove(one.id);
    }
  }

  public remove(id: string): void {
    this.isChangedValue = true;
    if (this.unsaved.delete(id))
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

  // Those closed before then.
  public clean(since: number): void {
    this.filter(t => t.closedAt >= since);
  }

  private filter(stays: (tab: ClosedTab) => boolean): void {
    for (const group of this.list()) {
      const tabs: readonly ClosedTab[] = group.tabs.filter(stays);
      if (tabs.length === group.tabs.length)
        continue;
      if (tabs.length === 0)
        this.remove(group.id);
      else if (group.isUnsaved) {
        this.unsaved.set(group.withTabs(tabs));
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
    if (group.isUnsaved || !this.isSaving) {
      this.unsaved.set(group);
      return;
    }
    // A file that started over gives the numbers again.
    const number: number | null = this.listSaved().some(t => t.number === group.number) ? null : group.number;
    this.database.run(Resources.addTabGroupStatement, number, group.id, group.name, group.color, group.keptAt, TabGroupStore.format(group.tabs));
  }

  private noteRemoval(): void {
    this.database.run(Resources.noteRemovalStatement);
    this.isChangedValue = true;
    this.hasRemovedValue = true;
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
