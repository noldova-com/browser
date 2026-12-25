/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { beforeEach, describe, expect, it } from "vitest";

import { AskingPages } from "../../src/services/asking-pages.ts";
import { DatabaseAskingStore } from "../../src/services/database-asking-store.ts";
import { DatabaseHoldStore } from "../../src/services/database-hold-store.ts";
import { DatabasePageStore } from "../../src/services/database-page-store.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";

describe("AskingPages", () => {
  let store: DatabaseAskingStore;
  let pages: AskingPages;
  let told: number;

  beforeEach(() => {
    store = new DatabaseAskingStore(new SqliteModuleDatabase([...DatabasePageStore.migrations, DatabaseHoldStore.migration, DatabaseAskingStore.migration]));
    pages = new AskingPages(store);
    told = 0;
    pages.onChanged(() => told++);
  });

  it("marks a tab once and the tabs opened from it, tells of each change, and finds them again after a restart", () => {
    pages.note(["used"]);
    pages.note(["used"]);
    pages.noteOpening("from-used", "used");
    pages.noteOpening("from-own", "own");

    expect([pages.instances, pages.has("from-used"), pages.has("from-own"), told]).toEqual([["used", "from-used"], true, false, 2]);
    expect(new AskingPages(store).instances).toEqual(["used", "from-used"]);
  });

  it("marks a tab before anyone listens", () => {
    const early: AskingPages = new AskingPages(store);

    early.note(["used"]);

    expect([early.instances, store.read()]).toEqual([["used"], ["used"]]);
  });

  it("forgets a tab that's gone, and tells nothing of one it didn't know", () => {
    pages.note(["used"]);
    pages.forget("used");
    pages.forget("own");

    expect([pages.instances, store.read(), told]).toEqual([[], [], 2]);
  });

  it("marks nothing when the mark can't be written", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase([...DatabasePageStore.migrations, DatabaseHoldStore.migration, DatabaseAskingStore.migration]);
    const failing: AskingPages = new AskingPages(new DatabaseAskingStore(database));
    database.run("DROP TABLE asking_pages");

    expect(() => failing.note(["used"])).toThrow(/no such table/u);
    expect(failing.has("used")).toBe(false);
  });
});
