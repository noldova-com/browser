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
  // What the person typed, which the site fits.
  public readonly typed: string;
  public readonly url: URL;
  public readonly title: string;
  // The open tab that shows it, or null for a bookmark or a page of the history.
  public readonly instance: string | null;
  public readonly isBookmark: boolean;
  public readonly rank: number;
  // The site's icon as a data URL, or null for one that isn't known here.
  public readonly image: string | null;

  private constructor(typed: string, url: URL, title: string, instance: string | null, isBookmark: boolean, rank: number, image: string | null) {
    this.typed = typed;
    this.url = url;
    this.title = title;
    this.instance = instance;
    this.isBookmark = isBookmark;
    this.rank = rank;
    this.image = image;
  }

  // Whether it stands only in the history.
  public get isVisit(): boolean {
    return Object.isNull(this.instance) && !this.isBookmark;
  }

  // The address without a part after `#` that only marks a place in the page. One that the site uses as its path stays, as in the history.
  public get page(): string {
    const { href, hash }: URL = this.url;
    return Resources.routePrefixes.some(t => hash.startsWith(t)) ? href : href.slice(0, href.length - hash.length);
  }

  public withImage(image: string | null): SuggestedSite {
    return new SuggestedSite(this.typed, this.url, this.title, this.instance, this.isBookmark, this.rank, image);
  }

  // Null for a page that isn't on the web, or one that doesn't fit.
  public static match(typed: string, address: string, title: string, instance: string | null, isBookmark: boolean = false, image: string | null = null): SuggestedSite | null {
    const rank: number | null = SiteFit.rankOf(typed, address, title);
    return Object.isNull(rank) ? null : new SuggestedSite(typed, new URL(address), title, instance, isBookmark, rank, image);
  }
}
