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
  // Whether the page itself was seen to ask for it. A frame of another site can send the tab on unseen.
  public readonly isAsked: boolean;
  // Whether the person is known to have chosen its address, which they may be only after it began.
  public isChosen: boolean;
  private readonly isAskerCounted: boolean;
  private readonly beganHoldCount: number | null;

  public constructor(url: string, holdCount: number | null, isRepeat: boolean, isAsked: boolean, isChosen: boolean, isAskerCounted: boolean) {
    this.url = url;
    this.beganHoldCount = holdCount;
    this.isRepeat = isRepeat;
    this.isAsked = isAsked;
    this.isChosen = isChosen;
    this.isAskerCounted = isAskerCounted;
  }

  // Whether the page chose the address, as far as anyone can tell: nothing says that the person did.
  public get isByPage(): boolean {
    return !this.isChosen && (this.isAsked || !this.isRepeat);
  }

  // The page's hold count as the load began. Null when the tab wasn't open to any website then, or when a page chose the address that itself
  // doesn't count, as one an agent opened and the person didn't go on in.
  public get holdCount(): number | null {
    return this.isByPage && !this.isAskerCounted ? null : this.beganHoldCount;
  }
}
