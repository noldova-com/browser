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

export class SearchOpening {
  private static readonly FIELDS: readonly string[] = [Resources.urlField, Resources.opensTabField];

  public readonly url: string | null;
  public readonly opensTab: boolean;

  public constructor(url: string | null, opensTab: boolean) {
    this.url = url;
    this.opensTab = opensTab;
  }

  public static fromJson(value: unknown, path?: string): SearchOpening {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SearchOpening.FIELDS);
    return new SearchOpening(reader.readOptionalString(Resources.urlField) ?? null, reader.readBoolean(Resources.opensTabField));
  }

  public toJson(): JsonObject {
    const json: JsonObject = { [Resources.opensTabField]: this.opensTab };
    return this.url === null ? json : { ...json, [Resources.urlField]: this.url };
  }
}
