/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Where the archive holds one file's compressed bytes.
export interface ScriptletFile {
  readonly path: string;
  readonly offset: number;
  readonly length: number;
}
