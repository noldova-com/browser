/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FilterTexts {
  public readonly lists: readonly string[];
  public readonly scriptlets: string;

  public constructor(lists: readonly string[], scriptlets: string) {
    this.lists = lists;
    this.scriptlets = scriptlets;
  }
}
