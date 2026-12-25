/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageRecord } from "@noldova/browser.protocol";
import { beforeEach, describe, expect, it } from "vitest";

import { DatabasePageStore } from "../../src/services/database-page-store.ts";
import { LastPages } from "../../src/services/last-pages.ts";
import { BrowserContext } from "../fixtures/desktop-fakes.fixture.ts";
import { ScriptedViews } from "../fixtures/scripted-views.fixture.ts";

describe("LastPages", () => {
  let store: DatabasePageStore;

  beforeEach(() => {
    store = new DatabasePageStore(new BrowserContext(new ScriptedViews([])).database);
    store.write(new PageRecord("own-1", "links", "https://example.com/"));
    store.write(new PageRecord("own-2", "links", ""));
    store.write(new PageRecord("chat", "workspace-1", "https://example.com/"));
  });

  it("knows the person's own tabs from before it began, until a window takes each up", () => {
    const pages: LastPages = new LastPages(store);
    store.write(new PageRecord("new", "links", "https://example.com/"));
    pages.take(["own-1", "other"]);

    expect(["own-1", "own-2", "chat", "new"].filter(t => pages.isWaiting(t))).toEqual(["own-2"]);
  });

  it("begins once, and not after a window took up a page", () => {
    const pages: LastPages = new LastPages(store);
    const taken: LastPages = new LastPages(store);
    taken.take([]);

    expect([pages.begin(), pages.begin(), taken.begin()]).toEqual([true, false, false]);
  });
});
