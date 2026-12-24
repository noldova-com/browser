/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";

// How many entries pages may add by themselves, for each site and span of time, so none can push the person's own out of the history.
export class VisitQuota {
  private readonly times: Map<string, readonly number[]> = new Map<string, readonly number[]>();

  // Whether one more entry fits, which then counts.
  public take(host: string, now: number): boolean {
    for (const [site, times] of this.times) {
      const recent: readonly number[] = times.filter(t => t > now - Resources.pageVisitsMilliseconds && t <= now);
      if (recent.length === 0)
        this.times.delete(site);
      else
        this.times.set(site, recent);
    }
    const site: string = VisitQuota.siteOf(host);
    const taken: readonly number[] = this.times.get(site) ?? [];
    if (taken.length >= Resources.maximumPageVisits)
      return false;
    this.times.set(site, [...taken, now]);
    return true;
  }

  // The last two labels, so a page can't get more by moving through names below its own.
  private static siteOf(host: string): string {
    return host.split(Resources.hostLabelSeparator).slice(-2).join(Resources.hostLabelSeparator);
  }
}
