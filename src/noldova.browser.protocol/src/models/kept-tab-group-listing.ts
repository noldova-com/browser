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
import { KeptTabGroup } from "./kept-tab-group.ts";

export class KeptTabGroupListing {
  private static readonly FIELDS: readonly string[] = [Resources.groupsField];

  // The one closed last comes first.
  public readonly groups: readonly KeptTabGroup[];

  public constructor(groups: readonly KeptTabGroup[]) {
    this.groups = groups;
  }

  public static fromJson(value: unknown, path?: string): KeptTabGroupListing {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, KeptTabGroupListing.FIELDS);
    return new KeptTabGroupListing(reader.readObjectArray(Resources.groupsField).map(t => KeptTabGroup.fromJson(t.toJson(), t.path)));
  }

  public toJson(): JsonObject {
    return { [Resources.groupsField]: this.groups.map(t => t.toJson()) };
  }
}
