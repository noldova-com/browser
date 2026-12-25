/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WebViewPermission, WebViewPermissionSetting } from "@noldova/desktop.protocol";

export class SiteDetail {
  // The site its row was read for, which the tab may have left since.
  public readonly origin: string;
  public readonly permission: WebViewPermission;
  public readonly setting: WebViewPermissionSetting;

  public constructor(origin: string, permission: WebViewPermission, setting: WebViewPermissionSetting) {
    this.origin = origin;
    this.permission = permission;
    this.setting = setting;
  }
}
