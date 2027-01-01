/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.ts";
import { PaneState } from "../enums/pane-state.ts";
import type { PaneTab } from "../models/pane-tab.ts";

// The tabs opened behind another, which load before the person goes to them: a few at a time, in the order they opened. A page that loads for long
// gives up its place and loads on, so no page holds up the others.
export class BehindTabs {
  private readonly prepare: (instance: string) => void;
  private readonly waiting: Set<string> = new Set<string>();
  private readonly loading: Map<string, ReturnType<typeof setTimeout>> = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly unseen: Set<string> = new Set<string>();

  // The function has Noldova Desktop show the tab's document out of sight, which opens its page.
  public constructor(prepare: (instance: string) => void) {
    this.prepare = prepare;
  }

  public add(instance: string): void {
    this.unseen.add(instance);
    this.waiting.add(instance);
    this.startNext();
  }

  // The tab opens its page now. One the person went to before its turn needs none.
  public noteOpening(instance: string): void {
    this.waiting.delete(instance);
  }

  // Follows the page the tab opened, or null when it opened none, until it loaded or can't.
  public follow(instance: string, tab: PaneTab | null): void {
    if (!this.loading.has(instance))
      return;
    if (Object.isNull(tab) || Object.isNull(tab.startAddress())) {
      this.end(instance);
      return;
    }
    let hasStarted: boolean = false;
    const stop: () => void = tab.controller.onChange(({ state }) => {
      hasStarted ||= state === PaneState.Loading;
      if (state === PaneState.Loading || (state === PaneState.Empty && !hasStarted))
        return;
      stop();
      this.end(instance);
    });
  }

  public noteSeen(instance: string): void {
    this.unseen.delete(instance);
  }

  // Whether the tab opened behind and the person hasn't looked at it since.
  public isUnseen(instance: string): boolean {
    return this.unseen.has(instance);
  }

  public forget(instance: string): void {
    this.unseen.delete(instance);
    this.waiting.delete(instance);
    this.end(instance);
  }

  public close(): void {
    for (const timer of this.loading.values())
      clearTimeout(timer);
    this.loading.clear();
    this.waiting.clear();
    this.unseen.clear();
  }

  private end(instance: string): void {
    clearTimeout(this.loading.get(instance));
    if (this.loading.delete(instance))
      this.startNext();
  }

  private startNext(): void {
    for (const instance of this.waiting) {
      if (this.loading.size >= Resources.behindLoadCount)
        return;
      this.waiting.delete(instance);
      this.loading.set(instance, setTimeout(() => this.end(instance), Resources.behindLoadLimitMilliseconds));
      this.prepare(instance);
    }
  }
}
