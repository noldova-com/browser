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
  private readonly stop: () => void;

  public constructor(context: IWindowPartContext) {
    this.context = context;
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

  // The person goes on in a page themself, which opens it to any public site again if no agent has it, before the page goes there. Null for a
  // page that keeps to no list because of an agent, which has nothing to wait for.
  public resume(instance: string): Promise<void> | null {
    return this.isListed(instance)
      ? this.context.requestAsync(BrowserMethods.resumePage, new PageRequest(instance).toJson())
        .then(() => undefined, (error: unknown) => this.context.log(Resources.formatPageNotResumed(error)))
      : null;
  }

  public async readAsync(): Promise<boolean> {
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

  public close(): void {
    this.stop();
  }

  private take(listed: ListedPages): void {
    this.isRead.set(true);
    this.current.set(listed);
  }
}
