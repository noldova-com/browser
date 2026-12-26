/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ClientClosure, RequestContext } from "@noldova/desktop.runtime";

import type { ClosedTab } from "../models/closed-tab.ts";
import { PageHolder } from "../models/page-holder.ts";
import type { DatabaseLastTabStore } from "./database-last-tab-store.ts";

// The closed tab a window closes with, kept on disk so that window or the app's next start brings it back, when no other window stays and none opens a tab before that. It
// is one of the closed tabs all along, so what takes it off their list, as clearing the history does, takes it off the disk too.
export class LastTab {
  private readonly store: DatabaseLastTabStore;
  private kept: ClosedTab | null;
  private closing: PageHolder | null = null;
  private closingKey: string | null = null;

  public constructor(store: DatabaseLastTabStore, isRestored: boolean) {
    this.store = store;
    this.kept = store.read(isRestored);
  }

  // Null when the last start had none, and once a window opened a tab or closed with one.
  public get fromLastTime(): ClosedTab | null {
    return Object.isNull(this.closing) ? this.kept : null;
  }

  // A window with the closed one's key is that window, opened again, as with the Dock icon on macOS; any other in the same run is a new one.
  public tabFor(window: RequestContext): ClosedTab | null {
    return !Object.isNull(this.closingKey) && this.closingKey === window.windowKey ? this.kept : this.fromLastTime;
  }

  public keep(tab: ClosedTab, window: RequestContext): void {
    this.store.write(tab);
    this.kept = tab;
    this.closing = new PageHolder(window);
    this.closingKey = window.windowKey;
  }

  // The window closes with none of its pages, so a tab it kept before, as when the person kept it open then, doesn't come back. One another window closed with stays.
  public release(window: RequestContext): void {
    if (Object.isNull(this.closing) || this.closing.isOf(window))
      this.drop();
  }

  public drop(): void {
    if (Object.isNull(this.kept))
      return;
    this.store.delete();
    this.kept = null;
    this.closing = null;
    this.closingKey = null;
  }

  public follow(tabs: readonly ClosedTab[]): void {
    if (!Object.isNull(this.kept) && !tabs.includes(this.kept))
      this.drop();
  }

  // A window that closed while others stay open is gone for good, and its tabs with it.
  public closeWindow(closure: ClientClosure): void {
    if (closure.isForgotten && this.closing?.isClosedBy(closure) === true)
      this.drop();
  }
}
