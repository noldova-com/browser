/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { BlockingState } from "../enums/blocking-state.ts";
import { Resources } from "../resources.ts";
import { WireContract } from "../services/wire-contract.ts";
import { BlockedHost } from "./blocked-host.ts";

export class PageBlocking {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.stateField, Resources.countField, Resources.hostsField, Resources.trackingField];
  private static readonly STATES: readonly BlockingState[] = Object.values(BlockingState);

  public readonly instance: string;
  public readonly state: BlockingState;
  public readonly count: number;
  public readonly hosts: readonly BlockedHost[];
  public readonly tracking: BlockingState;

  public constructor(instance: string, state: BlockingState, count: number, hosts: readonly BlockedHost[], tracking: BlockingState) {
    this.instance = instance;
    this.state = state;
    this.count = count;
    this.hosts = hosts;
    this.tracking = tracking;
  }

  public static fromJson(value: unknown, path?: string): PageBlocking {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PageBlocking.FIELDS);
    return new PageBlocking(reader.readString(Resources.instanceField), reader.readOneOf(Resources.stateField, PageBlocking.STATES), reader.readInteger(Resources.countField),
      reader.readObjectArray(Resources.hostsField).map(t => BlockedHost.fromJson(t.toJson(), t.path)), reader.readOneOf(Resources.trackingField, PageBlocking.STATES));
  }

  public toJson(): JsonObject {
    return {
      [Resources.instanceField]: this.instance, [Resources.stateField]: this.state, [Resources.countField]: this.count,
      [Resources.hostsField]: this.hosts.map(t => t.toJson()), [Resources.trackingField]: this.tracking
    };
  }
}
