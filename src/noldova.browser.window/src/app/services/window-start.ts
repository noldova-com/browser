/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods, OpenPagesRequest, type PutAwayPages } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { StartChoice } from "../enums/start-choice.ts";
import { PageAnswers } from "./page-answers.ts";
import type { Pages } from "./pages.ts";
import { StartPage } from "./start-page.ts";

// Begins the window's tabs as the setting When the app starts says: the ones from last time, or one tab, for which the runtime part puts those
// among the closed tabs. No page from last time opens before that is settled, so none loads to be closed again.
export class WindowStart {
  private readonly context: IWindowPartContext;
  private readonly pages: Pages;
  private isClosed: boolean = false;
  private settled: Promise<void> = Promise.resolve();

  public constructor(context: IWindowPartContext, pages: Pages) {
    this.context = context;
    this.pages = pages;
  }

  // Settles once it is known which tabs from last time stay.
  public get arranged(): Promise<void> {
    return this.settled;
  }

  public async startAsync(): Promise<void> {
    const choice: unknown = this.context.readSetting(Resources.startTabsSetting);
    if (choice === StartChoice.NewTab || choice === StartChoice.EmptyTab || choice === StartChoice.ChosenPage) {
      this.settled = this.beginAsync(choice);
      await this.settled;
      await this.pages.reportOpenAsync();
      return;
    }
    await Promise.all([this.pages.reportOpenAsync(), this.pages.startTabs.startAsync()]);
  }

  public close(): void {
    this.isClosed = true;
  }

  // The first tab opens before the others close, so the window never stands without one.
  private async beginAsync(choice: StartChoice): Promise<void> {
    let hasDocuments: boolean = false;
    let away: PutAwayPages | null = null;
    try {
      const [open, history, bookmarks] = await Promise.all([
        this.context.listOpenDocumentsAsync(Resources.pageDocument),
        this.context.listOpenDocumentsAsync(Resources.historyDocument),
        this.context.listOpenDocumentsAsync(Resources.bookmarksDocument)
      ]);
      if (Object.isNull(open) || Object.isNull(history) || Object.isNull(bookmarks))
        return;
      hasDocuments = open.length + history.length + bookmarks.length > 0;
      away = PageAnswers.readPutAwayPages(await this.context.requestAsync(BrowserMethods.putAwayPages, new OpenPagesRequest([...open]).toJson()));
    }
    catch (error) {
      this.context.log(Resources.formatPagesNotPutAway(error));
    }
    // A window that only loaded again has its tabs already, and the history or the bookmarks alone count as one, as they do for StartTabs.
    if (this.isClosed || (away?.isStart === false && away.instances.length === 0 && hasDocuments))
      return;
    await this.openAsync(choice);
    if (Object.isNull(away))
      return;
    for (const instance of away.instances)
      this.pages.closeLast(instance);
    if (away.isStart) {
      this.context.closeDocument(Resources.historyDocument, Resources.historyInstance);
      this.context.closeDocument(Resources.bookmarksDocument, Resources.bookmarksInstance);
    }
  }

  private async openAsync(choice: StartChoice): Promise<void> {
    if (choice === StartChoice.ChosenPage && await this.hasOpenedChosenAsync())
      return;
    try {
      if (choice === StartChoice.EmptyTab)
        this.pages.openBlank();
      else
        this.pages.open(Resources.linkProfile, null);
    }
    catch (error) {
      this.context.log(Resources.formatNewPageNotOpened(error));
    }
  }

  private async hasOpenedChosenAsync(): Promise<boolean> {
    const url: string | null = StartPage.read(String(this.context.readSetting(Resources.startPageSetting)), this.pages.localOrigins);
    if (Object.isNull(url))
      return false;
    try {
      await this.pages.openLinkAsync(url);
      return true;
    }
    catch (error) {
      this.context.log(Resources.formatStartPageNotOpened(error));
      return false;
    }
  }
}
