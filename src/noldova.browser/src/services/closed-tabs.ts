/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ClosedPageListing } from "@noldova/browser.protocol";

import type { ClosedTab } from "../models/closed-tab.ts";
import { Visit } from "../models/visit.ts";
import { Resources } from "../resources.ts";

// The tabs of their own that the person closed, the last one first. Only in memory, so none but LastTab's outlives the app, and what a tab was held to goes with it.
export class ClosedTabs {
  private readonly settle: (tabs: readonly ClosedTab[]) => void;
  private readonly tell: () => void;
  private tabs: readonly ClosedTab[] = [];
  // Those of the list and those set aside, in the order they closed in.
  private order: readonly ClosedTab[] = [];
  private limit: number = Resources.maximumClosedTabs;
  // Those that closed with their group before it was saved. Nobody sees them, and what the person clears goes from here too.
  private aside: ReadonlySet<ClosedTab> = new Set<ClosedTab>();

  // The first function takes what leaves the list off the disk, and the second tells of the change.
  public constructor(settle: (tabs: readonly ClosedTab[]) => void, tell: () => void) {
    this.settle = settle;
    this.tell = tell;
  }

  public get listing(): ClosedPageListing {
    return new ClosedPageListing(this.tabs.map(t => t.page));
  }

  public add(tab: ClosedTab): void {
    this.change([tab, ...this.order.filter(t => t.page.instance !== tab.page.instance)]);
  }

  // The tabs from last time, as they stood in the window, the first one on top. The list grows by them, so none falls off it.
  public putAway(tabs: readonly ClosedTab[]): void {
    this.limit += tabs.length;
    this.change([...tabs, ...this.order]);
  }

  public setAside(tab: ClosedTab): void {
    this.aside = new Set<ClosedTab>([...this.aside, tab]);
    this.order = [tab, ...this.order];
  }

  // Their group is saved, so they aren't among the closed tabs too.
  public dropAside(instances: ReadonlySet<string>): void {
    this.leaveAside(t => !instances.has(t.page.instance));
  }

  // Their group could not be saved, so they are closed tabs like any other, each behind those that closed after it.
  public addAside(instances: ReadonlySet<string>): void {
    this.aside = new Set<ClosedTab>([...this.aside].filter(t => !instances.has(t.page.instance)));
    this.change(this.order);
  }

  // The one closed last without an instance. Null when it isn't there, as once another window took it.
  public find(instance: string | null): ClosedTab | null {
    return this.tabs.find(t => Object.isNull(instance) || t.page.instance === instance) ?? null;
  }

  public remove(tab: ClosedTab): void {
    this.change(this.order.filter(t => t !== tab));
  }

  // The address is the one the history keeps for a page, which can lack a part of the tab's own, such as the one after `#`.
  public removePage(url: string): void {
    this.keep(t => Visit.read(t.page.url, 0)?.url !== url);
  }

  public removeSite(host: string): void {
    this.keep(t => URL.parse(t.page.url)?.host !== host);
  }

  // Those closed since then, or all of them without a time.
  public clear(since: number | null): void {
    this.keep(t => !Object.isNull(since) && t.closedAt < since);
  }

  private keep(stays: (tab: ClosedTab) => boolean): void {
    this.leaveAside(stays);
    this.change(this.order.filter(stays));
  }

  private leaveAside(stays: (tab: ClosedTab) => boolean): void {
    this.order = this.order.filter(t => !this.aside.has(t) || stays(t));
    this.aside = new Set<ClosedTab>([...this.aside].filter(stays));
  }

  // The list stays as it was when the disk keeps a tab, so what the person does again to remove that tab finds it.
  private change(order: readonly ClosedTab[]): void {
    const tabs: readonly ClosedTab[] = order.filter(t => !this.aside.has(t)).slice(0, this.limit);
    const isSame: boolean = tabs.length === this.tabs.length && tabs.every((t, index) => t === this.tabs[index]);
    if (!isSame)
      this.settle(tabs);
    this.order = order.filter(t => this.aside.has(t) || tabs.includes(t));
    this.tabs = tabs;
    if (!isSame)
      this.tell();
  }
}
