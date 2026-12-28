/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";

import { ClosedPage } from "@noldova/browser.protocol";
import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { ClosedTab } from "../models/closed-tab.ts";
import { Resources } from "../resources.ts";
import { UnseenTabs } from "./unseen-tabs.ts";

// The closed tab the app's last window closed with, for the next start, with what it is held to.
export class DatabaseLastTabStore {
  public static readonly migrations: readonly Migration[] = [
    { id: Resources.lastTabMigrationId, statements: [Resources.createLastTabTable] },
    { id: Resources.lastTabTimeMigrationId, statements: [Resources.addLastTabTime] }
  ];

  public static readonly openerMigration: Migration = { id: Resources.lastTabOpenerMigrationId, statements: [Resources.addLastTabOpener] };

  public static readonly ledMigration: Migration = { id: Resources.lastTabLedMigrationId, statements: [Resources.addLastTabLed] };

  private readonly database: IModuleDatabase;

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  // An agent may have acted in the tab since the backup a database came back from, so it counts as one it acted in then.
  public read(isRestored: boolean): ClosedTab | null {
    const row: Record<string, unknown> | undefined = this.database.read(Resources.readLastTabStatement);
    if (Object.isUndefined(row))
      return null;
    const image: unknown = row[Resources.imageColumn];
    return new ClosedTab(new ClosedPage(randomUUID(), String(row[Resources.urlColumn]), String(row[Resources.titleColumn]), Object.isString(image) ? image : null,
      Number(row[Resources.ledColumn]) === 1),
      isRestored || Number(row[Resources.heldColumn]) === 1, isRestored || Number(row[Resources.askingColumn]) === 1, Number(row[Resources.closedAtColumn]),
      UnseenTabs.readOpener(row[Resources.openerColumn]));
  }

  public write(tab: ClosedTab): void {
    this.database.run(Resources.writeLastTabStatement, tab.page.url, tab.page.title, tab.page.image, Number(tab.isHeld), Number(tab.isAsking), tab.closedAt, tab.unseenFrom,
      Number(tab.page.isLed));
  }

  public delete(): void {
    this.database.run(Resources.deleteLastTabStatement);
  }
}
