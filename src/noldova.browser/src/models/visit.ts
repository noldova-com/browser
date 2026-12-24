/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";

// A page the person was on: the address the history keeps for it, and the day and time they were there. One address and day is one entry.
export class Visit {
  public readonly url: string;
  public readonly host: string;
  public readonly day: string;
  public readonly visitedAt: number;

  private constructor(url: string, host: string, visitedAt: number) {
    this.url = url;
    this.host = host;
    this.visitedAt = visitedAt;
    this.day = Visit.dayOf(new Date(visitedAt));
  }

  // Null for an address the history doesn't keep: one that isn't on the web, or that is too long.
  public static read(address: string, visitedAt: number): Visit | null {
    const url: URL | null = URL.parse(address);
    if (Object.isNull(url) || !Resources.webProtocols.includes(url.protocol))
      return null;
    url.username = "";
    url.password = "";
    url.hash = Visit.routeOf(url.hash);
    return url.href.length > Resources.maximumVisitUrlLength ? null : new Visit(url.href, url.host, visitedAt);
  }

  public static titleOf(title: string): string {
    return title.slice(0, Resources.maximumVisitTitleLength * 4).replace(Resources.titleControlPattern, " ").trim().slice(0, Resources.maximumVisitTitleLength)
      .replace(Resources.cutCharacterPattern, "").toWellFormed();
  }

  // The part after `#` can hold a sign-in token, so only one that a site uses as its path stays, up to its own query, and none that gives a value.
  private static routeOf(hash: string): string {
    if (!Resources.routePrefixes.some(t => hash.startsWith(t)))
      return "";
    const [route = ""]: readonly string[] = hash.split(Resources.routeQueryStart, 1);
    return route.includes(Resources.routeValueSign) ? "" : route;
  }

  // The day on the person's own clock.
  private static dayOf(moment: Date): string {
    return [moment.getFullYear(), moment.getMonth() + 1, moment.getDate()].map(t => String(t).padStart(2, "0")).join("-");
  }
}
