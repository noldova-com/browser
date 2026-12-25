/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WebViewPermission, WebViewPermissionSetting } from "@noldova/desktop.protocol";

export class SiteDetail {
  public readonly permission: WebViewPermission;
  public readonly setting: WebViewPermissionSetting;

  public constructor(permission: WebViewPermission, setting: WebViewPermissionSetting) {
    this.permission = permission;
    this.setting = setting;
  }
}
