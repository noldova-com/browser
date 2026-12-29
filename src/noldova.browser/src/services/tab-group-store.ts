/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";

import { ClosedPage, KeptTabGroup, KeptTabGroupListing } from "@noldova/browser.protocol";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { ClosedTab } from "../models/closed-tab.ts";
import { StoredTabGroup } from "../models/stored-tab-group.ts";
import { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";
import { UnseenTabs } from "./unseen-tabs.ts";

// The groups of tabs the person closed, with what each tab was held to. They stay on the disk until the person opens or deletes them, or clears the history.
export class TabGroupStore {
  public static readonly migration: Migration = { id: Resources.tabGroupsMigrationId, statements: [Resources.createTabGroupsTable] };

  private readonly database: IModuleDatabase;
  private readonly tell: () => void;
  // The groups the person deleted since the app started, for taking it back. Clearing any of the history forgets them.
  private readonly deleted: Map<string, StoredTabGroup> = new Map<string, StoredTabGroup>();

  // An agent may have acted in any of the tabs since the backup a database came back from, so each counts as one it acted in then.
  public constructor(database: IModuleDatabase, isRestored: boolean, tell: () => void) {
    this.database = database;
    this.tell = tell;
    if (isRestored)
      for (const group of this.readAll())
        this.write(group.withTabs(group.tabs.map(t => new ClosedTab(t.page, true, true, t.closedAt, t.unseenFrom))));
  }

  // The one closed last comes first.
  public get listing(): KeptTabGroupListing {
    return new KeptTabGroupListing(this.readAll().map(t => new KeptTabGroup(t.id, t.name, t.color, t.tabs.map(u => u.page), t.keptAt)));
  }

  public keep(name: string, color: string, tabs: readonly ClosedTab[]): void {
    this.write(new StoredTabGroup(randomUUID(), name, color, tabs, Date.now()));
    this.tell();
  }

  public find(id: string): StoredTabGroup | null {
    return this.readAll().find(t => t.id === id) ?? null;
  }

  // A tab of a kept group by the instance it had.
  public findTab(instance: string): ClosedTab | null {
    return this.readAll().flatMap(t => t.tabs).find(t => t.page.instance === instance) ?? null;
  }

  // Takes a group out for good, as once it opens again.
  public take(group: StoredTabGroup): void {
    this.erase(group);
    this.tell();
  }

  // Deletes a group, which can come back until the app stops.
  public delete(id: string): void {
    const group: StoredTabGroup | null = this.find(id);
    if (Object.isNull(group))
      return;
    this.take(group);
    this.deleted.set(id, group);
  }

  public restore(id: string): void {
    const group: StoredTabGroup | undefined = this.deleted.get(id);
    if (Object.isUndefined(group))
      return;
    this.write(group);
    this.deleted.delete(id);
    this.tell();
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

  private filter(stays: (tab: ClosedTab) => boolean): void {
    this.deleted.clear();
    const changed: readonly StoredTabGroup[] = this.readAll().filter(t => !t.tabs.every(stays));
    for (const group of changed) {
      const tabs: readonly ClosedTab[] = group.tabs.filter(stays);
      if (tabs.length === 0)
        this.erase(group);
      else
        this.write(group.withTabs(tabs));
    }
    if (changed.length > 0)
      this.tell();
  }

  private erase(group: StoredTabGroup): void {
    this.database.run(Resources.deleteTabGroupStatement, group.id);
  }

  private write({ id, name, color, tabs, keptAt }: StoredTabGroup): void {
    const stored: readonly JsonObject[] = tabs.map(t => ({
      [Resources.pageField]: t.page.toJson(), [Resources.groupHeldField]: t.isHeld, [Resources.groupAskingField]: t.isAsking, [Resources.openerColumn]: t.unseenFrom
    }));
    this.database.run(Resources.writeTabGroupStatement, id, name, color, keptAt, JSON.stringify(stored));
  }

  private readAll(): readonly StoredTabGroup[] {
    return this.database.readAll(Resources.readTabGroupsStatement).map(row => {
      const keptAt: number = Number(row[Resources.keptAtColumn]);
      const tabs: JsonReader = JsonReader.fromValue({ [Resources.groupTabsColumn]: JSON.parse(String(row[Resources.groupTabsColumn])) });
      return new StoredTabGroup(String(row[Resources.idColumn]), String(row[Resources.nameColumn]), String(row[Resources.groupColorColumn]),
        tabs.readObjectArray(Resources.groupTabsColumn).map(t => TabGroupStore.readTab(t, keptAt)), keptAt);
    });
  }

  private static readTab(tab: JsonReader, keptAt: number): ClosedTab {
    return new ClosedTab(ClosedPage.fromJson(tab.readObject(Resources.pageField).toJson()), tab.readBoolean(Resources.groupHeldField), tab.readBoolean(Resources.groupAskingField),
      keptAt, UnseenTabs.readOpener(tab.readNullableString(Resources.openerColumn)));
  }
}
