/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { DatabaseHoldStore } from "../../src/services/database-hold-store.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";

describe("DatabaseHoldStore", () => {
  it("keeps each marked page once, which another store on the database reads, until its mark is removed", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase([DatabaseHoldStore.migration]);
    const store: DatabaseHoldStore = new DatabaseHoldStore(database);
    const before: readonly string[] = store.read();

    for (const instance of ["page-2", "page-1", "page-2", "page-3"])
      store.add(instance);
    const marked: readonly string[] = new DatabaseHoldStore(database).read();
    store.remove(["page-2", "page-3", "page-4"]);

    expect([before, marked, store.read()]).toEqual([[], ["page-2", "page-1", "page-3"], ["page-1"]]);
  });

  it("throws when the database fails", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase();
    const store: DatabaseHoldStore = new DatabaseHoldStore(database);

    expect(() => store.read()).toThrow(/no such table/u);
    expect(() => store.add("page-1")).toThrow(/no such table/u);
    expect(() => store.remove(["page-1"])).toThrow(/no such table/u);
  });
});
