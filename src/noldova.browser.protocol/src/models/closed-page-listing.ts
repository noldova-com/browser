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
import { ClosedPage } from "./closed-page.ts";

export class ClosedPageListing {
  private static readonly FIELDS: readonly string[] = [Resources.pagesField];

  // The one closed last comes first.
  public readonly pages: readonly ClosedPage[];

  public constructor(pages: readonly ClosedPage[]) {
    this.pages = pages;
  }

  public static fromJson(value: unknown, path?: string): ClosedPageListing {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, ClosedPageListing.FIELDS);
    return new ClosedPageListing(reader.readObjectArray(Resources.pagesField).map(t => ClosedPage.fromJson(t.toJson(), t.path)));
  }

  public toJson(): JsonObject {
    return { [Resources.pagesField]: this.pages.map(t => t.toJson()) };
  }
}
