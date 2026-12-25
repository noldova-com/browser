/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { DatabaseAskingStore } from "../../src/services/database-asking-store.ts";
import { DatabaseHoldStore } from "../../src/services/database-hold-store.ts";
import { DatabasePageStore } from "../../src/services/database-page-store.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";

describe("DatabaseAskingStore", () => {
  const before: readonly (typeof DatabaseHoldStore.migration)[] = [...DatabasePageStore.migrations, DatabasePageStore.imageMigration, DatabaseHoldStore.migration];

  function readWith(database: SqliteModuleDatabase, instance: string, agentName: string | null): void {
    database.run("INSERT INTO pages (instance, profile_key, url, agent_name) VALUES (?, 'links', 'https://example.com/', ?)", instance, agentName);
  }

  it("starts with the tabs an agent used before and those held for one, and with no other", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase(before);
    readWith(database, "used", "Agent");
    readWith(database, "own", null);
    new DatabaseHoldStore(database).add("held");
    for (const statement of DatabaseAskingStore.migration.statements)
      database.run(statement);

    expect([...new DatabaseAskingStore(database).read()].sort()).toEqual(["held", "used"]);
  });

  it("keeps each tab once until it's removed, and takes every tab with a record", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase([...before, DatabaseAskingStore.migration]);
    const store: DatabaseAskingStore = new DatabaseAskingStore(database);
    for (const instance of ["page-2", "page-1", "page-2"])
      store.add(instance);
    store.remove("page-2");
    const kept: readonly string[] = new DatabaseAskingStore(database).read();
    readWith(database, "page-3", null);
    store.addAll();

    expect([kept, store.read()]).toEqual([["page-1"], ["page-1", "page-3"]]);
  });
});
