/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { BrowserEvents, BrowserMethods, ListedPages, PageRequest } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { PageAnswers } from "./page-answers.ts";

// Which of the person's tabs open only the workspace's sites because of an agent. Every other tab of their own browsing opens any public site.
export class PageListings {
  private readonly context: IWindowPartContext;
  private readonly current: WritableSignal<ListedPages> = signal(new ListedPages([], [], []));
  private readonly isRead: WritableSignal<boolean> = signal(false);
  private readonly tell: () => void;
  private readonly stop: () => void;
  private reading: Promise<boolean> | null = null;

  public constructor(context: IWindowPartContext, tell: () => void = () => undefined) {
    this.context = context;
    this.tell = tell;
    this.stop = context.onEvent(BrowserEvents.listedPages, t => this.take(PageAnswers.readListedPages(t)));
  }

  // The tabs an agent acted in, which hold the tabs opened from them to the workspace's sites too.
  public get held(): readonly string[] {
    return this.current().held;
  }

  // Whether an agent acted in the tab, which the person can take over.
  public isHeld(instance: string): boolean {
    return this.current().held.includes(instance);
  }

  // Whether a page opens only its workspace's sites. A page of an app's workspace always does.
  public keepsToList(instance: string, profileKey: string): boolean {
    return profileKey !== Resources.linkProfile || this.isListed(instance);
  }

  // Whether one of the person's tabs opens only the workspace's sites because of an agent.
  public isListed(instance: string): boolean {
    return this.isHeld(instance) || this.current().opened.includes(instance);
  }

  // Whether an earlier answer to what a page may use doesn't count in a view that opens now. That goes for every page of an app's workspace, which is
  // there for an agent, and for each tab while the runtime part hasn't said.
  public keepsAsking(instance: string, profileKey: string): boolean {
    return profileKey !== Resources.linkProfile || !this.isRead() || this.current().asking.includes(instance);
  }

  // Whether an agent has one of the person's tabs, until they take it over, or acted in a page of an app's workspace, as far as this window knows:
  // any page counts as one while the runtime part hasn't said.
  public isAgents(instance: string, profileKey: string): boolean {
    return !this.isRead() || (profileKey === Resources.linkProfile ? this.isListed(instance) : this.current().asking.includes(instance));
  }

  // Settles once the runtime part has said it first, or couldn't.
  public async prepareAsync(): Promise<void> {
    await (this.reading ?? this.readAsync());
  }

  // The person goes on in a page themself, which opens it to any public site again if no agent has it, before the page goes there. Null for a
  // page that keeps to no list because of an agent, which has nothing to wait for.
  public resume(instance: string): Promise<void> | null {
    return this.isListed(instance)
      ? this.context.requestAsync(BrowserMethods.resumePage, new PageRequest(instance).toJson())
        .then(() => undefined, (error: unknown) => this.context.log(Resources.formatPageNotResumed(error)))
      : null;
  }

  public readAsync(): Promise<boolean> {
    this.reading = this.readListedAsync();
    return this.reading;
  }

  public close(): void {
    this.stop();
  }

  private async readListedAsync(): Promise<boolean> {
    try {
      const before: ListedPages = this.current();
      const listed: ListedPages = PageAnswers.readListedPages(await this.context.requestAsync(BrowserMethods.readListedPages, null));
      if (this.current() === before)
        this.take(listed);
      return true;
    }
    catch (error) {
      this.context.log(Resources.formatListedPagesNotRead(error));
      return false;
    }
  }

  private take(listed: ListedPages): void {
    this.isRead.set(true);
    this.current.set(listed);
    this.tell();
  }
}
