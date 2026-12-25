/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WebViewPermission } from "@noldova/desktop.protocol";

// What a page asks the person to let it use. The page waits until they answer or it goes.
export class PermissionQuestion {
  public readonly id: string;
  public readonly origin: string;
  public readonly permissions: readonly WebViewPermission[];
  // Whether "Allow" is kept for the site, which it isn't in a page an agent has controlled.
  public readonly canRemember: boolean;

  public constructor(id: string, origin: string, permissions: readonly WebViewPermission[], canRemember: boolean) {
    this.id = id;
    this.origin = origin;
    this.permissions = permissions;
    this.canRemember = canRemember;
  }
}
