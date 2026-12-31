/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageRecord } from "@noldova/browser.protocol";
import { ShellClients } from "@noldova/desktop.protocol";
import { RequestContext } from "@noldova/desktop.runtime";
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

  function windowOf(key: string, id: number = 1): RequestContext {
    return new RequestContext(ShellClients.mainProcess, null, new AbortController().signal, 1, id, null, key);
  }

  it("knows the person's own tabs from before it began, until a window takes each up", () => {
    const pages: LastPages = new LastPages(store);
    store.write(new PageRecord("new", "links", "https://example.com/"));
    pages.take(["own-1", "other"], windowOf("main"));

    expect(["own-1", "own-2", "chat", "new"].filter(t => pages.isWaiting(t))).toEqual(["own-2"]);
  });

  it("begins once for each window, also when it opens again, and not after that window took up a page", () => {
    const pages: LastPages = new LastPages(store);
    pages.take([], windowOf("window-3", 3));

    expect([windowOf("main"), windowOf("main"), windowOf("window-2", 2), windowOf("window-2", 4), windowOf("window-3", 3)].map(t => pages.begin([], t))).toEqual([true, false, true, false, false]);
  });

  it("begins no window that opened with a tab that moved to it, and tells that one apart from a window a tab moved to later", () => {
    const pages: LastPages = new LastPages(store);
    const [first, moved, reported]: readonly RequestContext[] = [windowOf("main"), windowOf("window-2", 2), windowOf("window-3", 3)];
    const begun: boolean[] = [pages.begin(["own-1", "own-2"], windowOf("main"))];
    pages.leave("own-1");
    begun.push(pages.begin(["own-1"], windowOf("window-2", 2)));
    pages.leave("own-2");
    pages.take(["own-2"], windowOf("window-3", 3));
    pages.leave("own-2");
    pages.take(["own-2"], windowOf("main"));

    expect([begun, [first, moved, reported].map(t => !Object.isUndefined(t) && pages.hasArrived(t))]).toEqual([[true, false], [false, true, true]]);
  });
});
