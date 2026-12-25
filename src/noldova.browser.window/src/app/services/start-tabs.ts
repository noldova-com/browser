/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { LastTabChoice } from "../enums/last-tab-choice.ts";
import { StartChoice } from "../enums/start-choice.ts";

// Opens the person's new tab at the window's start, and after its last tab closed, where the settings ask for one.
export class StartTabs {
  private readonly context: IWindowPartContext;
  private readonly openTab: () => void;
  private readonly showUnusedAsync: (pages: readonly string[]) => Promise<boolean>;
  private readonly stopHistory: () => void;
  private readonly stopBookmarks: () => void;
  private isClosed: boolean = false;
  private checks: Promise<void> = Promise.resolve();

  // The second function brings a page's tab that never went anywhere to the front, and answers whether one came back.
  public constructor(context: IWindowPartContext, openTab: () => void, showUnusedAsync: (pages: readonly string[]) => Promise<boolean>) {
    this.context = context;
    this.openTab = openTab;
    this.showUnusedAsync = showUnusedAsync;
    this.stopHistory = context.onDocumentClosed(Resources.historyDocument, () => void this.keepAsync());
    this.stopBookmarks = context.onDocumentClosed(Resources.bookmarksDocument, () => void this.keepAsync());
  }

  // A window of an app that is a browser never starts without a tab, whatever the person chose for the last one's close.
  public startAsync(): Promise<void> {
    if (this.context.readSetting(Resources.startTabsSetting) === StartChoice.LastTabsAndNewTab)
      return this.checkAsync(true);
    return this.context.isBrowserApp ? this.checkAsync(false) : this.keepAsync();
  }

  public keepAsync(): Promise<void> {
    return this.context.readSetting(Resources.lastTabSetting) === LastTabChoice.NewTab ? this.checkAsync(false) : Promise.resolve();
  }

  public close(): void {
    this.isClosed = true;
    this.stopHistory();
    this.stopBookmarks();
  }

  // One check after another, so several tabs that close at once bring one new tab.
  private checkAsync(isAlways: boolean): Promise<void> {
    this.checks = this.checks.then(() => this.checkOnceAsync(isAlways));
    return this.checks;
  }

  // The saved tabs are known only once the window has read its layout, so even a tab that opens beside them waits for that.
  private async checkOnceAsync(isAlways: boolean): Promise<void> {
    let pages: readonly string[] | null;
    let history: readonly string[] | null;
    let bookmarks: readonly string[] | null;
    try {
      [pages, history, bookmarks] = await Promise.all([
        this.context.listOpenDocumentsAsync(Resources.pageDocument),
        this.context.listOpenDocumentsAsync(Resources.historyDocument),
        this.context.listOpenDocumentsAsync(Resources.bookmarksDocument)
      ]);
    }
    catch (error) {
      this.context.log(Resources.formatOpenTabsNotCounted(error));
      return;
    }
    if (this.isClosed || Object.isNull(pages) || Object.isNull(history) || Object.isNull(bookmarks) || (!isAlways && pages.length + history.length + bookmarks.length > 0))
      return;
    // A new tab left unused comes back at the next start, so it is used again instead of one more opening each time.
    if (await this.hasShownUnusedAsync(pages) || this.isClosed)
      return;
    try {
      this.openTab();
    }
    catch (error) {
      this.context.log(Resources.formatNewPageNotOpened(error));
    }
  }

  private async hasShownUnusedAsync(pages: readonly string[]): Promise<boolean> {
    try {
      return await this.showUnusedAsync(pages);
    }
    catch (error) {
      this.context.log(Resources.formatUnusedTabNotShown(error));
      return false;
    }
  }
}
