/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class BrowserEvents {
  public static readonly pageActivity: string = "browser.pageActivity";
  public static readonly iconsCleared: string = "browser.iconsCleared";
  public static readonly pageShares: string = "browser.pageShares";
  public static readonly listedPages: string = "browser.listedPages";
  public static readonly targetSharesChanged: string = "browser.targetSharesChanged";
  public static readonly pageBlocking: string = "browser.pageBlocking";
  public static readonly filterListsChanged: string = "browser.filterListsChanged";
  public static readonly historyChanged: string = "browser.historyChanged";
  public static readonly historyRemoved: string = "browser.historyRemoved";
  public static readonly siteZoomsChanged: string = "browser.siteZoomsChanged";
  public static readonly bookmarksChanged: string = "browser.bookmarksChanged";
  public static readonly closedPagesChanged: string = "browser.closedPagesChanged";
  public static readonly tabGroupsChanged: string = "browser.tabGroupsChanged";
  public static readonly tabGroupsCleared: string = "browser.tabGroupsCleared";
}
