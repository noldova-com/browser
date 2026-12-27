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
  private static readonly FIELDS: readonly string[] = [Resources.idField, Resources.insideField];

  public readonly id: number;
  // What lay in the folder as the person saw it; none for a page. A request that doesn't tell counts as none, so it never takes what nobody saw.
  public readonly inside: readonly number[];

  public constructor(id: number, inside: readonly number[] = []) {
    this.id = id;
    this.inside = inside;
  }

  public static fromJson(value: unknown, path?: string): BookmarkRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkRequest.FIELDS);
    return new BookmarkRequest(reader.readInteger(Resources.idField), reader.hasField(Resources.insideField) ? reader.readNumberArray(Resources.insideField) : []);
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id, [Resources.insideField]: this.inside };
  }
}
