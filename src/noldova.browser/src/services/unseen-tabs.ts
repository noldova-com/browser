/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { TabOpener } from "../enums/tab-opener.ts";
import { Resources } from "../resources.ts";

// The person's own tabs that have shown no page yet, such as one opened behind, with who opened each. Kept on the disk, so the first page such a tab shows after a restart
// is a new visit, and a page's own where a page opened the tab by itself.
export class UnseenTabs {
  public static readonly migration: Migration = { id: Resources.unseenTabsMigrationId, statements: [Resources.createUnseenTabsTable] };

  private readonly database: IModuleDatabase;
  private readonly openers: Map<string, TabOpener>;

  public constructor(database: IModuleDatabase) {
    this.database = database;
    this.openers = new Map<string, TabOpener>(database.readAll(Resources.readUnseenTabsStatement)
      .map(t => [String(t[Resources.instanceColumn]), UnseenTabs.readOpener(t[Resources.openerColumn]) ?? TabOpener.Page]));
  }

  // Null for a tab that showed a page, and one it doesn't know.
  public openerOf(instance: string): TabOpener | null {
    return this.openers.get(instance) ?? null;
  }

  public add(instance: string, opener: TabOpener): void {
    this.database.run(Resources.writeUnseenTabStatement, instance, opener);
    this.openers.set(instance, opener);
  }

  public remove(instance: string): void {
    if (!this.openers.has(instance))
      return;
    this.database.run(Resources.deleteUnseenTabStatement, instance);
    this.openers.delete(instance);
  }

  public static readOpener(value: unknown): TabOpener | null {
    return Object.values(TabOpener).find(t => t === value) ?? null;
  }
}
