/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The classes and the ids by which the lists hide anywhere, in the form they have in a page.
export class FilterNames {
  public readonly classes: readonly string[];
  public readonly ids: readonly string[];

  public constructor(classes: readonly string[], ids: readonly string[]) {
    this.classes = classes;
    this.ids = ids;
  }
}
