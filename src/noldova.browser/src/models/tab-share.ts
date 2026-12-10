/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageShare } from "@noldova/browser.protocol";

// One of the person's own tabs shared with one agent session, with the sites the person let the session use there, from the share's
// start until it ends.
export class TabShare {
  private readonly sites: Set<string> = new Set<string>();
  public readonly instance: string;
  public readonly session: string;
  public readonly agentName: string;

  public constructor(instance: string, session: string, agentName: string) {
    this.instance = instance;
    this.session = session;
    this.agentName = agentName;
  }

  public allows(origin: string): boolean {
    return this.sites.has(origin);
  }

  public allow(origin: string): void {
    this.sites.add(origin);
  }

  public forget(origin: string): boolean {
    return this.sites.delete(origin);
  }

  public toShare(): PageShare {
    return new PageShare(this.instance, this.session, this.agentName, [...this.sites]);
  }
}
