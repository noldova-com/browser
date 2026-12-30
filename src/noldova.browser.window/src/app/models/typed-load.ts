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
  private isAsking: boolean = false;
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

  // Whether the redirect Noldova Desktop refused waits for the runtime part's answer, so nothing of this load goes on meanwhile.
  public get asksToGoOn(): boolean {
    return this.isAsking;
  }

  // Noldova Desktop may answer that a navigation started before the pane hears that it loads, and the page before it is no end of that load.
  // A load that another one replaces has no end of its own, but one whose redirect Noldova Desktop refused has, maybe only after the next one started.
  public start(url: string, status: PaneStatus): void {
    this.isAsking = false;
    const isReplaced: boolean = status.state === PaneState.Loading && this.redirects === 0;
    this.before = isReplaced || TypedLoad.staysOnPage(url, status.url) ? null : status;
  }

  // Whether nothing loads any more and no answer is still to come.
  public isOver(status: PaneStatus): boolean {
    if (this.before !== null && (status.state !== this.before.state || status.url !== this.before.url))
      this.before = TypedLoad.endsRefused(this.before, status) ? status : null;
    return this.waiting === 0 && this.before === null && status.state !== PaneState.Loading;
  }

  public follow(): void {
    this.isAsking = true;
    this.redirects++;
    this.waiting++;
  }

  public answer(isStarted: boolean): void {
    this.waiting--;
    if (!isStarted)
      this.before = null;
  }

  private static endsRefused(before: PaneStatus, status: PaneStatus): boolean {
    return before.state === PaneState.Loading && (status.state === PaneState.Loaded || status.state === PaneState.Empty) && status.url === before.url;
  }

  // An address that differs from the page's only in its part after the # may load nothing.
  private static staysOnPage(url: string, page: string): boolean {
    return url.includes("#") && url.split("#")[0] === page.split("#")[0];
  }
}
