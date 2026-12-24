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

export class SiteRequest {
  private static readonly FIELDS: readonly string[] = [Resources.hostField];

  public readonly host: string;

  public constructor(host: string) {
    this.host = host;
  }

  public static fromJson(value: unknown, path?: string): SiteRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SiteRequest.FIELDS);
    return new SiteRequest(reader.readString(Resources.hostField));
  }

  public toJson(): JsonObject {
    return { [Resources.hostField]: this.host };
  }
}
