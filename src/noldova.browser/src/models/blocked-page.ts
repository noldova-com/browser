/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BlockedHost } from "@noldova/browser.protocol";

import { Resources } from "../resources.ts";

export class BlockedPage {
  private readonly hosts: Map<string, number> = new Map<string, number>();
  public readonly url: string;
  private blocked: number = 0;
  // Whether the page was loaded with cross-site tracking stopped, or null when that isn't sure.
  public isTrackingStopped: boolean | null = null;

  public constructor(url: string) {
    this.url = url;
  }

  public get count(): number {
    return this.blocked;
  }

  public add(host: string): void {
    this.blocked++;
    this.hosts.set(host, (this.hosts.get(host) ?? 0) + 1);
  }

  public listHosts(): readonly BlockedHost[] {
    return [...this.hosts].map(([host, count]) => new BlockedHost(host, count)).sort((a, b) => b.count - a.count).slice(0, Resources.maximumBlockedHosts);
  }
}
