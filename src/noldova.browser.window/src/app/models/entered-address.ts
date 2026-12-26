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
  private readonly before: PaneStatus;
  private isLoading: boolean = false;
  private isPassing: boolean = false;

  public readonly url: string;

  // The status is the pane's as the navigation starts.
  public constructor(url: string, before: PaneStatus) {
    this.url = url;
    this.before = before;
  }

  // Its site led to another one, where the pane goes next, so the end of this load isn't the end of the wait.
  public pass(): void {
    this.isPassing = true;
  }

  // Whether the wait for its page is over: the pane shows another address than before, or its load ended without one, as after Stop or for a download.
  // Where an earlier load was still running, its end may come first, so only the navigation's answer tells that nothing loads any more.
  public isOver(status: PaneStatus, isStarted: boolean): boolean {
    if (status.url !== "" && status.url !== this.before.url)
      return true;
    if (status.state === PaneState.Loading) {
      this.isLoading = true;
      return false;
    }
    if (this.isPassing)
      return status.state === PaneState.Refused;
    return this.isLoading || (this.before.state === PaneState.Loading ? isStarted : status.state !== this.before.state);
  }
}
