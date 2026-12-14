/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AdBlockEngine } from "../services/ad-block-engine.ts";

// The engine in use, when it was built, and whether every list was downloaded for it.
export class StoredFilters {
  public readonly engine: AdBlockEngine;
  public readonly updatedAt: number;
  public readonly isWhole: boolean;

  public constructor(engine: AdBlockEngine, updatedAt: number, isWhole: boolean) {
    this.engine = engine;
    this.updatedAt = updatedAt;
    this.isWhole = isWhole;
  }
}
