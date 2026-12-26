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
// from whichever window that comes. The tries run one after the other, so the last one asked for decides whether it stays, however long each takes.
export class PartClearing {
  private readonly context: IRuntimePartContext;
  private readonly profileKey: string;
  private readonly part: BrowsingDataPart;
  private notice: NotificationHandle | null = null;
  private last: Promise<void> = Promise.resolve();
  private hasFailed: boolean = false;

  public constructor(context: IRuntimePartContext, profileKey: string, part: BrowsingDataPart) {
    this.context = context;
    this.profileKey = profileKey;
    this.part = part;
  }

  // The signal is the request's, which ends as the window that asked closes.
  public runAsync(signal: AbortSignal, clearAsync: () => Promise<void>): Promise<void> {
    const next: Promise<void> = this.last.then(() => this.tryAsync(signal, clearAsync));
    this.last = next.catch(() => undefined);
    return next;
  }

  // For a tab that closed while its window stays: says that the last try failed, once it has ended.
  public async sayNotClearedAsync(): Promise<void> {
    await this.last;
    if (this.hasFailed)
      this.post();
  }

  private async tryAsync(signal: AbortSignal, clearAsync: () => Promise<void>): Promise<void> {
    try {
      await clearAsync();
      this.hasFailed = false;
      this.notice?.dismiss();
      this.notice = null;
    }
    catch (error) {
      this.hasFailed = true;
      // A request that took too long has failed in its window, which says so.
      if (signal.aborted && signal.reason !== FailureCode.DeadlineExceeded)
        this.post();
      throw error;
    }
  }

  private post(): void {
    try {
      this.notice = this.context.postNotification(new NotificationPost(QualifiedName.parse(Resources.notClearedKind), Resources.formatClearingKey(this.part, this.profileKey),
        Resources.notClearedTitles[this.part], Resources.notClearedAdvice, NotificationSeverity.Error, null, [], null));
    }
    catch (error) {
      this.context.log.write(Resources.formatNotClearedUnposted(String(error)));
    }
  }
}
