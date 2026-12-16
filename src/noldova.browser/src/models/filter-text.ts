/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// One filter list's text, whether its rules may name the scriptlets that need trust, which only a list that says so may, and whether it only
// adds to the other lists, so that its rules for hosts they block already are left out.
export class FilterText {
  public readonly text: string;
  public readonly isTrusted: boolean;
  public readonly isSupplement: boolean;

  public constructor(text: string, isTrusted: boolean = false, isSupplement: boolean = false) {
    this.text = text;
    this.isTrusted = isTrusted;
    this.isSupplement = isSupplement;
  }
}
