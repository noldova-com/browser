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

export class ListedPages {
  private static readonly FIELDS: readonly string[] = [Resources.heldField, Resources.openedField, Resources.askingField];

  public readonly held: readonly string[];
  public readonly opened: readonly string[];
  public readonly asking: readonly string[];

  public constructor(held: readonly string[], opened: readonly string[], asking: readonly string[]) {
    this.held = held;
    this.opened = opened;
    this.asking = asking;
  }

  public static fromJson(value: unknown, path?: string): ListedPages {
    const reader: JsonReader = JsonReader.fromValue(value, path);
    WireContract.requireKnownFields(reader, ListedPages.FIELDS);
    return new ListedPages(reader.readStringArray(Resources.heldField), reader.readStringArray(Resources.openedField), reader.readStringArray(Resources.askingField));
  }

  public toJson(): JsonObject {
    return { [Resources.heldField]: [...this.held], [Resources.openedField]: [...this.opened], [Resources.askingField]: [...this.asking] };
  }
}
