/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";

// A site the person knows that fits what they type: the lower its rank, the better it fits.
export class SuggestedSite {
  public readonly url: URL;
  public readonly title: string;
  public readonly instance: string;
  public readonly rank: number;

  private constructor(url: URL, title: string, instance: string, rank: number) {
    this.url = url;
    this.title = title;
    this.instance = instance;
    this.rank = rank;
  }

  // Null for a page that isn't on the web, or one that doesn't fit.
  public static match(typed: string, address: string, title: string, instance: string): SuggestedSite | null {
    const url: URL | null = URL.parse(address);
    if (Object.isNull(url) || !Resources.webSchemeNames.includes(url.protocol.slice(0, -Resources.schemeEnd.length)))
      return null;
    const words: string = typed.trim().toLowerCase();
    const place: string = `${url.host}${url.pathname}`.toLowerCase();
    const short: string = SuggestedSite.withoutPrefix(place);
    const tests: readonly boolean[] = [
      place.startsWith(words) || short.startsWith(words),
      short.split(Resources.hostLabelSeparator).some(t => t.startsWith(words)),
      title.toLowerCase().split(Resources.spacePattern).some(t => t.startsWith(words)),
      words.length > 1 && (place.includes(words) || title.toLowerCase().includes(words))
    ];
    const rank: number = tests.indexOf(true);
    return rank < 0 ? null : new SuggestedSite(url, title, instance, rank);
  }

  // The host the typed beginning names, as the person writes it, so without a `www.` they left out.
  public completionOf(typed: string): string | null {
    if (this.url.protocol !== Resources.secureScheme || !String.isNullOrEmpty(this.url.port))
      return null;
    const start: string = typed.toLowerCase();
    return [this.url.host, SuggestedSite.withoutPrefix(this.url.host)].find(t => t.length > start.length && t.startsWith(start)) ?? null;
  }

  private static withoutPrefix(host: string): string {
    return host.startsWith(Resources.wwwPrefix) ? host.slice(Resources.wwwPrefix.length) : host;
  }
}
