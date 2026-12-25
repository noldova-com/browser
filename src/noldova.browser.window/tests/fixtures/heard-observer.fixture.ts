/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The browser's own observer, which also knows whether it has told of what it watches, so a test can wait for just that.
export class HeardObserver extends IntersectionObserver {
  private static readonly waiting: Set<IntersectionObserver> = new Set<IntersectionObserver>();

  public constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    super((entries, observer) => {
      callback(entries, observer);
      HeardObserver.waiting.delete(observer);
    }, options);
    HeardObserver.waiting.add(this);
  }

  // How many are still to tell for the first time.
  public static get unheard(): number {
    return HeardObserver.waiting.size;
  }

  public override disconnect(): void {
    super.disconnect();
    HeardObserver.waiting.delete(this);
  }
}
