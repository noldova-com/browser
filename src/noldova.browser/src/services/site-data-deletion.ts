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
// so it goes once a later try works, from whichever window that comes.
export class SiteDataDeletion {
  private readonly context: IRuntimePartContext;
  private failure: NotificationHandle | null = null;

  public constructor(context: IRuntimePartContext) {
    this.context = context;
  }

  public async deleteAsync(): Promise<void> {
    try {
      await this.clearAsync(Resources.linkProfile);
    }
    catch (error) {
      this.postFailure();
      throw error;
    }
  }

  public async clearAsync(profileKey: string): Promise<void> {
    await this.context.webViews.clearProfileAsync(profileKey);
    if (profileKey !== Resources.linkProfile)
      return;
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
