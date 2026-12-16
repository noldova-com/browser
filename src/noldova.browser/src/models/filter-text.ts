/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// One filter list's text, and whether its rules may name the scriptlets that need trust, which only a list that says so may.
export class FilterText {
  public readonly text: string;
  public readonly isTrusted: boolean;

  public constructor(text: string, isTrusted: boolean = false) {
    this.text = text;
    this.isTrusted = isTrusted;
  }
}
