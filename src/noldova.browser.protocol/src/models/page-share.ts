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

export class PageShare {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.sessionField, Resources.agentNameField, Resources.sitesField];

  public readonly instance: string;
  public readonly session: string;
  public readonly agentName: string;
  public readonly sites: readonly string[];

  public constructor(instance: string, session: string, agentName: string, sites: readonly string[]) {
    this.instance = instance;
    this.session = session;
    this.agentName = agentName;
    this.sites = sites;
  }

  public static fromJson(value: unknown, path?: string): PageShare {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PageShare.FIELDS);
    return new PageShare(reader.readString(Resources.instanceField), reader.readString(Resources.sessionField), reader.readString(Resources.agentNameField),
      reader.readStringArray(Resources.sitesField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.instanceField]: this.instance,
      [Resources.sessionField]: this.session,
      [Resources.agentNameField]: this.agentName,
      [Resources.sitesField]: [...this.sites]
    };
  }
}
