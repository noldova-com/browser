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

export class BookmarkMoveRequest {
  private static readonly FIELDS: readonly string[] = [Resources.idField, Resources.folderField, Resources.placeField];

  public readonly id: number;
  public readonly folder: number | null;
  public readonly place: number;

  public constructor(id: number, folder: number | null, place: number) {
    this.id = id;
    this.folder = folder;
    this.place = place;
  }

  public static fromJson(value: unknown, path?: string): BookmarkMoveRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkMoveRequest.FIELDS);
    return new BookmarkMoveRequest(reader.readInteger(Resources.idField), reader.readNullableInteger(Resources.folderField), reader.readInteger(Resources.placeField));
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id, [Resources.folderField]: this.folder, [Resources.placeField]: this.place };
  }
}
