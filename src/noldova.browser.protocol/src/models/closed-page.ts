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

// A tab of the person's own that they closed and can open again.
export class ClosedPage {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.urlField, Resources.titleField, Resources.imageField];

  public readonly instance: string;
  public readonly url: string;
  public readonly title: string;
  public readonly image: string | null;

  public constructor(instance: string, url: string, title: string, image: string | null) {
    this.instance = instance;
    this.url = url;
    this.title = title;
    this.image = image;
  }

  public static fromJson(value: unknown, path?: string): ClosedPage {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, ClosedPage.FIELDS);
    return new ClosedPage(reader.readString(Resources.instanceField),
      reader.readString(Resources.urlField),
      reader.readString(Resources.titleField),
      reader.readNullableString(Resources.imageField));
  }

  public toJson(): JsonObject {
    return { [Resources.instanceField]: this.instance, [Resources.urlField]: this.url, [Resources.titleField]: this.title, [Resources.imageField]: this.image };
  }
}
