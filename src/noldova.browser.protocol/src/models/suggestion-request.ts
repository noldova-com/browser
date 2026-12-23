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

export class SuggestionRequest {
  private static readonly FIELDS: readonly string[] = [Resources.textField];

  public readonly text: string;

  public constructor(text: string) {
    this.text = text;
  }

  public static fromJson(value: unknown, path?: string): SuggestionRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SuggestionRequest.FIELDS);
    return new SuggestionRequest(reader.readString(Resources.textField));
  }

  public toJson(): JsonObject {
    return { [Resources.textField]: this.text };
  }
}
