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

export class SiteIcon {
  private static readonly FIELDS: readonly string[] = [Resources.hostField, Resources.imageField];

  public readonly host: string;
  public readonly image: string;

  public constructor(host: string, image: string) {
    this.host = host;
    this.image = image;
  }

  public static fromJson(value: unknown, path?: string): SiteIcon {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SiteIcon.FIELDS);
    return new SiteIcon(reader.readString(Resources.hostField), reader.readString(Resources.imageField));
  }

  public toJson(): JsonObject {
    return { [Resources.hostField]: this.host, [Resources.imageField]: this.image };
  }
}
