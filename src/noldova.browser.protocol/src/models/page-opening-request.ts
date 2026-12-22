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

export class PageOpeningRequest {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.openerField];

  public readonly instance: string;
  public readonly opener: string;

  public constructor(instance: string, opener: string) {
    this.instance = instance;
    this.opener = opener;
  }

  public static fromJson(value: unknown, path?: string): PageOpeningRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PageOpeningRequest.FIELDS);
    return new PageOpeningRequest(reader.readString(Resources.instanceField), reader.readString(Resources.openerField));
  }

  public toJson(): JsonObject {
    return { [Resources.instanceField]: this.instance, [Resources.openerField]: this.opener };
  }
}
