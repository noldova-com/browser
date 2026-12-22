/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";
import { SiteList } from "./site-list.ts";

// Reads sites as Noldova Desktop does for the privacy of its web views, which takes fewer hosts than a list does and compares a page's host as it is written.
export class TrackingSites {
  public static read(text: string): readonly string[] {
    return SiteList.read(text).hosts.filter(t => Resources.trackingSitePattern.test(t)).slice(0, Resources.maximumTrackingSites);
  }

  public static refusedIn(text: string): readonly string[] {
    const taken: readonly string[] = TrackingSites.read(text);
    return SiteList.read(text).hosts.filter(t => !taken.includes(t));
  }

  public static canHold(url: string): boolean {
    return SiteList.siteOf(url) !== null && Resources.trackingSitePattern.test(TrackingSites.hostOf(url));
  }

  public static matches(url: string, hosts: readonly string[]): boolean {
    const host: string = TrackingSites.hostOf(url);
    return hosts.some(t => host === t || host.endsWith(Resources.formatSubdomainSuffix(t)));
  }

  private static hostOf(url: string): string {
    return URL.parse(url)?.hostname ?? "";
  }
}
