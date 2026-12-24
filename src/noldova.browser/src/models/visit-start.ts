/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A load of a tab that began and hasn't shown its page yet.
export class VisitStart {
  public readonly url: string;
  // Whether it shows again what the tab showed before: a reload, a restored tab, or a step back or forward.
  public readonly isRepeat: boolean;
  // Whether the page itself asked for it, and no press on a link of its is known.
  public isByPage: boolean;
  private readonly isAskerCounted: boolean;
  private readonly beganHoldCount: number | null;

  public constructor(url: string, holdCount: number | null, isRepeat: boolean, isByPage: boolean, isAskerCounted: boolean) {
    this.url = url;
    this.beganHoldCount = holdCount;
    this.isRepeat = isRepeat;
    this.isByPage = isByPage;
    this.isAskerCounted = isAskerCounted;
  }

  // The page's hold count as the load began. Null when the tab wasn't open to any website then, or when a page asked for the load that itself
  // doesn't count, as one an agent opened and the person didn't go on in.
  public get holdCount(): number | null {
    return this.isByPage && !this.isAskerCounted ? null : this.beganHoldCount;
  }
}
