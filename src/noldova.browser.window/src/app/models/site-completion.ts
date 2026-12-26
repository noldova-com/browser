/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SiteFit } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";

// What the person typed, completed to the name of a site they know.
export class SiteCompletion {
  // The typed beginning as they wrote it, followed by the rest of the name, so without a `www.` they left out.
  public readonly text: string;
  // The front page at the address the person knows, which has the `www.` that the text may leave out.
  public readonly address: string;

  private constructor(text: string, address: string) {
    this.text = text;
    this.address = address;
  }

  // Null for a site whose name goes on from no such beginning.
  public static match(typed: string, host: string): SiteCompletion | null {
    const start: string = typed.toLowerCase();
    if (String.isNullOrEmpty(start))
      return null;
    const name: string | undefined = [host, SiteFit.withoutPrefix(host)].find(t => t.length > start.length && t.startsWith(start));
    return Object.isUndefined(name) ? null : new SiteCompletion(`${typed}${name.slice(start.length)}`, Resources.formatFrontPage(host));
  }
}
