/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";
import { BrowserEvents, BrowserMethods, type ClosedPage, type ClosedPageListing } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

// The person's own closed tabs, the last one first, as the runtime part keeps them for all windows.
export class ClosedPages {
  private readonly context: IWindowPartContext;
  private readonly stop: () => void;
  private readonly kept: WritableSignal<readonly ClosedPage[]> = signal([]);
  private serial: number = 0;

  public readonly pages: Signal<readonly ClosedPage[]> = this.kept.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.stop = context.onEvent(BrowserEvents.closedPagesChanged, () => void this.readAsync());
    void this.readAsync();
  }

  public close(): void {
    this.serial++;
    this.stop();
  }

  // A list that can't be read shows as none.
  public async readAsync(): Promise<void> {
    const serial: number = ++this.serial;
    let pages: readonly ClosedPage[] = [];
    try {
      const listing: ClosedPageListing = PageAnswers.readClosedPages(await this.context.requestAsync(BrowserMethods.readClosedPages, null));
      pages = listing.pages;
    }
    catch (error) {
      this.context.log(Resources.formatClosedPagesNotRead(error));
    }
    if (serial === this.serial)
      this.kept.set(pages);
  }
}
