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

// Says that a page is gone. One the person closed carries its title, so they can open it again.
export class PageClosingRequest {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.titleField];

  public readonly instance: string;
  public readonly title?: string;

  public constructor(instance: string, title?: string) {
    this.instance = instance;
    if (Object.isString(title))
      this.title = title;
  }

  public static fromJson(value: unknown, path?: string): PageClosingRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PageClosingRequest.FIELDS);
    return new PageClosingRequest(reader.readString(Resources.instanceField), reader.readOptionalString(Resources.titleField));
  }

  public toJson(): JsonObject {
    return Object.isUndefined(this.title) ? { [Resources.instanceField]: this.instance } : { [Resources.instanceField]: this.instance, [Resources.titleField]: this.title };
  }
}
