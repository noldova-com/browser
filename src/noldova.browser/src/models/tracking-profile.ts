/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TrackingChoice } from "./tracking-choice.ts";

// One workspace's protection: the choices that may be in force there, more than one while the main process hasn't answered or after it failed.
export class TrackingProfile {
  private possible: readonly TrackingChoice[] = [TrackingChoice.none];
  private settingValue: Promise<void> | null = null;

  public get setting(): Promise<void> | null {
    return this.settingValue;
  }

  public start(choice: TrackingChoice, setting: Promise<void>): void {
    this.settingValue = setting;
    if (!this.possible.includes(choice))
      this.possible = [...this.possible, choice];
  }

  public take(choice: TrackingChoice, setting: Promise<void>): void {
    if (this.settingValue !== setting)
      return;
    this.possible = [choice];
  }

  public fail(setting: Promise<void>): void {
    if (this.settingValue === setting)
      this.settingValue = null;
  }

  // Whether a page loaded now goes with the protection, or null when that isn't sure.
  public stops(url: string): boolean | null {
    const answers: ReadonlySet<boolean> = new Set(this.possible.map(t => t.stops(url)));
    return answers.size === 1 ? answers.has(true) : null;
  }
}
