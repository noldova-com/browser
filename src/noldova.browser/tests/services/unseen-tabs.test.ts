/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { TabOpener } from "../../src/enums/tab-opener.ts";
import { UnseenTabs } from "../../src/services/unseen-tabs.ts";
import { SqliteModuleDatabase } from "../fixtures/desktop-fakes.fixture.ts";

describe("UnseenTabs", () => {
  it("keeps who opened each tab over a restart, until the tab is removed", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase([UnseenTabs.migration]);
    const tabs: UnseenTabs = new UnseenTabs(database);
    tabs.add("page-1", TabOpener.Person);
    tabs.add("page-2", TabOpener.Page);
    tabs.add("page-3", TabOpener.Person);
    tabs.remove("page-3");
    tabs.remove("page-4");
    const again: UnseenTabs = new UnseenTabs(database);

    for (const kept of [tabs, again])
      expect(["page-1", "page-2", "page-3", "page-4"].map(t => kept.openerOf(t))).toEqual([TabOpener.Person, TabOpener.Page, null, null]);
  });

  it("takes a tab whose opener it can't read for a page's", () => {
    using database: SqliteModuleDatabase = new SqliteModuleDatabase([UnseenTabs.migration]);
    database.run("INSERT INTO unseen_tabs (instance, opener) VALUES ('page-1', 'Later')");

    expect(new UnseenTabs(database).openerOf("page-1")).toBe(TabOpener.Page);
  });
});
