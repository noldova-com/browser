/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FilterText } from "./filter-text.ts";

export class FilterTexts {
  public readonly lists: readonly FilterText[];
  public readonly scriptlets: string;

  public constructor(lists: readonly FilterText[], scriptlets: string) {
    this.lists = lists;
    this.scriptlets = scriptlets;
  }
}
