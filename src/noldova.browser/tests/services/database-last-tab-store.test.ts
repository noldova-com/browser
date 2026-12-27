/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPage } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { TabOpener } from "../../src/enums/tab-opener.ts";
import { ClosedTab } from "../../src/models/closed-tab.ts";
import { DatabaseLastTabStore } from "../../src/services/database-last-tab-store.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";

describe("DatabaseLastTabStore", () => {
  function tabOf(url: string, image: string | null, isHeld: boolean, isAsking: boolean, unseenFrom: TabOpener | null = null): ClosedTab {
    return new ClosedTab(new ClosedPage("page-1", url, "Example", image), isHeld, isAsking, 5, unseenFrom);
  }

  function describeTab(tab: ClosedTab | null): readonly unknown[] {
    return Object.isNull(tab) ? [] : [tab.page.url, tab.page.title, tab.page.image, tab.isHeld, tab.isAsking, tab.closedAt, tab.unseenFrom];
  }

  it("keeps one tab with its icon and its marks until it's deleted, and reads it under a new instance", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase([...DatabaseLastTabStore.migrations, DatabaseLastTabStore.openerMigration, DatabaseLastTabStore.ledMigration]);
    const store: DatabaseLastTabStore = new DatabaseLastTabStore(database);
    const none: ClosedTab | null = store.read(false);
    store.write(tabOf("https://example.com/a", "data:image/png;base64,iVBORw0KGgo=", true, false, TabOpener.Page));
    const first: ClosedTab | null = store.read(false);
    store.write(tabOf("https://example.com/b", null, false, true));
    const second: ClosedTab | null = store.read(false);
    store.delete();

    expect([none, describeTab(first), describeTab(second), store.read(false)])
      .toEqual([null, ["https://example.com/a", "Example", "data:image/png;base64,iVBORw0KGgo=", true, false, 5, TabOpener.Page], ["https://example.com/b", "Example", null, false, true, 5, null], null]);
    expect(first?.page.instance).not.toBe("page-1");
  });

  it("keeps whether a page led the tab to its address, and says so of none an earlier version kept", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase([...DatabaseLastTabStore.migrations, DatabaseLastTabStore.openerMigration]);
    database.run("INSERT INTO last_tab (id, url, title, image, held, asking) VALUES (1, 'http://127.0.0.1:1455/', 'Tool', NULL, 0, 0)");
    for (const statement of DatabaseLastTabStore.ledMigration.statements)
      database.run(statement);
    const store: DatabaseLastTabStore = new DatabaseLastTabStore(database);
    const earlier: boolean | undefined = store.read(false)?.page.isLed;
    store.write(new ClosedTab(new ClosedPage("page-1", "http://127.0.0.1:1455/", "Tool", null, true), false, false, 5, null));

    expect([earlier, store.read(false)?.page.isLed]).toEqual([false, true]);
  });

  it("reads a tab from a restored database as one an agent acted in", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase([...DatabaseLastTabStore.migrations, DatabaseLastTabStore.openerMigration, DatabaseLastTabStore.ledMigration]);
    const store: DatabaseLastTabStore = new DatabaseLastTabStore(database);
    store.write(tabOf("https://example.com/a", null, false, false));

    expect(describeTab(store.read(true))).toEqual(["https://example.com/a", "Example", null, true, true, 5, null]);
  });
});
