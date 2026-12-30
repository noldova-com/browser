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
  private static readonly FIELDS: readonly string[] = [Resources.groupsField, Resources.restorableField];

  // The one closed last comes first.
  public readonly groups: readonly KeptTabGroup[];
  // The ids of the deleted groups that can still come back.
  public readonly restorable: readonly string[];

  public constructor(groups: readonly KeptTabGroup[], restorable: readonly string[] = []) {
    this.groups = groups;
    this.restorable = restorable;
  }

  public static fromJson(value: unknown, path?: string): KeptTabGroupListing {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, KeptTabGroupListing.FIELDS);
    return new KeptTabGroupListing(reader.readObjectArray(Resources.groupsField).map(t => KeptTabGroup.fromJson(t.toJson(), t.path)), reader.readStringArray(Resources.restorableField));
  }

  public toJson(): JsonObject {
    return { [Resources.groupsField]: this.groups.map(t => t.toJson()), [Resources.restorableField]: [...this.restorable] };
  }
}
