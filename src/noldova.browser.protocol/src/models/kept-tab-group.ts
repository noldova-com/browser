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

// A group of tabs the person closed, with its pages in their order.
export class KeptTabGroup {
  private static readonly FIELDS: readonly string[] = [Resources.idField, Resources.nameField, Resources.colorField, Resources.pagesField, Resources.keptAtField];

  public readonly id: string;
  public readonly name: string;
  public readonly color: string;
  public readonly pages: readonly ClosedPage[];
  public readonly keptAt: number;

  public constructor(id: string, name: string, color: string, pages: readonly ClosedPage[], keptAt: number) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.pages = pages;
    this.keptAt = keptAt;
  }

  public static fromJson(value: unknown, path?: string): KeptTabGroup {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, KeptTabGroup.FIELDS);
    return new KeptTabGroup(reader.readString(Resources.idField), reader.readString(Resources.nameField), reader.readString(Resources.colorField),
      reader.readObjectArray(Resources.pagesField).map(t => ClosedPage.fromJson(t.toJson(), t.path)), reader.readInteger(Resources.keptAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id, [Resources.nameField]: this.name, [Resources.colorField]: this.color, [Resources.pagesField]: this.pages.map(t => t.toJson()),
      [Resources.keptAtField]: this.keptAt
    };
  }
}
