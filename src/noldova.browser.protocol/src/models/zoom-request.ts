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

// Says that the person zoomed the site that a tab shows, or with no zoom that they reset it.
export class ZoomRequest {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.hostField, Resources.zoomField];

  public readonly instance: string;
  public readonly host: string;
  public readonly zoom: number | null;

  public constructor(instance: string, host: string, zoom: number | null) {
    this.instance = instance;
    this.host = host;
    this.zoom = zoom;
  }

  public static fromJson(value: unknown, path?: string): ZoomRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, ZoomRequest.FIELDS);
    return new ZoomRequest(reader.readString(Resources.instanceField), reader.readString(Resources.hostField), reader.hasField(Resources.zoomField) ? reader.readNumber(Resources.zoomField) : null);
  }

  public toJson(): JsonObject {
    return { [Resources.instanceField]: this.instance, [Resources.hostField]: this.host, ...Object.isNull(this.zoom) ? {} : { [Resources.zoomField]: this.zoom } };
  }
}
