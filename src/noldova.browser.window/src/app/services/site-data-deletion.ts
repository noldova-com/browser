/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods } from "@noldova/browser.protocol";
import { Confirmation, type IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";

// Deletes what the sites in the person's own tabs saved, once the person says so. The line under the setting says what happened, and "deleted" only once it's true.
// The command also runs from the window's search, so Settings opens at that line first. The runtime part says a failure in a notification too.
export class SiteDataDeletion {
  private readonly context: IWindowPartContext;
  private isDeleting: boolean = false;

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public async askAsync(): Promise<void> {
    if (this.isDeleting)
      return;
    if (await this.context.confirmAsync(new Confirmation(Resources.deleteSiteDataQuestion, Resources.deleteSiteDataDetail, Resources.deleteSiteDataLabel, true)))
      await this.deleteAsync();
  }

  private async deleteAsync(): Promise<void> {
    this.isDeleting = true;
    this.say(Resources.deletingSiteData);
    await this.showSettingAsync();
    try {
      await this.context.requestAsync(BrowserMethods.clearSiteData, null);
      this.say(Resources.formatSiteDataDeleted(Date.now()));
    }
    catch (error) {
      this.context.log(Resources.formatSiteDataNotDeleted(error));
      this.say(Resources.siteDataNotDeleted);
    }
    finally {
      this.isDeleting = false;
    }
  }

  // The deletion goes on where Settings doesn't open.
  private async showSettingAsync(): Promise<void> {
    try {
      await this.context.runCommandAsync(Resources.openSettingsCommand, { [Resources.settingsPageArgument]: Resources.browserSettingsPage, [Resources.settingArgument]: Resources.siteDataSetting });
    }
    catch (error) {
      this.context.log(Resources.formatSiteDataSettingNotShown(error));
    }
  }

  private say(note: string): void {
    this.context.setSettingNote(Resources.siteDataSetting, note);
  }
}
