/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A change the runtime part says it made to the kept groups, with the last read that began before its answer, which may not have it.
export class KeptGroupsChange {
  public readonly began: number;
  public readonly apply: () => void;

  public constructor(began: number, apply: () => void) {
    this.began = began;
    this.apply = apply;
  }
}
