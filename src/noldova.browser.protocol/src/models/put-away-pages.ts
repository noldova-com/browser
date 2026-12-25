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

export class PutAwayPages {
  private static readonly FIELDS: readonly string[] = [Resources.instancesField, Resources.isStartField];

  public readonly instances: readonly string[];
  public readonly isStart: boolean;

  public constructor(instances: readonly string[], isStart: boolean) {
    this.instances = instances;
    this.isStart = isStart;
  }

  public static fromJson(value: unknown, path?: string): PutAwayPages {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PutAwayPages.FIELDS);
    return new PutAwayPages(reader.readStringArray(Resources.instancesField), reader.readBoolean(Resources.isStartField));
  }

  public toJson(): JsonObject {
    return { [Resources.instancesField]: this.instances, [Resources.isStartField]: this.isStart };
  }
}
