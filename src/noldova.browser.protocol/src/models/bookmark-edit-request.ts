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

export class BookmarkEditRequest {
  private static readonly FIELDS: readonly string[] = [Resources.idField, Resources.nameField, Resources.urlField, Resources.folderField, Resources.isFavoriteField];

  public readonly id: number;
  public readonly name: string;
  public readonly url: string | null;
  public readonly folder: number | null;
  public readonly isFavorite: boolean;

  public constructor(id: number, name: string, url: string | null, folder: number | null, isFavorite: boolean) {
    this.id = id;
    this.name = name;
    this.url = url;
    this.folder = folder;
    this.isFavorite = isFavorite;
  }

  public static fromJson(value: unknown, path?: string): BookmarkEditRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkEditRequest.FIELDS);
    return new BookmarkEditRequest(reader.readInteger(Resources.idField), reader.readString(Resources.nameField), reader.readNullableString(Resources.urlField),
      reader.readNullableInteger(Resources.folderField), reader.readBoolean(Resources.isFavoriteField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id, [Resources.nameField]: this.name, [Resources.urlField]: this.url, [Resources.folderField]: this.folder, [Resources.isFavoriteField]: this.isFavorite
    };
  }
}
