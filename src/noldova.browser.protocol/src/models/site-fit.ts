/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";

// How well a page fits what the person types in the address field: the lower the rank, the better.
export class SiteFit {
  // Null for a page that isn't on the web, or one that doesn't fit.
  public static rankOf(typed: string, address: string, title: string): number | null {
    const url: URL | null = URL.parse(address);
    if (url === null || !Resources.webSchemes.includes(url.protocol))
      return null;
    const words: string = typed.trim().toLowerCase();
    const place: string = `${url.host}${url.pathname}`.toLowerCase();
    const short: string = SiteFit.withoutPrefix(place);
    const name: string = title.toLowerCase();
    const tests: readonly boolean[] = [
      place.startsWith(words) || short.startsWith(words),
      short.split(Resources.hostLabelSeparator).some(t => t.startsWith(words)),
      name.split(Resources.spacePattern).some(t => t.startsWith(words)),
      words.length > 1 && (place.includes(words) || name.includes(words))
    ];
    const rank: number = tests.indexOf(true);
    return rank < 0 ? null : rank;
  }

  // The host as the person writes it, so without a `www.` they left out.
  public static withoutPrefix(host: string): string {
    return host.startsWith(Resources.wwwPrefix) ? host.slice(Resources.wwwPrefix.length) : host;
  }
}
