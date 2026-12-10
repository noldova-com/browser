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

export class PageShareRequest {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.sessionField, Resources.agentNameField];

  public readonly instance: string;
  public readonly session: string;
  public readonly agentName: string;

  public constructor(instance: string, session: string, agentName: string) {
    this.instance = instance;
    this.session = session;
    this.agentName = agentName;
  }

  public static fromJson(value: unknown, path?: string): PageShareRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PageShareRequest.FIELDS);
    return new PageShareRequest(reader.readString(Resources.instanceField), reader.readString(Resources.sessionField),
      reader.readString(Resources.agentNameField));
  }

  public toJson(): JsonObject {
    return { [Resources.instanceField]: this.instance, [Resources.sessionField]: this.session, [Resources.agentNameField]: this.agentName };
  }
}
