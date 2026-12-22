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

export class FilterLists {
  private static readonly FIELDS: readonly string[] = [Resources.titlesField, Resources.updatedAtField, Resources.isUpdatingField, Resources.hasFailedField, Resources.lacksScriptletsField];

  public readonly titles: readonly string[];
  public readonly updatedAt: number | null;
  public readonly isUpdating: boolean;
  public readonly hasFailed: boolean;
  // Whether pages go without the scriptlets, though the person wants them, since the lists in use were prepared without them.
  public readonly lacksScriptlets: boolean;

  public constructor(titles: readonly string[], updatedAt: number | null, isUpdating: boolean, hasFailed: boolean, lacksScriptlets: boolean) {
    this.titles = titles;
    this.updatedAt = updatedAt;
    this.isUpdating = isUpdating;
    this.hasFailed = hasFailed;
    this.lacksScriptlets = lacksScriptlets;
  }

  public static fromJson(value: unknown, path?: string): FilterLists {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, FilterLists.FIELDS);
    return new FilterLists(reader.readStringArray(Resources.titlesField), reader.readNullableInteger(Resources.updatedAtField),
      reader.readBoolean(Resources.isUpdatingField), reader.readBoolean(Resources.hasFailedField),
      reader.readBoolean(Resources.lacksScriptletsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.titlesField]: this.titles, [Resources.updatedAtField]: this.updatedAt, [Resources.isUpdatingField]: this.isUpdating,
      [Resources.hasFailedField]: this.hasFailed, [Resources.lacksScriptletsField]: this.lacksScriptlets
    };
  }
}
