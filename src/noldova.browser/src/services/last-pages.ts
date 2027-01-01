/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RequestContext } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";
import type { DatabasePageStore } from "./database-page-store.ts";

// The person's own tabs from last time: those the database held as the runtime part started, until a window takes each up. A tab leaves for
// good, so a window that loads again keeps the tabs it has. Each window starts once a run: it is known by its key, which it also keeps when it
// closes and the person opens it again while the app runs.
export class LastPages {
  private readonly waiting: Set<string>;
  private readonly started: Set<string | null> = new Set<string | null>();
  private readonly leaving: Set<string> = new Set<string>();
  private readonly arrivals: Set<string | null> = new Set<string | null>();

  public constructor(pages: DatabasePageStore) {
    this.waiting = new Set<string>(pages.readInstancesOf(Resources.linkProfile));
  }

  public take(instances: readonly string[], window: RequestContext): void {
    this.noteStart(instances, window);
    for (const instance of instances) {
      this.waiting.delete(instance);
      this.leaving.delete(instance);
    }
  }

  // A tab about to move to another window, which may be a new one that opens for it.
  public leave(instance: string): void {
    this.leaving.add(instance);
  }

  // Whether the window began with a tab that moved to it.
  public hasArrived(window: RequestContext): boolean {
    return this.arrivals.has(window.windowKey);
  }

  public isWaiting(instance: string): boolean {
    return this.waiting.has(instance);
  }

  // True once for each window that asks before it took up a page, and never for one that began with a tab that moved to it.
  public begin(instances: readonly string[], window: RequestContext): boolean {
    const isStart: boolean = !this.started.has(window.windowKey);
    this.noteStart(instances, window);
    return isStart && !this.hasArrived(window);
  }

  private noteStart(instances: readonly string[], window: RequestContext): void {
    if (!this.started.has(window.windowKey) && instances.some(t => this.leaving.has(t)))
      this.arrivals.add(window.windowKey);
    this.started.add(window.windowKey);
  }
}
