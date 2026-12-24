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

export class HistoryVisit {
  private static readonly FIELDS: readonly string[] = [Resources.idField, Resources.urlField, Resources.titleField, Resources.visitedAtField];

  public readonly id: number;
  public readonly url: string;
  public readonly title: string;
  public readonly visitedAt: number;

  public constructor(id: number, url: string, title: string, visitedAt: number) {
    this.id = id;
    this.url = url;
    this.title = title;
    this.visitedAt = visitedAt;
  }

  public static fromJson(value: unknown, path?: string): HistoryVisit {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, HistoryVisit.FIELDS);
    return new HistoryVisit(reader.readInteger(Resources.idField),
      reader.readString(Resources.urlField),
      reader.readString(Resources.titleField),
      reader.readInteger(Resources.visitedAtField));
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id, [Resources.urlField]: this.url, [Resources.titleField]: this.title, [Resources.visitedAtField]: this.visitedAt };
  }
}
