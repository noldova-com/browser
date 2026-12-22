/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "../types/json-value.ts";

// The start of a load in a view's main frame: the load's id, and the mark of what might be in force then.
export class LoadStart {
  public readonly load: JsonValue | undefined;
  public readonly mark: number;

  public constructor(load: JsonValue | undefined, mark: number) {
    this.load = load;
    this.mark = mark;
  }
}
