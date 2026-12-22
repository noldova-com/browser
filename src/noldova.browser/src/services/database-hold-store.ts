/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleDatabase, Migration } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";

// The person's tabs that keep to the workspace's sites because of an agent, by their instance, so a restart of the runtime part or of the app
// opens none of them. A tab may be marked before its record is written, so the marks have a table of their own.
export class DatabaseHoldStore {
  public static readonly migration: Migration = { id: Resources.heldPagesMigrationId, statements: [Resources.createHeldPagesTable] };

  private readonly database: IModuleDatabase;

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  public read(): readonly string[] {
    return this.database.readAll(Resources.readHeldPagesStatement).map(t => String(t[Resources.instanceColumn]));
  }

  public add(instance: string): void {
    this.database.run(Resources.insertHeldPageStatement, instance);
  }

  public remove(instances: Iterable<string>): void {
    for (const instance of instances)
      this.database.run(Resources.deleteHeldPageStatement, instance);
  }
}
