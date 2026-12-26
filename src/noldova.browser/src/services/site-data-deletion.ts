/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import type { IRuntimePartContext, NotificationHandle } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";

// Deletes what sites saved in a workspace. When the person's own sites aren't all cleared, an error notification says so. It is the runtime part's,
// so it goes once a later try works, from whichever window that comes. The deletions there run one after the other, so the last one asked for decides
// whether it stays, however long each takes.
export class SiteDataDeletion {
  private readonly context: IRuntimePartContext;
  private failure: NotificationHandle | null = null;
  private last: Promise<void> = Promise.resolve();

  public constructor(context: IRuntimePartContext) {
    this.context = context;
  }

  public deleteAsync(): Promise<void> {
    return this.runNextAsync(async () => {
      try {
        await this.clearOwnAsync();
      }
      catch (error) {
        this.postFailure();
        throw error;
      }
    });
  }

  public clearAsync(profileKey: string): Promise<void> {
    return profileKey === Resources.linkProfile ? this.runNextAsync(() => this.clearOwnAsync()) : this.context.webViews.clearProfileAsync(profileKey);
  }

  private runNextAsync(clearAsync: () => Promise<void>): Promise<void> {
    const next = this.last.then(clearAsync);
    this.last = next.catch(() => undefined);
    return next;
  }

  private async clearOwnAsync(): Promise<void> {
    await this.context.webViews.clearProfileAsync(Resources.linkProfile);
    this.failure?.dismiss();
    this.failure = null;
  }

  private postFailure(): void {
    try {
      this.failure = this.context.postNotification(new NotificationPost(QualifiedName.parse(Resources.siteDataNotDeletedKind), Resources.siteDataNotDeletedKey,
        Resources.siteDataNotDeletedTitle, Resources.siteDataNotDeletedAdvice, NotificationSeverity.Error, null, [], null));
    }
    catch (error) {
      this.context.log.write(Resources.formatSiteDataFailureUnposted(String(error)));
    }
  }
}
