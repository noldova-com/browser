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

// Keeps the group whose tabs, still open, are about to close.
export class KeepTabGroupRequest {
  private static readonly FIELDS: readonly string[] = [Resources.nameField, Resources.colorField, Resources.instancesField];

  public readonly name: string;
  public readonly color: string;
  public readonly instances: readonly string[];

  public constructor(name: string, color: string, instances: readonly string[]) {
    this.name = name;
    this.color = color;
    this.instances = instances;
  }

  public static fromJson(value: unknown, path?: string): KeepTabGroupRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, KeepTabGroupRequest.FIELDS);
    return new KeepTabGroupRequest(reader.readString(Resources.nameField), reader.readString(Resources.colorField), reader.readStringArray(Resources.instancesField));
  }

  public toJson(): JsonObject {
    return { [Resources.nameField]: this.name, [Resources.colorField]: this.color, [Resources.instancesField]: this.instances };
  }
}
