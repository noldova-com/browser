/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AdBlockEngine } from "../services/ad-block-engine.ts";

export class StoredFilters {
  public readonly engine: AdBlockEngine;
  public readonly updatedAt: number;

  public constructor(engine: AdBlockEngine, updatedAt: number) {
    this.engine = engine;
    this.updatedAt = updatedAt;
  }
}
