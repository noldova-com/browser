/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// One scriptlet as the engine's file keeps it: its names, its function's text and the names of the functions it calls.
export interface Scriptlet {
  readonly name: string;
  readonly aliases: readonly string[];
  readonly body: string;
  readonly dependencies: readonly string[];
  readonly requiresTrust?: boolean;
}
