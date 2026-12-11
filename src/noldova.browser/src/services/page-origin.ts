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
    return URL.parse(securityOrigin)?.origin === securityOrigin ? securityOrigin : Resources.opaquePageOrigin;
  }

  // A sandboxed frame without allow-same-origin has an opaque security origin, yet its document was loaded with the person's cookies for
  // the site of its URL, so such a frame counts as that site; one whose URL has no web origin, such as about:blank or data:, stays opaque.
  public static ofFrame(securityOrigin: string, url: string): string {
    const origin: string = PageOrigin.of(securityOrigin);
    const loaded: URL | null = URL.parse(url);
    return origin !== Resources.opaquePageOrigin || loaded === null ? origin : PageOrigin.of(loaded.origin);
  }
}
