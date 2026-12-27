/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BrowsingDataLeft, BrowsingDataPart, BrowsingDataRequest } from "@noldova/browser.protocol";
import type { IRuntimePartContext } from "@noldova/desktop.runtime";

import { Resources } from "../resources.ts";
import { PartClearing } from "./part-clearing.ts";

// The clearing of each part of each profile, which waits for no other, except that what sites saved takes their saved files with it: a later clearing of those files comes after it.
export class BrowsingDataClearing {
  private readonly context: IRuntimePartContext;
  private readonly parts: Map<string, PartClearing> = new Map<string, PartClearing>();

  public constructor(context: IRuntimePartContext) {
    this.context = context;
  }

  // The signal is the request's, which ends as the window that asked closes. What goes with the part only after it, such as a workspace's zoom levels, comes last: when that
  // fails, the part wasn't all cleared, but the saved files are gone, which the answer says. It's null once all is cleared.
  public async runAsync(request: BrowsingDataRequest, signal: AbortSignal, clearAsync: () => Promise<void>, finishAsync: () => Promise<void>): Promise<BrowsingDataLeft | null> {
    const taken: PromiseWithResolvers<void> = Promise.withResolvers<void>();
    const cleared: Promise<void> = this.of(request).runAsync(signal, request.since, async () => {
      await clearAsync();
      taken.resolve();
      await finishAsync();
    });
    if (request.part !== BrowsingDataPart.SiteData) {
      await cleared;
      return null;
    }
    this.of(new BrowsingDataRequest(request.profileKey, BrowsingDataPart.SavedFiles)).coverBy(taken.promise);
    try {
      await cleared;
      return null;
    }
    catch (error) {
      taken.reject(error);
      await taken.promise;
      this.context.log.write(Resources.formatLeftAfterClearing(request.part, String(error)));
      return new BrowsingDataLeft(request.part);
    }
  }

  public of({ profileKey, part }: BrowsingDataRequest): PartClearing {
    const key: string = Resources.formatClearingKey(part, profileKey);
    const clearing: PartClearing = this.parts.get(key) ?? new PartClearing(this.context, profileKey, part);
    this.parts.set(key, clearing);
    return clearing;
  }
}
