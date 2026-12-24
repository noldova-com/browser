/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewDownloadPermit } from "@noldova/desktop.protocol";
import type { IRuntimeWebViews } from "@noldova/desktop.runtime";

// Says for each of the person's tabs whether it may download files, beside the person's own choice in the window.
export class DownloadPermits {
  private readonly views: IRuntimeWebViews;
  private readonly wanted: Map<string, WebViewDownloadPermit> = new Map<string, WebViewDownloadPermit>();
  // The views whose wanted permit Noldova Desktop has.
  private readonly given: Set<string> = new Set<string>();

  public constructor(views: IRuntimeWebViews) {
    this.views = views;
  }

  // Settles once Noldova Desktop has the permit. It gets each one once, since it ends a wait by itself with the tab's next page.
  public async applyAsync(viewId: string, isOpen: boolean): Promise<void> {
    const before: WebViewDownloadPermit | undefined = this.wanted.get(viewId);
    const permit: WebViewDownloadPermit = DownloadPermits.next(before, isOpen);
    if (permit === before && this.given.has(viewId))
      return;
    this.given.delete(viewId);
    this.wanted.set(viewId, permit);
    await this.views.setDownloadsAsync(viewId, permit);
    this.given.add(viewId);
  }

  // Noldova Desktop reports a view it has no permit for: a new one, or one it still shows after it connected again.
  public meet(viewId: string): void {
    this.given.delete(viewId);
  }

  public forget(viewId: string): void {
    this.given.delete(viewId);
    this.wanted.delete(viewId);
  }

  // The page an agent leaves behind may still answer the agent's click, so there each download waits for the person.
  private static next(before: WebViewDownloadPermit | undefined, isOpen: boolean): WebViewDownloadPermit {
    if (!isOpen)
      return WebViewDownloadPermit.Refuse;
    return before === WebViewDownloadPermit.Refuse ? WebViewDownloadPermit.Wait : before ?? WebViewDownloadPermit.Allow;
  }
}
