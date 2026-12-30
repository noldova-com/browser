/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewNavigation, WebViewNavigationKind } from "@noldova/desktop.protocol";

import { PaneState } from "../enums/pane-state.ts";
import type { PaneStatus } from "./pane-status.ts";

// The loads the pane asked its view for and hasn't heard start yet, the oldest first. Noldova Desktop may answer that a navigation started before the
// pane hears that it loads, so a load that starts next may be one asked for earlier rather than a newer one, such as a link's.
export class AskedLoads {
  private readonly unheard: Set<object> = new Set<object>();
  // The address the pane showed as the last one was asked for. Once it rests at another one, no load asked for before is still to start.
  private page: string = "";

  public ask(page: string, go: () => Promise<WebViewNavigation>): Promise<WebViewNavigation> {
    const load: object = {};
    this.unheard.add(load);
    this.page = page;
    const going: Promise<WebViewNavigation> = go();
    going.then(({ kind }) => {
      if (kind !== WebViewNavigationKind.Started)
        this.unheard.delete(load);
    }, () => this.unheard.delete(load));
    return going;
  }

  // Whether a load starts here that the pane asked for.
  public hear(before: PaneStatus, next: PaneStatus): boolean {
    if (next.state !== PaneState.Loading) {
      if (next.url !== this.page)
        this.unheard.clear();
      return false;
    }
    if (before.state === PaneState.Loading)
      return false;
    const [oldest] = this.unheard;
    return !Object.isUndefined(oldest) && this.unheard.delete(oldest);
  }

  public forget(): void {
    this.unheard.clear();
  }
}
