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

  private say(note: string): void {
    this.context.setSettingNote(Resources.siteDataSetting, note);
  }
}
