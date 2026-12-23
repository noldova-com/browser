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

export class SuggestedPhrases {
  private static readonly FIELDS: readonly string[] = [Resources.phrasesField];

  public readonly phrases: readonly string[];

  public constructor(phrases: readonly string[]) {
    this.phrases = phrases;
  }

  public static fromJson(value: unknown, path?: string): SuggestedPhrases {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SuggestedPhrases.FIELDS);
    return new SuggestedPhrases(reader.readStringArray(Resources.phrasesField));
  }

  public toJson(): JsonObject {
    return { [Resources.phrasesField]: this.phrases };
  }
}
