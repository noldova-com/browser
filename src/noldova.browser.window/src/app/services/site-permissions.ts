/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewPermission, WebViewPermissionSetting, WebViewSitePermission } from "@noldova/desktop.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { SiteDetail } from "../models/site-detail.ts";

// What the person chose for a site: whether its pages may use the camera, the microphone and what they copied, or have to ask.
export class SitePermissions {
  private readonly context: IWindowPartContext;

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  // Only a page with a secure connection, or one on this computer, can ask at all.
  public static canAsk(url: string): boolean {
    const address: URL | null = URL.parse(url);
    return address?.protocol === Resources.secureScheme || (address?.protocol === Resources.insecureScheme && Resources.ownHostPattern.test(address.hostname));
  }

  // One row for each permission.
  public async readAsync(profileKey: string, url: string): Promise<readonly SiteDetail[]> {
    const origin: string | undefined = URL.parse(url)?.origin;
    const choices: readonly WebViewSitePermission[] = await this.context.webViews.permissionsAsync(profileKey);
    return Resources.sitePermissions.map(t =>
      new SiteDetail(t, choices.find(u => u.origin === origin && u.permission === t)?.setting ?? WebViewPermissionSetting.Ask));
  }

  public setAsync(profileKey: string, url: string, permission: WebViewPermission, setting: WebViewPermissionSetting): Promise<boolean> {
    return this.context.webViews.setPermissionAsync(profileKey, new WebViewSitePermission(new URL(url).origin, permission, setting));
  }
}
