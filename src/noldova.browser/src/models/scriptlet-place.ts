/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A scriptlet's names, and where its function's text starts and ends in one of the index's files.
export interface ScriptletPlace {
  readonly name: string;
  readonly aliases: readonly string[];
  readonly dependencies: readonly string[];
  readonly world?: string;
  readonly requiresTrust?: boolean;
  readonly file: number;
  readonly start: number;
  readonly end: number;
}
