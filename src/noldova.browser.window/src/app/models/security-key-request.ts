/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WebViewKeyAccount } from "@noldova/desktop.protocol";

// A page that waits for the person's security key, until the key answers, the person cancels or the page goes.
export class SecurityKeyRequest {
  public readonly id: string;
  public readonly origin: string;
  // The site that asks when it is another one than the page's, such as a frame's.
  public readonly frameOrigin: string | null;
  // The accounts the key holds for the site, once the person has to choose one.
  public readonly accounts: readonly WebViewKeyAccount[];

  public constructor(id: string, origin: string, frameOrigin: string | null, accounts: readonly WebViewKeyAccount[]) {
    this.id = id;
    this.origin = origin;
    this.frameOrigin = frameOrigin;
    this.accounts = accounts;
  }
}
