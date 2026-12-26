/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The tabs open in a window: its pages, and how many of the history and the bookmarks are.
export class OpenTabs {
  public readonly pages: readonly string[];
  private readonly lists: number;

  public constructor(pages: readonly string[], lists: number) {
    this.pages = pages;
    this.lists = lists;
  }

  public get hasAny(): boolean {
    return this.pages.length + this.lists > 0;
  }
}
