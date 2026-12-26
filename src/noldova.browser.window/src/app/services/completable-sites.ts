/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowserEvents, BrowserMethods } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

// The sites the address field completes, the one the person goes to most first. The window has one list for all its tabs, so a new tab's field
// completes the first letters at once, without waiting for the runtime part.
export class CompletableSites {
  private readonly context: IWindowPartContext;
  private readonly stop: () => void;
  private kept: readonly string[] = [];
  private isReading: boolean = false;
  // The sites may have changed since the read under way began.
  private isStale: boolean = false;

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.stop = context.onEvent(BrowserEvents.historyChanged, () => this.read());
    this.read();
  }

  public get hosts(): readonly string[] {
    return this.kept;
  }

  // Changes close together read the list again once, not once each.
  public read(): void {
    this.isStale = true;
    if (!this.isReading)
      void this.readAsync();
  }

  public close(): void {
    this.isStale = false;
    this.stop();
  }

  private async readAsync(): Promise<void> {
    this.isReading = true;
    while (this.isStale) {
      this.isStale = false;
      this.kept = await this.readOnceAsync();
    }
    this.isReading = false;
  }

  private async readOnceAsync(): Promise<readonly string[]> {
    try {
      return PageAnswers.readTypedSites(await this.context.requestAsync(BrowserMethods.readTypedSites, null)).hosts;
    }
    catch (error) {
      this.context.log(Resources.formatTypedSitesNotRead(error));
      return [];
    }
  }
}
