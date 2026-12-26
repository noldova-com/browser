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

// The sites the person zoomed in one workspace, by their host names, each with its zoom as a factor.
export class SiteZooms {
  private static readonly FIELDS: readonly string[] = [Resources.hostsField];

  public readonly hosts: ReadonlyMap<string, number>;

  public constructor(hosts: ReadonlyMap<string, number>) {
    this.hosts = hosts;
  }

  public static fromJson(value: unknown, path?: string): SiteZooms {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SiteZooms.FIELDS);
    const hosts: JsonReader = reader.readObject(Resources.hostsField);
    return new SiteZooms(new Map<string, number>(Object.keys(hosts.toJson()).map(t => [t, hosts.readNumber(t)])));
  }

  public toJson(): JsonObject {
    return { [Resources.hostsField]: Object.fromEntries(this.hosts) };
  }
}
