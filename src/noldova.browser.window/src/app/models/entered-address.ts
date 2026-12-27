/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PaneState } from "../enums/pane-state.ts";
import type { PaneStatus } from "./pane-status.ts";

// An address the person entered, while the pane still shows the page before it.
export class EnteredAddress {
  private before: PaneStatus;
  private isEndDue: boolean;
  private isLoading: boolean = false;
  private hasPassed: boolean = false;

  public readonly url: string;

  // The status is the pane's as the navigation starts. The end of a load whose redirect Noldova Desktop refused comes on its own, maybe only after
  // the next navigation started, while a load another one replaces has no end.
  public constructor(url: string, before: PaneStatus, isEndDue: boolean = false) {
    this.url = url;
    this.before = before;
    this.isEndDue = isEndDue && before.state === PaneState.Loading;
  }

  // Whether its site led to another one, where the pane goes next.
  public get isPassing(): boolean {
    return this.hasPassed;
  }

  // The end of this load isn't the end of the wait then.
  public pass(): void {
    this.hasPassed = true;
  }

  // Whether the wait for its page is over: the pane shows another address than before, or its load ended without one, as after Stop or for a download.
  // Where an earlier load was still running, its end may come first, so only the navigation's answer tells that nothing loads any more.
  public isOver(status: PaneStatus, isStarted: boolean): boolean {
    if (status.url !== "" && status.url !== this.before.url)
      return true;
    if (status.state === PaneState.Loading) {
      this.isLoading = !this.isEndDue;
      return false;
    }
    if (this.isEndDue && (status.state === PaneState.Loaded || status.state === PaneState.Empty)) {
      this.isEndDue = false;
      this.before = status;
      return false;
    }
    if (this.hasPassed)
      return status.state === PaneState.Refused;
    return this.isLoading || (this.before.state === PaneState.Loading ? isStarted : status.state !== this.before.state);
  }
}
