/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { BrowsingDataPart } from "@noldova/browser.protocol";
import { FailureCode, NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import type { IRuntimePartContext, NotificationHandle } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";

// Clears one part of one profile. The window that asked says itself what wasn't cleared; where it is gone, a notification does, which goes once a later try works,
// from whichever window that comes, and went back at least as far as the ones that failed. The tries run one after the other, so the last one asked for decides whether it stays, however long each takes.
export class PartClearing {
  private readonly context: IRuntimePartContext;
  private readonly profileKey: string;
  private readonly part: BrowsingDataPart;
  private notice: NotificationHandle | null = null;
  private last: Promise<void> = Promise.resolve();
  private hasFailed: boolean = false;
  private from: number = Number.NEGATIVE_INFINITY;
  private saidFrom: number = Number.POSITIVE_INFINITY;

  public constructor(context: IRuntimePartContext, profileKey: string, part: BrowsingDataPart) {
    this.context = context;
    this.profileKey = profileKey;
    this.part = part;
  }

  // Whether the window that asked is gone. A request that took too long has failed in its window, which says so.
  public static isGone(signal: AbortSignal): boolean {
    return signal.aborted && signal.reason !== FailureCode.DeadlineExceeded;
  }

  // The signal is the request's, which ends as the window that asked closes. Without a time, everything of the part goes.
  public runAsync(signal: AbortSignal, since: number | null, clearAsync: () => Promise<void>): Promise<void> {
    const next: Promise<void> = this.last.then(() => this.tryAsync(signal, since ?? Number.NEGATIVE_INFINITY, clearAsync));
    this.last = next.catch(() => undefined);
    return next;
  }

  // For a clearing that takes this part too: once it works, it counts as a try of this part that worked, in the order they were asked for. One that failed says nothing about this part.
  public coverBy(wider: Promise<void>): void {
    const outcome: Promise<boolean> = wider.then(() => true, () => false);
    this.last = this.last.then(async () => {
      if (await outcome)
        this.settle(Number.NEGATIVE_INFINITY);
    });
  }

  // For a tab that closed while its window stays: says that the last try failed, once it has ended.
  public async sayNotClearedAsync(): Promise<void> {
    await this.last;
    if (this.hasFailed)
      this.post();
  }

  private async tryAsync(signal: AbortSignal, from: number, clearAsync: () => Promise<void>): Promise<void> {
    this.from = from;
    try {
      await clearAsync();
      this.settle(from);
    }
    catch (error) {
      this.hasFailed = true;
      if (PartClearing.isGone(signal))
        this.post();
      throw error;
    }
  }

  private settle(from: number): void {
    this.hasFailed = false;
    if (from <= this.saidFrom) {
      this.notice?.dismiss();
      this.notice = null;
      this.saidFrom = Number.POSITIVE_INFINITY;
    }
  }

  private post(): void {
    try {
      this.notice = this.context.postNotification(new NotificationPost(QualifiedName.parse(Resources.notClearedKind), Resources.formatClearingKey(this.part, this.profileKey),
        Resources.notClearedTitles[this.part], Resources.notClearedAdvice, NotificationSeverity.Error, null, [], null));
      this.saidFrom = Math.min(this.saidFrom, this.from);
    }
    catch (error) {
      this.context.log.write(Resources.formatNotClearedUnposted(String(error)));
    }
  }
}
