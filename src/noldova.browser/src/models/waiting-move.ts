/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Visit } from "./visit.ts";

// A move within a page whose visit waits until the address has stood for a while. One that is dropped is never saved, also when it settled and its save waits for the history's turn.
export class WaitingMove {
  public readonly visit: Visit;
  public isDropped: boolean = false;

  public constructor(visit: Visit) {
    this.visit = visit;
  }

  public drop(): void {
    this.isDropped = true;
  }
}
