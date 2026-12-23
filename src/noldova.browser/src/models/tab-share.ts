/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageShare } from "@noldova/browser.protocol";

import type { ShareTarget } from "./share-target.ts";

// One of the person's own tabs shared with a session or a target, with the sites the person let the session use there, from the share's
// start until it ends.
export class TabShare {
  private readonly sites: Set<string> = new Set<string>();
  public readonly instance: string;
  public readonly session: string | null;
  public readonly target: ShareTarget | null;
  public readonly shareId: string = crypto.randomUUID();
  public host: string | null = null;
  private readonly name: string;

  public constructor(instance: string, recipient: string | ShareTarget, agentName: string) {
    this.instance = instance;
    this.session = Object.isString(recipient) ? recipient : null;
    this.target = Object.isString(recipient) ? null : recipient;
    this.name = agentName;
  }

  public get agentName(): string {
    return this.target?.targetLabel ?? this.name;
  }

  public allows(origin: string): boolean {
    return this.sites.has(origin);
  }

  public allow(origin: string): void {
    this.sites.add(origin);
  }

  public disallow(isSite: (origin: string) => boolean): boolean {
    const sites: readonly string[] = [...this.sites].filter(isSite);
    for (const site of sites)
      this.sites.delete(site);
    return sites.length > 0;
  }

  public toShare(): PageShare | null {
    return Object.isNull(this.session) ? null : new PageShare(this.instance, this.session, this.agentName, [...this.sites]);
  }
}
