/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";

// How many entries pages may add by themselves, for each host and for all together in a span of time, so none can push the person's own out of the history.
export class VisitQuota {
  private readonly times: Map<string, readonly number[]> = new Map<string, readonly number[]>();

  // Whether one more entry fits, which then counts.
  public take(host: string, now: number): boolean {
    let all: number = 0;
    for (const [known, times] of this.times) {
      const recent: readonly number[] = times.filter(t => t > now - Resources.pageVisitsMilliseconds && t <= now);
      if (recent.length === 0)
        this.times.delete(known);
      else
        this.times.set(known, recent);
      all += recent.length;
    }
    const taken: readonly number[] = this.times.get(host) ?? [];
    if (taken.length >= Resources.maximumPageVisits || all >= Resources.maximumPagesVisits)
      return false;
    this.times.set(host, [...taken, now]);
    return true;
  }
}
