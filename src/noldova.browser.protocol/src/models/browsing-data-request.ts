/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException, JsonReader, type JsonObject } from "@noldova/context.json";

import { BrowsingDataPart } from "../enums/browsing-data-part.ts";
import { Resources } from "../resources.ts";
import { WireContract } from "../services/wire-contract.ts";

// Clears one part of what a profile holds, so each part that can't be cleared fails by itself.
export class BrowsingDataRequest {
  private static readonly FIELDS: readonly string[] = [Resources.profileKeyField, Resources.partField, Resources.sinceField];
  private static readonly PARTS: readonly BrowsingDataPart[] = Object.values(BrowsingDataPart);

  public readonly profileKey: string;
  public readonly part: BrowsingDataPart;
  // Only the history goes by time. Null clears all of it.
  public readonly since: number | null;

  public constructor(profileKey: string, part: BrowsingDataPart, since: number | null = null) {
    this.profileKey = profileKey;
    this.part = part;
    this.since = since;
  }

  public static fromJson(value: unknown, path?: string): BrowsingDataRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BrowsingDataRequest.FIELDS);
    const part: BrowsingDataPart = reader.readOneOf(Resources.partField, BrowsingDataRequest.PARTS);
    const since: number | null = reader.readNullableInteger(Resources.sinceField);
    if (!Object.isNull(since) && part !== BrowsingDataPart.History)
      throw new JsonException(Resources.timeOnlyForHistory, Resources.formatFieldPath(reader.path, Resources.sinceField));
    return new BrowsingDataRequest(reader.readString(Resources.profileKeyField), part, since);
  }

  public toJson(): JsonObject {
    return { [Resources.profileKeyField]: this.profileKey, [Resources.partField]: this.part, [Resources.sinceField]: this.since };
  }
}
