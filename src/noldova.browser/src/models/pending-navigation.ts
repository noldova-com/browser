/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ExpectedLoad } from "./expected-load.ts";
import { PendingLoad } from "./pending-load.ts";

// Whether a view's main frame waits for the next document of a navigation, from the navigation's start until the frame committed a
// document or the navigation ended without one.
export class PendingNavigation {
  private ends: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private starts: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private pending: PendingLoad | null = null;
  private expected: ExpectedLoad | null = null;
  private mainFrameId: string;

  public constructor(frameId: string) {
    this.mainFrameId = frameId;
  }

  public get frameId(): string {
    return this.mainFrameId;
  }

  public get isPending(): boolean {
    return !Object.isNull(this.pending);
  }

  // The navigation whose document the frame waits for, or null when none is pending.
  public get load(): PendingLoad | null {
    return this.pending;
  }

  // Settles once no navigation is pending, at once when none is.
  public get ended(): Promise<void> {
    return this.isPending ? this.ends.promise : Promise.resolve();
  }

  // Settles at the next navigation's start.
  public get started(): Promise<void> {
    return this.starts.promise;
  }

  // A read of the frame tree names the main frame, which a view can replace, as when its page crashed.
  public rename(frameId: string): void {
    this.mainFrameId = frameId;
  }

  // Has the next start at the expected address count as the agent's own, or no start with null.
  public expect(expected: ExpectedLoad | null): void {
    this.expected = expected;
  }

  public start(url: string): void {
    if (!this.isPending)
      this.ends = Promise.withResolvers<void>();
    if (!Object.isNull(this.expected) && this.expected.matches(url)) {
      this.pending = new PendingLoad(url, this.expected.share);
      this.expected = null;
    }
    else
      this.pending = new PendingLoad(url, null);
    this.starts.resolve();
    this.starts = Promise.withResolvers<void>();
  }

  public end(): void {
    if (!this.isPending)
      return;
    this.pending = null;
    this.ends.resolve();
  }
}
