/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir, rm } from "node:fs/promises";
import path from "node:path";

import { MigratedDatabase, type Migration } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";

// The history's file, which the module opens itself, so no copy before an update and no daily backup holds what the person removes from it.
export class HistoryDatabase extends MigratedDatabase {
  public static readonly migrations: readonly Migration[] = [{ id: Resources.historyMigrationId, statements: Resources.historyTables }];

  // A copy made before a change of the tables goes as soon as the change is done, and so does what was left of an unreadable file.
  public static async openAsync(folder: string, migrations: readonly Migration[] = HistoryDatabase.migrations): Promise<HistoryDatabase> {
    const [connection, applied] = await MigratedDatabase.migrateAsync(path.join(folder, Resources.historyFile), Resources.historyName, migrations,
      path.join(folder, Resources.historyCopiesFolder), Resources.historyOwner, new Date(), process.stderr, []);
    const database: HistoryDatabase = new HistoryDatabase(connection, applied);
    try {
      await HistoryDatabase.removeCopiesAsync(folder);
      database.backgroundSaves.start();
      return database;
    }
    catch (error) {
      database.close();
      throw error;
    }
  }

  // The database must be closed.
  public static async deleteAsync(folder: string): Promise<void> {
    await Promise.all(Resources.historyFileSuffixes.map(t => rm(path.join(folder, `${Resources.historyFile}${t}`), { force: true })));
    await HistoryDatabase.removeCopiesAsync(folder);
  }

  // Whether SQLite, or what failed because of it, says that the file is damaged.
  public static isDamage(error: unknown): boolean {
    for (let cause: unknown = error; cause instanceof Error; cause = cause.cause)
      if (Resources.databaseCodeField in cause && Resources.damageCodes.includes(Number(cause[Resources.databaseCodeField]) % Resources.databaseCodeModulus))
        return true;
    return false;
  }

  private static async removeCopiesAsync(folder: string): Promise<void> {
    const names: readonly string[] = (await readdir(folder)).filter(t => t === Resources.historyCopiesFolder || t.startsWith(Resources.historyUnreadablePrefix));
    await Promise.all(names.map(t => rm(path.join(folder, t), { recursive: true, force: true })));
  }
}
