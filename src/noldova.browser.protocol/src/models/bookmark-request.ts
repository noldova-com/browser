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

export class BookmarkRequest {
  private static readonly FIELDS: readonly string[] = [Resources.idField];

  public readonly id: number;

  public constructor(id: number) {
    this.id = id;
  }

  public static fromJson(value: unknown, path?: string): BookmarkRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkRequest.FIELDS);
    return new BookmarkRequest(reader.readInteger(Resources.idField));
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id };
  }
}
