/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The tab that a new one is a copy of, until the new one goes to its first page.
export class PageCopy {
  public readonly source: string;
  // The view whose history the new tab takes. Null for a tab the window hasn't shown since it started, which has none yet.
  public readonly view: string | null;
  // Whether an earlier answer to what a page may use doesn't count in the first tab, so it doesn't in the copy either.
  public readonly keepsAsking: boolean;

  public constructor(source: string, view: string | null, keepsAsking: boolean) {
    this.keepsAsking = keepsAsking;
    this.source = source;
    this.view = view;
  }
}
