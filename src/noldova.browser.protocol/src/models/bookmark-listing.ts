/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.ts";
import { WireContract } from "../services/wire-contract.ts";
import { Bookmark } from "./bookmark.ts";
import { SiteIcon } from "./site-icon.ts";

export class BookmarkListing {
  private static readonly FIELDS: readonly string[] = [Resources.bookmarksField, Resources.iconsField];

  public readonly bookmarks: readonly Bookmark[];
  public readonly icons: readonly SiteIcon[];

  public constructor(bookmarks: readonly Bookmark[], icons: readonly SiteIcon[]) {
    this.bookmarks = bookmarks;
    this.icons = icons;
  }

  public static fromJson(value: unknown, path?: string): BookmarkListing {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkListing.FIELDS);
    return new BookmarkListing(reader.readObjectArray(Resources.bookmarksField).map(t => Bookmark.fromJson(t.toJson(), t.path)),
      reader.readObjectArray(Resources.iconsField).map(t => SiteIcon.fromJson(t.toJson(), t.path)));
  }

  public toJson(): JsonObject {
    return { [Resources.bookmarksField]: this.bookmarks.map(t => t.toJson()), [Resources.iconsField]: this.icons.map(t => t.toJson()) };
  }
}
