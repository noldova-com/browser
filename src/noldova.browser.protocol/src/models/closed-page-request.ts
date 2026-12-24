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

// Asks for a closed tab, or for the one closed last.
export class ClosedPageRequest {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField];

  public readonly instance: string | null;

  public constructor(instance: string | null) {
    this.instance = instance;
  }

  public static fromJson(value: unknown, path?: string): ClosedPageRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, ClosedPageRequest.FIELDS);
    return new ClosedPageRequest(reader.readNullableString(Resources.instanceField));
  }

  public toJson(): JsonObject {
    return { [Resources.instanceField]: this.instance };
  }
}
