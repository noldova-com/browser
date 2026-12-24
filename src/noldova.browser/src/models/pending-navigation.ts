/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ExpectedLoad } from "./expected-load.ts";
import { MainFrame } from "./main-frame.ts";
import { PendingLoad } from "./pending-load.ts";

// Whether a view's main frame waits for the next document of a navigation, from the navigation's start until the frame committed a
// document or the navigation ended without one.
export class PendingNavigation {
  private ends: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private starts: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private pending: PendingLoad | null = null;
  private expected: ExpectedLoad | null = null;
  private readonly frame: MainFrame;

  public constructor(frameId: string, address: string) {
    this.frame = new MainFrame(frameId, address);
  }

  public get frameId(): string {
    return this.frame.id;
  }

  // The address the frame last showed, which a pending navigation leaves as it is.
  public get address(): string {
    return this.frame.address;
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

  // A commit or a read of the frame tree names the main frame, which a view can replace, as when its page crashed, and the address it shows.
  public show(frameId: string, address: string): void {
    this.frame.show(frameId, address);
  }

  // The page moved within its document.
  public move(address: string): void {
    this.frame.move(address);
  }

  // Has the next start at the expected address count as the agent's own, or no start with null.
  public expect(expected: ExpectedLoad | null): void {
    this.expected = expected;
  }

  public start(url: string): void {
    if (!this.isPending)
      this.ends = Promise.withResolvers<void>();
    if (!Object.isNull(this.expected) && this.expected.matches(url)) {
      this.pending = new PendingLoad(url, this.expected.share, this.frame);
      this.expected = null;
    }
    else
      this.pending = new PendingLoad(url, null, this.frame);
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
