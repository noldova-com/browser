/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PaneState } from "../enums/pane-state.ts";
import type { PaneStatus } from "./pane-status.ts";

export class TypedLoad {
  private redirects: number = 0;
  private waiting: number = 1;
  // The pane's status as a navigation starts, until the pane tells of its load.
  private before: PaneStatus | null = null;

  public readonly entry: object;
  public readonly keepsAsking: boolean;
  // The address the person entered, or null for a link they pressed on a page.
  public readonly address: string | null;

  public constructor(entry: object, keepsAsking: boolean = false, address: string | null = null) {
    this.entry = entry;
    this.keepsAsking = keepsAsking;
    this.address = address;
  }

  public get hops(): number {
    return this.redirects;
  }

  // Noldova Desktop may answer that a navigation started before the pane hears that it loads, and the page before it is no end of that load.
  public start(url: string, status: PaneStatus): void {
    this.before = status.state === PaneState.Loading || TypedLoad.staysOnPage(url, status.url) ? null : status;
  }

  // Whether nothing loads any more and no answer is still to come.
  public isOver(status: PaneStatus): boolean {
    if (this.before !== null && (status.state !== this.before.state || status.url !== this.before.url))
      this.before = null;
    return this.waiting === 0 && this.before === null && status.state !== PaneState.Loading;
  }

  public follow(): void {
    this.redirects++;
    this.waiting++;
  }

  public answer(isStarted: boolean): void {
    this.waiting--;
    if (!isStarted)
      this.before = null;
  }

  // An address that differs from the page's only in its part after the # may load nothing.
  private static staysOnPage(url: string, page: string): boolean {
    return url.includes("#") && url.split("#")[0] === page.split("#")[0];
  }
}
