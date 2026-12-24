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
import { HistoryVisit } from "./history-visit.ts";
import { SiteIcon } from "./site-icon.ts";

export class HistoryListing {
  private static readonly FIELDS: readonly string[] = [Resources.visitsField, Resources.iconsField, Resources.hasMoreField];

  public readonly visits: readonly HistoryVisit[];
  public readonly icons: readonly SiteIcon[];
  public readonly hasMore: boolean;

  public constructor(visits: readonly HistoryVisit[], icons: readonly SiteIcon[], hasMore: boolean) {
    this.visits = visits;
    this.icons = icons;
    this.hasMore = hasMore;
  }

  public static fromJson(value: unknown, path?: string): HistoryListing {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, HistoryListing.FIELDS);
    return new HistoryListing(reader.readObjectArray(Resources.visitsField).map(t => HistoryVisit.fromJson(t.toJson(), t.path)),
      reader.readObjectArray(Resources.iconsField).map(t => SiteIcon.fromJson(t.toJson(), t.path)),
      reader.readBoolean(Resources.hasMoreField));
  }

  public toJson(): JsonObject {
    return { [Resources.visitsField]: this.visits.map(t => t.toJson()), [Resources.iconsField]: this.icons.map(t => t.toJson()), [Resources.hasMoreField]: this.hasMore };
  }
}
