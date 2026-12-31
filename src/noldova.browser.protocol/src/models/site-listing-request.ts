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

// Says that the person put a site on one of the lists of sites in the settings, or took it off. The runtime part changes the list, so that what
// two windows ask for at nearly the same time both stays.
export class SiteListingRequest {
  private static readonly FIELDS: readonly string[] = [Resources.settingField, Resources.hostField, Resources.isListedField];

  public readonly setting: string;
  public readonly host: string;
  public readonly isListed: boolean;

  public constructor(setting: string, host: string, isListed: boolean) {
    this.setting = setting;
    this.host = host;
    this.isListed = isListed;
  }

  public static fromJson(value: unknown, path?: string): SiteListingRequest {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, SiteListingRequest.FIELDS);
    return new SiteListingRequest(reader.readString(Resources.settingField), reader.readString(Resources.hostField), reader.readBoolean(Resources.isListedField));
  }

  public toJson(): JsonObject {
    return { [Resources.settingField]: this.setting, [Resources.hostField]: this.host, [Resources.isListedField]: this.isListed };
  }
}
