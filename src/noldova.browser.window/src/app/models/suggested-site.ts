/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SiteFit } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";

// A site the person knows that fits what they type: the lower its rank, the better it fits.
export class SuggestedSite {
  public readonly url: URL;
  public readonly title: string;
  // The open tab that shows it, or null for a bookmark or a page of the history.
  public readonly instance: string | null;
  public readonly isBookmark: boolean;
  public readonly rank: number;

  private constructor(url: URL, title: string, instance: string | null, isBookmark: boolean, rank: number) {
    this.url = url;
    this.title = title;
    this.instance = instance;
    this.isBookmark = isBookmark;
    this.rank = rank;
  }

  // Null for a page that isn't on the web, or one that doesn't fit.
  public static match(typed: string, address: string, title: string, instance: string | null, isBookmark: boolean = false): SuggestedSite | null {
    const rank: number | null = SiteFit.rankOf(typed, address, title);
    return Object.isNull(rank) ? null : new SuggestedSite(new URL(address), title, instance, isBookmark, rank);
  }

  // The host the typed beginning names, as the person writes it, so without a `www.` they left out.
  public completionOf(typed: string): string | null {
    if (this.url.protocol !== Resources.secureScheme || !String.isNullOrEmpty(this.url.port))
      return null;
    const start: string = typed.toLowerCase();
    return [this.url.host, SiteFit.withoutPrefix(this.url.host)].find(t => t.length > start.length && t.startsWith(start)) ?? null;
  }
}
