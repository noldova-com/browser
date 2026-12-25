/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";

// The tabs an agent has controlled and those opened from one, by their instance, so the person is asked again there after a restart too.
export class DatabaseAskingStore {
  // The tabs an agent had already controlled when the table is made count as well.
  public static readonly migration: Migration = { id: Resources.askingPagesMigrationId, statements: Resources.askingPagesTable };

  private readonly database: IModuleDatabase;

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  public read(): readonly string[] {
    return this.database.readAll(Resources.readAskingPagesStatement).map(t => String(t[Resources.instanceColumn]));
  }

  public add(instance: string): void {
    this.database.run(Resources.insertAskingPageStatement, instance);
  }

  // Every tab with a record.
  public addAll(): void {
    this.database.run(Resources.insertAllAskingPagesStatement);
  }

  public remove(instance: string): void {
    this.database.run(Resources.deleteAskingPageStatement, instance);
  }
}
