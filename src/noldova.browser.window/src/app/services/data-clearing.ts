/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods, BrowsingDataLeft, BrowsingDataPart, BrowsingDataRequest } from "@noldova/browser.protocol";
import type { JsonValue } from "@noldova/context.json";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { ClearingChoice } from "../enums/clearing-choice.ts";
import type { HistoryRange } from "../enums/history-range.ts";

// Clears what the person chose of one profile, each choice by itself, so one that fails keeps none of the others. Only the saved files go with what sites saved when both
// are chosen, since that takes them too; when it fails and the answer doesn't say that they are gone, they are cleared by themselves. For the person's own tabs, the line under the setting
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
    const left: readonly ClearingChoice[] = (await Promise.all(own.map(t => this.clearOneAsync(t, range)))).flat();
    if (own.length === choices.length || !left.includes(ClearingChoice.SavedFiles))
      return choices.filter(t => left.includes(t));
    const files: readonly ClearingChoice[] = await this.clearOneAsync(ClearingChoice.SavedFiles, range);
    return choices.filter(t => (t === ClearingChoice.SavedFiles ? files : left).includes(t));
  }

  // Says what wasn't cleared in a notification, for a window of the choices that closed before it could.
  public async sayNotClearedAsync(choices: readonly ClearingChoice[]): Promise<void> {
    await Promise.all(choices.map(t => this.context.requestAsync(BrowserMethods.sayNotCleared, new BrowsingDataRequest(this.profileKey, BrowsingDataPart[t]).toJson())));
  }

  // What may be left of the choice and of what it takes along.
  private async clearOneAsync(choice: ClearingChoice, range: HistoryRange): Promise<readonly ClearingChoice[]> {
    const isNoted: boolean = this.isOwn && choice === ClearingChoice.SiteData;
    if (isNoted)
      this.note(Resources.deletingSiteData);
    try {
      const left: readonly ClearingChoice[] = await this.requestAsync(choice, range);
      if (isNoted)
        this.note(left.length > 0 ? Resources.siteDataNotDeleted : Resources.formatSiteDataDeleted(Date.now()));
      return left;
    }
    catch (error) {
      this.context.log(Resources.formatNotCleared(choice, error));
      if (isNoted)
        this.note(Resources.siteDataNotDeleted);
      return choice === ClearingChoice.SiteData ? [choice, ClearingChoice.SavedFiles] : [choice];
    }
  }

  private async requestAsync(choice: ClearingChoice, range: HistoryRange): Promise<readonly ClearingChoice[]> {
    const milliseconds: number | null = choice === ClearingChoice.History ? Resources.historyRangeMilliseconds[range] : null;
    const request: BrowsingDataRequest = new BrowsingDataRequest(this.profileKey, BrowsingDataPart[choice], Object.isNull(milliseconds) ? null : Date.now() - milliseconds);
    const answer: JsonValue = await this.context.requestAsync(BrowserMethods.clearBrowsingData, request.toJson());
    return Object.isNull(answer) ? [] : [BrowsingDataLeft.fromJson(answer).part];
  }

  private note(text: string): void {
    this.context.setSettingNote(Resources.siteDataSetting, text);
  }
}
