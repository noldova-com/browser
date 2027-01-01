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

// A page the person keeps, or a folder of them, which has no address.
export class Bookmark {
  private static readonly FIELDS: readonly string[] = [Resources.idField, Resources.folderField, Resources.nameField, Resources.urlField, Resources.isFavoriteField];

  public readonly id: number;
  public readonly folder: number | null;
  public readonly name: string;
  public readonly url: string | null;
  // Whether it is marked as a favorite; false for a folder.
  public readonly isFavorite: boolean;

  public constructor(id: number, folder: number | null, name: string, url: string | null, isFavorite: boolean) {
    this.id = id;
    this.folder = folder;
    this.name = name;
    this.url = url;
    this.isFavorite = isFavorite;
  }

  public get isFolder(): boolean {
    return this.url === null;
  }

  public static fromJson(value: unknown, path?: string): Bookmark {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, Bookmark.FIELDS);
    return new Bookmark(reader.readInteger(Resources.idField),
      reader.readNullableInteger(Resources.folderField),
      reader.readString(Resources.nameField),
      reader.readNullableString(Resources.urlField),
      reader.readBoolean(Resources.isFavoriteField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id, [Resources.folderField]: this.folder, [Resources.nameField]: this.name, [Resources.urlField]: this.url, [Resources.isFavoriteField]: this.isFavorite
    };
  }
}
