/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PageShares } from "@noldova/browser.protocol";

import type { JsonObject } from "../types/json-value.ts";
import { TabShare } from "./tab-share.ts";

// The person's tabs shared with agent sessions, one session for each tab, kept in memory only, so a restart ends every share. Each change
// is published with every share that is left.
export class TabShares {
  private readonly shares: Map<string, TabShare> = new Map<string, TabShare>();
  private readonly publish: (payload: JsonObject) => void;

  public constructor(publish: (payload: JsonObject) => void) {
    this.publish = publish;
  }

  public find(instance: string): TabShare | null {
    const share: TabShare | undefined = this.shares.get(instance);
    return Object.isUndefined(share) ? null : share;
  }

  public list(): readonly TabShare[] {
    return [...this.shares.values()];
  }

  public forSession(session: string): readonly TabShare[] {
    return [...this.shares.values()].filter(t => t.session === session);
  }

  // Shares the tab with the session, and answers the share it replaces, which ended with it, or null.
  public share(instance: string, session: string, agentName: string): TabShare | null {
    const ended: TabShare | null = this.find(instance);
    this.shares.set(instance, new TabShare(instance, session, agentName));
    this.send();
    return ended;
  }

  public end(instance: string): TabShare | null {
    const ended: TabShare | null = this.find(instance);
    if (Object.isNull(ended))
      return null;
    this.shares.delete(instance);
    this.send();
    return ended;
  }

  public endSession(session: string): readonly TabShare[] {
    const ended: readonly TabShare[] = this.forSession(session);
    for (const share of ended)
      this.shares.delete(share.instance);
    if (ended.length > 0)
      this.send();
    return ended;
  }

  public allow(share: TabShare, origin: string): void {
    share.allow(origin);
    this.send();
  }

  // Takes the site from every share, and answers the shares that had it.
  public forgetSite(origin: string): readonly TabShare[] {
    const had: readonly TabShare[] = [...this.shares.values()].filter(t => t.forget(origin));
    if (had.length > 0)
      this.send();
    return had;
  }

  public toPayload(): JsonObject {
    return new PageShares([...this.shares.values()].map(t => t.toShare())).toJson();
  }

  private send(): void {
    this.publish(this.toPayload());
  }
}
