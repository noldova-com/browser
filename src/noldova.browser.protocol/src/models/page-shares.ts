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
import { PageShare } from "./page-share.ts";

export class PageShares {
  private static readonly FIELDS: readonly string[] = [Resources.sharesField];

  public readonly shares: readonly PageShare[];

  public constructor(shares: readonly PageShare[]) {
    this.shares = shares;
  }

  public static fromJson(value: unknown, path?: string): PageShares {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, PageShares.FIELDS);
    return new PageShares(reader.readObjectArray(Resources.sharesField).map(t => PageShare.fromJson(t.toJson(), t.path)));
  }

  public toJson(): JsonObject {
    return { [Resources.sharesField]: this.shares.map(t => t.toJson()) };
  }
}
