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

export class HistoryRequest {
  private static readonly FIELDS: readonly string[] = [Resources.textField, Resources.beforeField];

  public readonly text: string;
  public readonly before: HistoryVisit | null;

  public constructor(text: string, before: HistoryVisit | null) {
    this.text = text;
    this.before = before;
  }

  public static fromJson(value: unknown, path?: string): HistoryRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, HistoryRequest.FIELDS);
    const before: JsonReader | null = reader.readNullableObject(Resources.beforeField);
    return new HistoryRequest(reader.readString(Resources.textField), Object.isNull(before) ? null : HistoryVisit.fromJson(before.toJson(), before.path));
  }

  public toJson(): JsonObject {
    return { [Resources.textField]: this.text, [Resources.beforeField]: this.before?.toJson() ?? null };
  }
}
