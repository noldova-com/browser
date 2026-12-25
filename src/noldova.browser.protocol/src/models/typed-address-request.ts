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

export class TypedAddressRequest {
  private static readonly FIELDS: readonly string[] = [Resources.profileKeyField, Resources.urlField, Resources.instanceField, Resources.isPressedField,
    Resources.opensLocalField];

  public readonly profileKey: string;
  public readonly url: string;
  public readonly instance: string | null;
  public readonly isPressed: boolean;
  public readonly opensLocal: boolean;

  public constructor(profileKey: string, url: string, instance: string | null = null, isPressed: boolean = false, opensLocal: boolean = false) {
    this.profileKey = profileKey;
    this.url = url;
    this.instance = instance;
    this.isPressed = isPressed;
    this.opensLocal = opensLocal;
  }

  public static fromJson(value: unknown, path?: string): TypedAddressRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, TypedAddressRequest.FIELDS);
    return new TypedAddressRequest(reader.readString(Resources.profileKeyField), reader.readString(Resources.urlField), reader.readOptionalString(Resources.instanceField) ?? null,
      reader.hasField(Resources.isPressedField) && reader.readBoolean(Resources.isPressedField),
      reader.hasField(Resources.opensLocalField) && reader.readBoolean(Resources.opensLocalField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.profileKeyField]: this.profileKey,
      [Resources.urlField]: this.url,
      ...this.instance === null ? {} : { [Resources.instanceField]: this.instance },
      ...this.isPressed ? { [Resources.isPressedField]: true } : {},
      ...this.opensLocal ? { [Resources.opensLocalField]: true } : {}
    };
  }
}
