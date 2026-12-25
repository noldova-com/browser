/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WebViewPermission } from "@noldova/desktop.protocol";

// A device the person took back from a site, with the number of the uses until then.
export class TakenBackDevice {
  public readonly origin: string;
  public readonly permission: WebViewPermission;
  public readonly uses: number;

  public constructor(origin: string, permission: WebViewPermission, uses: number) {
    this.origin = origin;
    this.permission = permission;
    this.uses = uses;
  }
}
