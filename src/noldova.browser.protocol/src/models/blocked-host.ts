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

export class BlockedHost {
  private static readonly FIELDS: readonly string[] = [Resources.hostField, Resources.countField];

  public readonly host: string;
  public readonly count: number;

  public constructor(host: string, count: number) {
    this.host = host;
    this.count = count;
  }

  public static fromJson(value: unknown, path?: string): BlockedHost {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BlockedHost.FIELDS);
    return new BlockedHost(reader.readString(Resources.hostField), reader.readInteger(Resources.countField));
  }

  public toJson(): JsonObject {
    return { [Resources.hostField]: this.host, [Resources.countField]: this.count };
  }
}
