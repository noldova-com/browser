/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, computed, signal } from "@angular/core";
import { BrowserEvents, BrowserMethods, type HistoryListing, HistoryRequest, type HistoryVisit, SiteRequest, VisitRequest } from "@noldova/browser.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources.ts";
import { HistoryDay } from "../models/history-day.ts";
import { HistoryEntry } from "../models/history-entry.ts";
import { PageAnswers } from "./page-answers.ts";

// What one History page shows: the entries that hold what the person searches there, kept current while pages are visited and removed.
export class HistoryList {
  private readonly context: IWindowPartContext;
  private readonly stops: readonly (() => void)[];
  private readonly visits: WritableSignal<readonly HistoryVisit[]> = signal([]);
  private readonly images: WritableSignal<ReadonlyMap<string, string>> = signal(new Map<string, string>());
  private readonly searched: WritableSignal<string> = signal("");
  private readonly more: WritableSignal<boolean> = signal(false);
  private readonly read: WritableSignal<boolean> = signal(false);
  private readonly failed: WritableSignal<boolean> = signal(false);
  private readonly saving: WritableSignal<boolean> = signal(false);
  private readonly start: WritableSignal<number> = signal(HistoryDay.startOf(Date.now()));
  private words: string = "";
  private timer: ReturnType<typeof setTimeout> | undefined = undefined;
  private midnight: ReturnType<typeof setTimeout> | undefined = undefined;
  private serial: number = 0;
  private isClosed: boolean = false;

  public readonly days: Signal<readonly HistoryDay[]> = computed(() => HistoryDay.group(this.visits().map(t => HistoryEntry.of(t, this.images()))));
  // The words the shown entries hold, which are those in the field once they're read.
  public readonly shownWords: Signal<string> = this.searched.asReadonly();
  public readonly hasMore: Signal<boolean> = this.more.asReadonly();
  public readonly isRead: Signal<boolean> = this.read.asReadonly();
  public readonly hasFailed: Signal<boolean> = this.failed.asReadonly();
  public readonly isSaving: Signal<boolean> = this.saving.asReadonly();
  public readonly today: Signal<number> = this.start.asReadonly();
  public readonly yesterday: Signal<number> = computed(() => HistoryDay.startOf(this.start(), -1));

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.saving.set(this.readSaving());
    this.stops = [
      context.onEvent(BrowserEvents.historyChanged, () => this.expectChange()),
      context.onSettingChanged(Resources.saveHistorySetting, () => this.saving.set(this.readSaving()))
    ];
    this.followDays();
    void this.readAsync(0);
  }

  public search(words: string): void {
    this.words = words;
    this.readLater(Resources.historySearchDelayMilliseconds);
  }

  public showMoreAsync(): Promise<void> {
    return this.readAsync(this.visits().length + 1);
  }

  public async removeAsync(id: number): Promise<void> {
    await this.context.requestAsync(BrowserMethods.removeVisit, new VisitRequest(id).toJson());
    this.leaveOut(t => t.id === id);
  }

  public async removeSiteAsync(host: string): Promise<void> {
    await this.context.requestAsync(BrowserMethods.removeSiteVisits, new SiteRequest(host).toJson());
    this.leaveOut(t => URL.parse(t.url)?.host === host);
  }

  public async clearAsync(): Promise<void> {
    await this.context.requestAsync(BrowserMethods.clearHistory, null);
    this.leaveOut(() => true);
  }

  public close(): void {
    this.isClosed = true;
    this.serial++;
    clearTimeout(this.timer);
    clearTimeout(this.midnight);
    for (const stop of this.stops)
      stop();
  }

  private readSaving(): boolean {
    return this.context.readSetting(Resources.saveHistorySetting) === true;
  }

  private followDays(): void {
    const now: number = Date.now();
    this.start.set(HistoryDay.startOf(now));
    this.midnight = setTimeout(() => this.followDays(), HistoryDay.startOf(now, 1) - now);
  }

  // Pages that load one after another read the list again once, not once each.
  private expectChange(): void {
    if (Object.isUndefined(this.timer))
      this.readLater(Resources.historyChangeDelayMilliseconds);
  }

  private readLater(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.readAsync(this.words === this.searched() ? this.visits().length : 0);
    }, delay);
  }

  // An answer that was on its way may still hold what was removed, so the list is read again. A page that closed before its removal ended reads nothing more.
  private leaveOut(isRemoved: (visit: HistoryVisit) => boolean): void {
    if (this.isClosed)
      return;
    this.serial++;
    this.visits.update(t => t.filter(u => !isRemoved(u)));
    this.readLater(Resources.historyChangeDelayMilliseconds);
  }

  // Reads from the latest entry on until it has that many, or a first part when none are asked for.
  private async readAsync(count: number): Promise<void> {
    const serial: number = ++this.serial;
    const words: string = this.words;
    const visits: Map<number, HistoryVisit> = new Map<number, HistoryVisit>();
    const images: Map<string, string> = new Map<string, string>();
    try {
      let last: HistoryVisit | null = null;
      let hasMore: boolean = true;
      while (hasMore && (Object.isNull(last) || visits.size < count)) {
        const listing: HistoryListing = PageAnswers.readHistoryListing(await this.context.requestAsync(BrowserMethods.readHistory, new HistoryRequest(words, last).toJson()));
        if (serial !== this.serial)
          return;
        for (const visit of listing.visits)
          visits.set(visit.id, visit);
        for (const icon of listing.icons)
          images.set(icon.host, icon.image);
        last = listing.visits.at(-1) ?? null;
        hasMore = listing.hasMore && !Object.isNull(last);
      }
      this.images.set(images);
      this.visits.set([...visits.values()]);
      this.searched.set(words);
      this.more.set(hasMore);
      this.failed.set(false);
      this.read.set(true);
    }
    catch (error) {
      this.context.log(Resources.formatHistoryNotRead(error));
      if (serial === this.serial)
        this.failed.set(true);
    }
  }
}
