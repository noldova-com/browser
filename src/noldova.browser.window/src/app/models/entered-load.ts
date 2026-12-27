/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { PaneState } from "../enums/pane-state.ts";

// The load an address, a search or a row the person chose began, and how far it came, as the pane's states tell.
export class EnteredLoad {
  private isLoading: boolean = false;
  private last: PaneState | null = null;

  // Whether the navigation started, which is told apart from its states: they may come before that answer or after it.
  public isStarted: boolean = false;
  // Whether the page took the focus for this load.
  public isFocused: boolean = false;

  public get isLoaded(): boolean {
    return this.isLoading && this.last === PaneState.Loaded;
  }

  // Whether it ended with no page to give the focus to.
  public get isFailed(): boolean {
    return this.isLoading && (this.last === PaneState.Failed || this.last === PaneState.Refused || this.last === PaneState.Empty);
  }

  public follow(state: PaneState): void {
    this.isLoading ||= state === PaneState.Loading;
    this.last = state;
  }
}
