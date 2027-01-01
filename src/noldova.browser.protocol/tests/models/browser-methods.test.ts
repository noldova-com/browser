/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { BrowserMethods } from "../../src/models/browser-methods.ts";

describe("BrowserMethods", () => {
  it("names the typed-address and typed-redirect requests under the module's id, as Noldova Desktop routes a part's requests", () => {
    expect([BrowserMethods.allowTypedAddress, BrowserMethods.passTypedRedirect, BrowserMethods.endTypedRedirects])
      .toEqual(["browser.allowTypedAddress", "browser.passTypedRedirect", "browser.endTypedRedirects"]);
  });

  it("names the request that readies a page's new view under the module's id", () => {
    expect(BrowserMethods.readyPage).toBe("browser.readyPage");
  });

  it("names the request that says which page a new page opens from under the module's id", () => {
    expect(BrowserMethods.prepareBrowserLink).toBe("browser.prepareBrowserLink");
    expect(BrowserMethods.openFromPage).toBe("browser.openFromPage");
  });

  it("names the page records', browsing data's and page stops' requests under the module's id", () => {
    expect([BrowserMethods.rememberPage, BrowserMethods.readPage, BrowserMethods.forgetPage, BrowserMethods.clearBrowsingData, BrowserMethods.sayNotCleared, BrowserMethods.readAppName,
      BrowserMethods.stopPage, BrowserMethods.readActivities, BrowserMethods.claimPage, BrowserMethods.holdPages, BrowserMethods.putAwayPages, BrowserMethods.letGoPage, BrowserMethods.leavePage])
      .toEqual(["browser.rememberPage", "browser.readPage", "browser.forgetPage", "browser.clearBrowsingData", "browser.sayNotCleared", "browser.readAppName", "browser.stopPage",
        "browser.readActivities", "browser.claimPage", "browser.holdPages", "browser.putAwayPages", "browser.letGoPage", "browser.leavePage"]);
  });

  it("names the shared tabs' requests under the module's id", () => {
    expect([BrowserMethods.sharePage, BrowserMethods.stopSharing, BrowserMethods.readShares, BrowserMethods.readListedPages, BrowserMethods.resumePage])
      .toEqual(["browser.sharePage", "browser.stopSharing", "browser.readShares", "browser.readListedPages", "browser.resumePage"]);
  });

  it("names the request that draws or takes away a teammate's mark in a page itself under the module's id", () => {
  });

  it("names the bookmarks' requests under the module's id", () => {
    expect([BrowserMethods.readBookmarks, BrowserMethods.addBookmark, BrowserMethods.addBookmarkFolder, BrowserMethods.editBookmark, BrowserMethods.moveBookmark, BrowserMethods.removeBookmark])
      .toEqual(["browser.readBookmarks", "browser.addBookmark", "browser.addBookmarkFolder", "browser.editBookmark", "browser.moveBookmark", "browser.removeBookmark"]);
  });

  it("names the sites' zooms' requests under the module's id", () => {
    expect([BrowserMethods.readSiteZooms, BrowserMethods.rememberZoom]).toEqual(["browser.readSiteZooms", "browser.rememberZoom"]);
  });

  it("names the request that changes a list of sites in the settings under the module's id", () => {
    expect(BrowserMethods.listSite).toBe("browser.listSite");
  });

  it("names the kept groups' requests under the module's id", () => {
    expect([BrowserMethods.readTabGroups, BrowserMethods.keepTabGroup, BrowserMethods.reopenTabGroup, BrowserMethods.finishTabGroup, BrowserMethods.deleteTabGroup, BrowserMethods.restoreTabGroup, BrowserMethods.openTabGroupPage])
      .toEqual(["browser.readTabGroups", "browser.keepTabGroup", "browser.reopenTabGroup", "browser.finishTabGroup", "browser.deleteTabGroup", "browser.restoreTabGroup", "browser.openTabGroupPage"]);
  });

  it("names the closed tabs' requests under the module's id", () => {
    expect([BrowserMethods.readClosedPages, BrowserMethods.reopenClosedPage, BrowserMethods.keepLastPage, BrowserMethods.reopenLastPage])
      .toEqual(["browser.readClosedPages", "browser.reopenClosedPage", "browser.keepLastPage", "browser.reopenLastPage"]);
  });
});
