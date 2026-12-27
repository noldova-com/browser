/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods, BrowsingDataPart, BrowsingDataRequest } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { ClearingChoice } from "../enums/clearing-choice.ts";
import type { HistoryRange } from "../enums/history-range.ts";

// Clears what the person chose of one profile, each choice by itself, so one that fails keeps none of the others. Only the saved files go with what sites saved when both
// are chosen, since that takes them too; when it fails, they are cleared by themselves. For the person's own tabs, the line under the setting
// What sites saved says how it went too, and "deleted" only once it's true.
export class DataClearing {
  private readonly context: IWindowPartContext;
  private readonly profileKey: string;

  public constructor(context: IWindowPartContext, profileKey: string) {
    this.context = context;
    this.profileKey = profileKey;
  }

  public get isOwn(): boolean {
    return this.profileKey === Resources.linkProfile;
  }

  // Only the person's own tabs have a history.
  public get choices(): readonly ClearingChoice[] {
    return Object.values(ClearingChoice).filter(t => this.isOwn || t !== ClearingChoice.History);
  }

  // Whose data goes. An app that is a browser itself has only the person's own tabs, so it doesn't say.
  public detailOf(choice: ClearingChoice): string {
    return Resources.formatClearingDetail(choice, this.isOwn ? this.context.isBrowserApp ? Resources.clearingSites : Resources.clearingOwnSites : Resources.clearingWorkspaceSites);
  }

  // The choices that weren't cleared.
  public async clearAsync(choices: readonly ClearingChoice[], range: HistoryRange): Promise<readonly ClearingChoice[]> {
    const own: readonly ClearingChoice[] = choices.filter(t => t !== ClearingChoice.SavedFiles || !choices.includes(ClearingChoice.SiteData));
    const outcomes: readonly boolean[] = await Promise.all(own.map(t => this.isClearedAsync(t, range)));
    const left: readonly ClearingChoice[] = own.filter((_, index) => outcomes[index] !== true);
    const areFilesLeft: boolean = own.length < choices.length && left.includes(ClearingChoice.SiteData) && !await this.isClearedAsync(ClearingChoice.SavedFiles, range);
    return choices.filter(t => own.includes(t) ? left.includes(t) : areFilesLeft);
  }

  // Says what wasn't cleared in a notification, for a window of the choices that closed before it could.
  public async sayNotClearedAsync(choices: readonly ClearingChoice[]): Promise<void> {
    await Promise.all(choices.map(t => this.context.requestAsync(BrowserMethods.sayNotCleared, new BrowsingDataRequest(this.profileKey, BrowsingDataPart[t]).toJson())));
  }

  private async isClearedAsync(choice: ClearingChoice, range: HistoryRange): Promise<boolean> {
    const isNoted: boolean = this.isOwn && choice === ClearingChoice.SiteData;
    if (isNoted)
      this.note(Resources.deletingSiteData);
    try {
      await this.clearChoiceAsync(choice, range);
      if (isNoted)
        this.note(Resources.formatSiteDataDeleted(Date.now()));
      return true;
    }
    catch (error) {
      this.context.log(Resources.formatNotCleared(choice, error));
      if (isNoted)
        this.note(Resources.siteDataNotDeleted);
      return false;
    }
  }

  private async clearChoiceAsync(choice: ClearingChoice, range: HistoryRange): Promise<void> {
    const milliseconds: number | null = choice === ClearingChoice.History ? Resources.historyRangeMilliseconds[range] : null;
    const request: BrowsingDataRequest = new BrowsingDataRequest(this.profileKey, BrowsingDataPart[choice], Object.isNull(milliseconds) ? null : Date.now() - milliseconds);
    await this.context.requestAsync(BrowserMethods.clearBrowsingData, request.toJson());
  }

  private note(text: string): void {
    this.context.setSettingNote(Resources.siteDataSetting, text);
  }
}
