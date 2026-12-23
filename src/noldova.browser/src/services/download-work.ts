/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WorkKind } from "@noldova/desktop.protocol";
import type { IRuntimePartContext } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";

// Reports each running download as work, so the app asks before it quits and ends one.
export class DownloadWork implements Disposable {
  private static readonly kind: WorkKind = new WorkKind(Resources.downloadKindOne, Resources.downloadKindMany);

  private readonly context: Pick<IRuntimePartContext, "beginWork">;
  private readonly running: Map<string, number> = new Map<string, number>();
  private readonly items: Disposable[] = [];

  public constructor(context: Pick<IRuntimePartContext, "beginWork">) {
    this.context = context;
  }

  // A closed view's downloads go on, so its count comes until its last one ends.
  public follow(viewId: string, running: number): void {
    if (running === 0)
      this.running.delete(viewId);
    else
      this.running.set(viewId, running);
    this.report([...this.running.values()].reduce((total, count) => total + count, 0));
  }

  public [Symbol.dispose](): void {
    this.running.clear();
    this.report(0);
  }

  private report(total: number): void {
    while (this.items.length < total)
      this.items.push(this.context.beginWork(Resources.downloadWork, DownloadWork.kind));
    for (const item of this.items.splice(total))
      item[Symbol.dispose]();
  }
}
