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

export class BookmarkEditRequest {
  private static readonly FIELDS: readonly string[] = [Resources.idField, Resources.nameField, Resources.urlField, Resources.folderField, Resources.isFavoriteField, Resources.knownField];

  public readonly id: number;
  public readonly name: string;
  public readonly url: string | null;
  public readonly folder: number | null;
  public readonly isFavorite: boolean;
  // The bookmark as the person saw it, so what they left alone keeps what another window gave it.
  public readonly known: Bookmark;

  public constructor(id: number, name: string, url: string | null, folder: number | null, isFavorite: boolean, known: Bookmark) {
    this.id = id;
    this.name = name;
    this.url = url;
    this.folder = folder;
    this.isFavorite = isFavorite;
    this.known = known;
  }

  public static fromJson(value: unknown, path?: string): BookmarkEditRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkEditRequest.FIELDS);
    const known: JsonReader = reader.readObject(Resources.knownField);
    return new BookmarkEditRequest(reader.readInteger(Resources.idField), reader.readString(Resources.nameField), reader.readNullableString(Resources.urlField),
      reader.readNullableInteger(Resources.folderField), reader.readBoolean(Resources.isFavoriteField), Bookmark.fromJson(known.toJson(), known.path));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id, [Resources.nameField]: this.name, [Resources.urlField]: this.url, [Resources.folderField]: this.folder, [Resources.isFavoriteField]: this.isFavorite,
      [Resources.knownField]: this.known.toJson()
    };
  }
}
