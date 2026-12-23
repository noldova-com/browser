/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EntryKind } from "../enums/entry-kind.ts";

// What the address field's trimmed text is to Enter, and whether the list offers to search for it too.
export class EntryReading {
  public readonly text: string;
  public readonly kind: EntryKind;
  public readonly canSearch: boolean;

  public constructor(text: string, kind: EntryKind, canSearch: boolean = kind === EntryKind.Search) {
    this.text = text;
    this.kind = kind;
    this.canSearch = canSearch;
  }
}
