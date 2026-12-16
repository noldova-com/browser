/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";
import { BrowserEvents, BrowserMethods, type FilterLists } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

export class FilterListUpdates {
  private static readonly registry: WeakMap<IWindowPartContext, FilterListUpdates> = new WeakMap<IWindowPartContext, FilterListUpdates>();
  private readonly context: IWindowPartContext;
  private readonly current: WritableSignal<FilterLists | null> = signal(null);
  private readonly stop: () => void;

  public readonly lists: Signal<FilterLists | null> = this.current.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.stop = context.onEvent(BrowserEvents.filterListsChanged, t => this.current.set(PageAnswers.readFilterLists(t)));
    FilterListUpdates.registry.set(context, this);
  }

  public static of(context: IWindowPartContext): FilterListUpdates {
    return FilterListUpdates.registry.get(context) ?? new FilterListUpdates(context);
  }

  public readAsync(): Promise<void> {
    return this.askAsync(BrowserMethods.readFilterLists);
  }

  public updateAsync(): Promise<void> {
    return this.askAsync(BrowserMethods.updateFilterLists);
  }

  public close(): void {
    this.stop();
  }

  private async askAsync(method: string): Promise<void> {
    try {
      this.current.set(PageAnswers.readFilterLists(await this.context.requestAsync(method, null)));
    }
    catch (error) {
      this.context.log(Resources.formatFilterListsNotRead(error));
    }
  }
}
