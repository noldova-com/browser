/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserEvents } from "../../src/models/browser-events.ts";

describe("BrowserEvents", () => {
  it("names the page activity event under the module's id, as Noldova Desktop routes a part's events", () => {
    expect(BrowserEvents.pageActivity).toBe("browser.pageActivity");
  });

  it("names the event of the sites' zooms under the module's id", () => {
    expect(BrowserEvents.siteZoomsChanged).toBe("browser.siteZoomsChanged");
  });

  it("names the event of entries removed from the history under the module's id", () => {
    expect(BrowserEvents.historyRemoved).toBe("browser.historyRemoved");
  });

  it("names the events of the kept groups under the module's id", () => {
    expect([BrowserEvents.tabGroupsChanged, BrowserEvents.tabGroupsCleared]).toEqual(["browser.tabGroupsChanged", "browser.tabGroupsCleared"]);
  });

  it("names the shared tabs' event under the module's id", () => {
    expect(BrowserEvents.iconsCleared).toBe("browser.iconsCleared");
    expect(BrowserEvents.pageShares).toBe("browser.pageShares");
    expect(BrowserEvents.listedPages).toBe("browser.listedPages");
  });
});
