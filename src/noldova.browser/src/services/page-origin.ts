/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";

export class PageOrigin {
  public static of(securityOrigin: string): string {
    const url = URL.parse(securityOrigin);
    return (url?.protocol === "https:" || url?.protocol === "http:") && url.origin === securityOrigin ? securityOrigin : Resources.opaquePageOrigin;
  }

  // The origin of the page at an address, opaque for one that isn't a URL, as a view's that shows nothing yet.
  public static ofAddress(address: string): string {
    return PageOrigin.of(URL.parse(address)?.origin ?? Resources.opaqueOrigin);
  }
}
