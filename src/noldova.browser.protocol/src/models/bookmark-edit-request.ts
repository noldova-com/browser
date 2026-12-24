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
  private static readonly FIELDS: readonly string[] = [Resources.idField, Resources.nameField, Resources.urlField];

  public readonly id: number;
  public readonly name: string;
  public readonly url: string | null;

  public constructor(id: number, name: string, url: string | null) {
    this.id = id;
    this.name = name;
    this.url = url;
  }

  public static fromJson(value: unknown, path?: string): BookmarkEditRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkEditRequest.FIELDS);
    return new BookmarkEditRequest(reader.readInteger(Resources.idField), reader.readString(Resources.nameField), reader.readNullableString(Resources.urlField));
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id, [Resources.nameField]: this.name, [Resources.urlField]: this.url };
  }
}
