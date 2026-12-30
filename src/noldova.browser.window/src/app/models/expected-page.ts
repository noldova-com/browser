/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The page that the latest navigation asked for leads to: the one of its load's number, or of a later call's.
export class ExpectedPage {
  private readonly isLatest: () => boolean;
  private readonly load: number;
  private hasShown: boolean = false;

  public constructor(isLatest: () => boolean, load: number) {
    this.isLatest = isLatest;
    this.load = load;
  }

  // Also once that page led on to another by itself.
  public get isReached(): boolean {
    return this.isLatest() && this.hasShown;
  }

  // A state without a number tells nothing: null is a page that no call started, and none that Noldova Desktop doesn't know it.
  public hear(load: unknown): void {
    this.hasShown ||= Object.isNumber(load) && load >= this.load;
  }
}
