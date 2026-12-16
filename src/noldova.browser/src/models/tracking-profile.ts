/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.ts";
import { TrackingChoice } from "./tracking-choice.ts";

// One workspace's protection: what Settings said in turn, and from which of it on the main process may still go by, since it hasn't answered or it refused.
export class TrackingProfile {
  private readonly choices: TrackingChoice[] = [TrackingChoice.none];
  // How many of the oldest choices are gone, which the marks go on counting.
  private dropped: number = 0;
  private first: number = 0;
  private settingValue: Promise<void> | null = null;

  public get setting(): Promise<void> | null {
    return this.settingValue;
  }

  // Where the choices that may be in force now begin, which a load keeps from its start on.
  public get mark(): number {
    return this.first;
  }

  public start(choice: TrackingChoice, setting: Promise<void>): void {
    this.settingValue = setting;
    if (this.choices.at(-1) !== choice)
      this.choices.push(choice);
    if (this.choices.length > Resources.maximumTrackingChoices) {
      this.choices.shift();
      this.dropped++;
    }
  }

  public take(setting: Promise<void>): void {
    if (this.settingValue === setting)
      this.first = this.dropped + this.choices.length - 1;
  }

  public fail(setting: Promise<void>): void {
    if (this.settingValue === setting)
      this.settingValue = null;
  }

  // Whether every choice since the mark stops tracking on the page, or null when they differ there or one of them is gone.
  public stops(url: string, mark: number): boolean | null {
    if (mark < this.dropped)
      return null;
    const answers: ReadonlySet<boolean> = new Set(this.choices.slice(mark - this.dropped).map(t => t.stops(url)));
    return answers.size === 1 ? answers.has(true) : null;
  }
}
