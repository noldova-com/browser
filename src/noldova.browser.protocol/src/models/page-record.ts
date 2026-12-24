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
import { IconImage } from "./icon-image.ts";

export class PageRecord {
  private static readonly FIELDS: readonly string[] = [Resources.instanceField, Resources.profileKeyField, Resources.urlField, Resources.imageField,
    Resources.titleField];

  public readonly instance: string;
  public readonly profileKey: string;
  public readonly url: string;

  public readonly image?: string;
  public readonly title?: string;

  public constructor(instance: string, profileKey: string, url: string, image?: string, title?: string) {
    this.instance = instance;
    this.profileKey = profileKey;
    this.url = url;
    if (Object.isString(image) && IconImage.isOne(image))
      this.image = image;
    if (!String.isNullOrEmpty(title))
      this.title = title;
  }

  public static fromJson(value: unknown, path?: string): PageRecord {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PageRecord.FIELDS);
    return new PageRecord(reader.readString(Resources.instanceField), reader.readString(Resources.profileKeyField), reader.readString(Resources.urlField),
      reader.readOptionalString(Resources.imageField), reader.readOptionalString(Resources.titleField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.instanceField]: this.instance, [Resources.profileKeyField]: this.profileKey, [Resources.urlField]: this.url,
      ...(Object.isUndefined(this.image) ? {} : { [Resources.imageField]: this.image }),
      ...(Object.isUndefined(this.title) ? {} : { [Resources.titleField]: this.title })
    };
  }
}
