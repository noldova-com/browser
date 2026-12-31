/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserMethods, SiteList, SiteListingRequest } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { SiteSetting } from "./site-setting.ts";

export class PopupSites {
  private readonly context: IWindowPartContext;
  private readonly setting: SiteSetting;

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.setting = new SiteSetting(context, Resources.popupSitesSetting, t => Resources.formatIgnoredPopupSites(t));
  }

  public allows(url: string): boolean {
    return this.setting.read().matches(url);
  }

  // The runtime part changes the list, since another window may change it at the same time.
  public async allowAsync(url: string): Promise<void> {
    const site: string | null = SiteList.siteOf(url);
    if (site !== null)
      await this.context.requestAsync(BrowserMethods.listSite, new SiteListingRequest(Resources.popupSitesSetting, site, true).toJson());
  }
}
