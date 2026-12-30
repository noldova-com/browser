/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Bookmark, BookmarkTree, ClosedPage } from "@noldova/browser.protocol";

import { Resources } from "../../resources.ts";
import { AddressParts } from "../services/address-parts.ts";

// A favorite or a closed tab as the new tab page shows it. A page's name can be any text, so the tooltip always holds its address.
export class NewPageEntry {
  public readonly key: string;
  public readonly url: string;
  public readonly name: string;
  // Empty where it would only say the name again.
  public readonly host: string;
  // What tells a closed tab from another with the same name and host, right after the host. Empty for every other.
  public readonly part: string;
  public readonly image: string | null;
  public readonly tooltip: string;

  private readonly site: string;

  private constructor(key: string, address: string, name: string, image: string | null, images: ReadonlyMap<string, string>, part: string = "") {
    const url: URL | null = URL.parse(address);
    const host: string = url?.host ?? "";
    const isNameless: boolean = String.isNullOrWhitespace(name);
    this.key = key;
    this.url = address;
    this.site = host;
    this.part = part;
    // A part with a scheme has the host too.
    this.host = isNameless || name.trim() === host || URL.canParse(part) ? "" : host;
    const isFile: boolean = url?.protocol === Resources.fileProtocol;
    const display: string = isFile ? Resources.displayAddress(address, false) : address;
    this.name = isNameless ? Object.isNull(url) || isFile ? display : Resources.formatSite(url, "") : name;
    this.image = !Object.isNull(image) && Resources.pageImagePattern.test(image) ? image : images.get(host) ?? null;
    this.tooltip = isFile && this.name === display ? display : `${this.name}\n${Resources.formatTooltipAddress(display)}`;
  }

  // The marked bookmarks in the order of the Bookmarks page.
  public static favorites(tree: BookmarkTree, images: ReadonlyMap<string, string>): readonly NewPageEntry[] {
    const all: readonly Bookmark[] = tree.childrenOf(null).flatMap(t => tree.branchOf(t));
    return all.flatMap(t => t.isFavorite && !Object.isNull(t.url) ? [new NewPageEntry(String(t.id), t.url, t.name, null, images)] : []).slice(0, Resources.shownFavorites);
  }

  // Each address once, at the place of its tab closed last.
  public static closed(pages: readonly ClosedPage[], images: ReadonlyMap<string, string>): readonly NewPageEntry[] {
    const urls: readonly string[] = pages.map(t => t.url);
    const shown: readonly ClosedPage[] = pages.filter((t, index) => urls.indexOf(t.url) === index).slice(0, Resources.shownClosedPages);
    const all: readonly NewPageEntry[] = shown.map(t => new NewPageEntry(t.instance, t.url, t.title, t.image, images));
    return shown.map(t => new NewPageEntry(t.instance, t.url, t.title, t.image, images, AddressParts.tell(t.url, NewPageEntry.alikeOf(t.url, all))));
  }

  // A page of a closed group, or a closed tab on its own.
  public static of(page: ClosedPage, images: ReadonlyMap<string, string>): NewPageEntry {
    return new NewPageEntry(page.instance, page.url, page.title, page.image, images);
  }

  private static alikeOf(address: string, all: readonly NewPageEntry[]): readonly string[] {
    const own: readonly string[] = all.filter(t => t.url === address).map(t => t.look);
    return all.filter(t => t.url !== address && own.includes(t.look)).map(t => t.url);
  }

  private get look(): string {
    return `${this.name.trim()}\n${this.site}`;
  }
}
