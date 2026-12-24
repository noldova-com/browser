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
  // The page's hold count as the load began, or null when the tab wasn't open to any website then.
  public readonly holdCount: number | null;
  // Whether it shows again what the tab showed before: a reload, a restored tab, or a step back or forward.
  public readonly isRepeat: boolean;
  // Whether the page itself asked for it, and no press on a link of its is known.
  public isByPage: boolean;

  public constructor(url: string, holdCount: number | null, isRepeat: boolean, isByPage: boolean) {
    this.url = url;
    this.holdCount = holdCount;
    this.isRepeat = isRepeat;
    this.isByPage = isByPage;
  }
}
