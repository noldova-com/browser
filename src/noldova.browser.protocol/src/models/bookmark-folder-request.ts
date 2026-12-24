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

export class BookmarkFolderRequest {
  private static readonly FIELDS: readonly string[] = [Resources.folderField, Resources.nameField];

  public readonly folder: number | null;
  public readonly name: string;

  public constructor(folder: number | null, name: string) {
    this.folder = folder;
    this.name = name;
  }

  public static fromJson(value: unknown, path?: string): BookmarkFolderRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkFolderRequest.FIELDS);
    return new BookmarkFolderRequest(reader.readNullableInteger(Resources.folderField), reader.readString(Resources.nameField));
  }

  public toJson(): JsonObject {
    return { [Resources.folderField]: this.folder, [Resources.nameField]: this.name };
  }
}
