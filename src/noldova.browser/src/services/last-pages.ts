/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";
import type { DatabasePageStore } from "./database-page-store.ts";

// The person's own tabs from last time: those the database held as the runtime part started, until a window takes each up. A tab leaves for
// good, so a window that loads again keeps the tabs it has.
export class LastPages {
  private readonly waiting: Set<string>;
  private isStart: boolean = true;

  public constructor(pages: DatabasePageStore) {
    this.waiting = new Set<string>(pages.readInstancesOf(Resources.linkProfile));
  }

  public take(instances: readonly string[]): void {
    this.isStart = false;
    for (const instance of instances)
      this.waiting.delete(instance);
  }

  public isWaiting(instance: string): boolean {
    return this.waiting.has(instance);
  }

  // True once, for the first window that asks before any took up a page.
  public begin(): boolean {
    const isStart: boolean = this.isStart;
    this.isStart = false;
    return isStart;
  }
}
