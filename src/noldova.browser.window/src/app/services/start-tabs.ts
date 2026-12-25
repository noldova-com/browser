/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";

// Opens the person's new tab at the window's start, and after its last tab closed, where the settings ask for one.
export class StartTabs {
  private static readonly documents: readonly string[] = [Resources.pageDocument, Resources.historyDocument, Resources.bookmarksDocument];
  private readonly context: IWindowPartContext;
  private readonly openTab: () => void;
  private readonly stopHistory: () => void;
  private readonly stopBookmarks: () => void;
  private isClosed: boolean = false;
  private checks: Promise<void> = Promise.resolve();

  public constructor(context: IWindowPartContext, openTab: () => void) {
    this.context = context;
    this.openTab = openTab;
    this.stopHistory = context.onDocumentClosed(Resources.historyDocument, () => void this.keepAsync());
    this.stopBookmarks = context.onDocumentClosed(Resources.bookmarksDocument, () => void this.keepAsync());
  }

  public startAsync(): Promise<void> {
    return this.context.readSetting(Resources.startTabsSetting) === Resources.newTabChoice ? this.checkAsync(true) : this.keepAsync();
  }

  public keepAsync(): Promise<void> {
    return this.context.readSetting(Resources.lastTabSetting) === Resources.newTabChoice ? this.checkAsync(false) : Promise.resolve();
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
    let open: readonly (readonly string[] | null)[];
    try {
      open = await Promise.all(StartTabs.documents.map(t => this.context.listOpenDocumentsAsync(t)));
    }
    catch (error) {
      this.context.log(Resources.formatOpenTabsNotCounted(error));
      return;
    }
    if (this.isClosed || open.includes(null) || (!isAlways && open.some(t => !Object.isNull(t) && t.length > 0)))
      return;
    try {
      this.openTab();
    }
    catch (error) {
      this.context.log(Resources.formatNewPageNotOpened(error));
    }
  }
}
