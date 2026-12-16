/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IndexedScriptlet {
  readonly name: string;
  readonly aliases: readonly string[];
  readonly dependencies: readonly string[];
  readonly world?: string;
  readonly requiresTrust?: boolean;
  readonly file: string;
  readonly start: number;
  readonly end: number;
}
