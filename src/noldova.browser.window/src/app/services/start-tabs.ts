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
import { OpenTabs } from "../models/open-tabs.ts";

// Opens the person's new tab at the window's start, and after its last tab closed, where the settings ask for one.
export class StartTabs {
  private readonly context: IWindowPartContext;
  private readonly openTab: () => void;
  private readonly showUnusedAsync: (pages: readonly string[]) => Promise<boolean>;
  private readonly reopenLastAsync: () => Promise<boolean>;
  private readonly settleArrivalsAsync: () => Promise<void>;
  private readonly stopHistory: () => void;
  private readonly stopBookmarks: () => void;
  private isClosed: boolean = false;
  private checks: Promise<void> = Promise.resolve();

  // The second function brings a page's tab that never went anywhere to the front, and the third the tab the app's last window closed with last time; each
  // answers whether one came back. The last function waits for the tabs that are about to open.
  public constructor(context: IWindowPartContext, openTab: () => void, showUnusedAsync: (pages: readonly string[]) => Promise<boolean>, reopenLastAsync: () => Promise<boolean>,
    settleArrivalsAsync: () => Promise<void>) {
    this.context = context;
    this.openTab = openTab;
    this.showUnusedAsync = showUnusedAsync;
    this.reopenLastAsync = reopenLastAsync;
    this.settleArrivalsAsync = settleArrivalsAsync;
    this.stopHistory = context.onDocumentClosed(Resources.historyDocument, () => void this.keepAsync());
    this.stopBookmarks = context.onDocumentClosed(Resources.bookmarksDocument, () => void this.keepAsync());
  }

  // A window of an app that is a browser never starts without a tab, whatever the person chose for the last one's close.
  public startAsync(): Promise<void> {
    if (this.context.readSetting(Resources.startTabsSetting) === StartChoice.LastTabsAndNewTab)
      return this.checkAsync(true, true);
    return this.context.isBrowserApp ? this.checkAsync(false, true) : this.keepAsync();
  }

  public keepAsync(): Promise<void> {
    return this.context.readSetting(Resources.lastTabSetting) === LastTabChoice.NewTab ? this.checkAsync(false, false) : Promise.resolve();
  }

  public close(): void {
    this.isClosed = true;
    this.stopHistory();
    this.stopBookmarks();
  }

  // One check after another, so several tabs that close at once bring one new tab.
  private checkAsync(isAlways: boolean, isStart: boolean): Promise<void> {
    this.checks = this.checks.then(() => this.checkOnceAsync(isAlways, isStart));
    return this.checks;
  }

  // The saved tabs are known only once the window has read its layout, so even a tab that opens beside them waits for that.
  private async checkOnceAsync(isAlways: boolean, isStart: boolean): Promise<void> {
    let open: OpenTabs | null = await this.countAsync();
    if (this.isClosed || Object.isNull(open))
      return;
    let hasTabs: boolean = open.hasAny;
    if (!hasTabs && isStart) {
      hasTabs = await this.hasReopenedLastAsync();
      if (!hasTabs) {
        // The person or a link may have opened a tab while the last one was asked for.
        await this.settleArrivalsAsync();
        open = await this.countAsync();
        if (Object.isNull(open))
          return;
        hasTabs = open.hasAny;
      }
    }
    if (this.isClosed || (hasTabs && !isAlways))
      return;
    // A new tab left unused comes back at the next start, so it is used again instead of one more opening each time.
    if (await this.hasShownUnusedAsync(open.pages) || this.isClosed)
      return;
    try {
      this.openTab();
    }
    catch (error) {
      this.context.log(Resources.formatNewPageNotOpened(error));
    }
  }

  // Null while the saved tabs aren't known, or when they can't be read.
  private async countAsync(): Promise<OpenTabs | null> {
    try {
      const [pages, history, bookmarks] = await Promise.all([
        this.context.listOpenDocumentsAsync(Resources.pageDocument),
        this.context.listOpenDocumentsAsync(Resources.historyDocument),
        this.context.listOpenDocumentsAsync(Resources.bookmarksDocument)
      ]);
      return Object.isNull(pages) || Object.isNull(history) || Object.isNull(bookmarks) ? null : new OpenTabs(pages, history.length + bookmarks.length);
    }
    catch (error) {
      this.context.log(Resources.formatOpenTabsNotCounted(error));
      return null;
    }
  }

  private async hasReopenedLastAsync(): Promise<boolean> {
    try {
      return await this.reopenLastAsync();
    }
    catch (error) {
      this.context.log(Resources.formatLastTabNotReopened(error));
      return false;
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
