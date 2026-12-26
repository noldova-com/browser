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
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.openerField, Resources.isByPageField];

  public readonly instance: string;
  public readonly opener: string;
  public readonly isByPage: boolean;

  public constructor(instance: string, opener: string, isByPage: boolean = false) {
    this.instance = instance;
    this.opener = opener;
    this.isByPage = isByPage;
  }

  public static fromJson(value: unknown, path?: string): PageOpeningRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PageOpeningRequest.FIELDS);
    return new PageOpeningRequest(reader.readString(Resources.instanceField), reader.readString(Resources.openerField),
      reader.hasField(Resources.isByPageField) && reader.readBoolean(Resources.isByPageField));
  }

  public toJson(): JsonObject {
    return { [Resources.instanceField]: this.instance, [Resources.openerField]: this.opener, ...this.isByPage ? { [Resources.isByPageField]: true } : {} };
  }
}
