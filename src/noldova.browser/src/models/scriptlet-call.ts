/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Scriptlet } from "./scriptlet.ts";

export class ScriptletCall {
  public readonly scriptlet: Scriptlet;
  public readonly values: readonly string[];

  public constructor(scriptlet: Scriptlet, values: readonly string[]) {
    this.scriptlet = scriptlet;
    this.values = values;
  }
}
