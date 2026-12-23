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

export class SearchRequest {
  private static readonly FIELDS: readonly string[] = [Resources.textField, Resources.instanceField];

  public readonly text: string;
  public readonly instance: string;

  public constructor(text: string, instance: string) {
    this.text = text;
    this.instance = instance;
  }

  public static fromJson(value: unknown, path?: string): SearchRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SearchRequest.FIELDS);
    return new SearchRequest(reader.readString(Resources.textField), reader.readString(Resources.instanceField));
  }

  public toJson(): JsonObject {
    return { [Resources.textField]: this.text, [Resources.instanceField]: this.instance };
  }
}
