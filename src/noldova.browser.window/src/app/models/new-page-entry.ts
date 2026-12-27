/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Bookmark, BookmarkTree, ClosedPage } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";

// A favorite or a closed tab as the new tab page shows it. A page's name can be any text, so the tooltip always holds its address.
export class NewPageEntry {
  public readonly key: string;
  public readonly url: string;
  public readonly name: string;
  // Empty where it would only say the name again.
  public readonly host: string;
  public readonly image: string | null;
  public readonly tooltip: string;

  private constructor(key: string, address: string, name: string, image: string | null, images: ReadonlyMap<string, string>) {
    const url: URL | null = URL.parse(address);
    const host: string = url?.host ?? "";
    const isNameless: boolean = String.isNullOrWhitespace(name);
    this.key = key;
    this.url = address;
    this.host = isNameless || name.trim() === host ? "" : host;
    this.name = isNameless ? Object.isNull(url) ? address : Resources.formatSite(url, "") : name;
    this.image = !Object.isNull(image) && Resources.pageImagePattern.test(image) ? image : images.get(host) ?? null;
    this.tooltip = `${this.name}\n${Resources.formatTooltipAddress(address)}`;
  }

  // The marked bookmarks in the order of the Bookmarks page.
  public static favorites(tree: BookmarkTree, images: ReadonlyMap<string, string>): readonly NewPageEntry[] {
    const all: readonly Bookmark[] = tree.childrenOf(null).flatMap(t => tree.branchOf(t));
    return all.flatMap(t => t.isFavorite && !Object.isNull(t.url) ? [new NewPageEntry(String(t.id), t.url, t.name, null, images)] : []).slice(0, Resources.shownFavorites);
  }

  public static closed(pages: readonly ClosedPage[], images: ReadonlyMap<string, string>): readonly NewPageEntry[] {
    return pages.slice(0, Resources.shownClosedPages).map(t => new NewPageEntry(t.instance, t.url, t.title, t.image, images));
  }
}
