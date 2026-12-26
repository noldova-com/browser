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

// The sites the person zoomed in one workspace, by their host names, each with its zoom as a factor. Null while no zoom can be read or kept,
// so each page keeps its own.
export class SiteZooms {
  private static readonly FIELDS: readonly string[] = [Resources.hostsField];

  public readonly hosts: ReadonlyMap<string, number> | null;

  public constructor(hosts: ReadonlyMap<string, number> | null) {
    this.hosts = hosts;
  }

  public static fromJson(value: unknown, path?: string): SiteZooms {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SiteZooms.FIELDS);
    const hosts: JsonReader | null = reader.readNullableObject(Resources.hostsField);
    return new SiteZooms(Object.isNull(hosts) ? null : new Map<string, number>(Object.keys(hosts.toJson()).map(t => [t, hosts.readNumber(t)])));
  }

  public toJson(): JsonObject {
    return { [Resources.hostsField]: Object.isNull(this.hosts) ? null : Object.fromEntries(this.hosts) };
  }
}
