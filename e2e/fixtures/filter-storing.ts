/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

interface IFilterText {
  readonly text: string;
  readonly isTrusted: boolean;
}

// What the storing thread is given: the lists and the scriptlets, the module that builds them, the module's work folder, and, for files
// another version would have left, the names they get in place of the module's own.
export interface FilterStoring {
  readonly lists: readonly IFilterText[];
  readonly scriptlets: string;
  readonly moduleFolder: string;
  readonly workFolder: string;
  readonly staleNames: readonly string[];
}
