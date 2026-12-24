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

export class BookmarkPageRequest {
  private static readonly FIELDS: readonly string[] = [Resources.urlField, Resources.nameField, Resources.imageField];

  public readonly url: string;
  public readonly name: string;
  public readonly image: string | null;

  public constructor(url: string, name: string, image: string | null) {
    this.url = url;
    this.name = name;
    this.image = !Object.isNull(image) && IconImage.isOne(image) ? image : null;
  }

  public static fromJson(value: unknown, path?: string): BookmarkPageRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, BookmarkPageRequest.FIELDS);
    return new BookmarkPageRequest(reader.readString(Resources.urlField), reader.readString(Resources.nameField), reader.readNullableString(Resources.imageField));
  }

  public toJson(): JsonObject {
    return { [Resources.urlField]: this.url, [Resources.nameField]: this.name, [Resources.imageField]: this.image };
  }
}
