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

export class TypedSites {
  private static readonly FIELDS: readonly string[] = [Resources.hostsField];

  public readonly hosts: readonly string[];

  public constructor(hosts: readonly string[]) {
    this.hosts = hosts;
  }

  public static fromJson(value: unknown, path?: string): TypedSites {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, TypedSites.FIELDS);
    return new TypedSites(reader.readStringArray(Resources.hostsField));
  }

  public toJson(): JsonObject {
    return { [Resources.hostsField]: this.hosts };
  }
}
