/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { BrowsingDataPart } from "../enums/browsing-data-part.ts";
import { Resources } from "../resources.ts";
import { WireContract } from "../services/wire-contract.ts";

// Answers a clearing that took everything the part takes along, such as the saved files, but left something of the part itself.
export class BrowsingDataLeft {
  private static readonly FIELDS: readonly string[] = [Resources.partField];
  private static readonly PARTS: readonly BrowsingDataPart[] = Object.values(BrowsingDataPart);

  public readonly part: BrowsingDataPart;

  public constructor(part: BrowsingDataPart) {
    this.part = part;
  }

  public static fromJson(value: unknown, path?: string): BrowsingDataLeft {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BrowsingDataLeft.FIELDS);
    return new BrowsingDataLeft(reader.readOneOf(Resources.partField, BrowsingDataLeft.PARTS));
  }

  public toJson(): JsonObject {
    return { [Resources.partField]: this.part };
  }
}
