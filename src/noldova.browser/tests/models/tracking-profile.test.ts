/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from "vitest";

import { TrackingChoice } from "../../src/models/tracking-choice.ts";
import { TrackingProfile } from "../../src/models/tracking-profile.ts";

const PAGE: string = "https://news.example/";
const ON: TrackingChoice = new TrackingChoice(true, []);
const OFF: TrackingChoice = new TrackingChoice(false, []);

function stopsNow(profile: TrackingProfile): boolean | null {
  return profile.stops(PAGE, profile.mark);
}

describe("TrackingProfile", () => {
  it("has no protection before a choice, isn't sure while one is given, and goes by it once it is taken", () => {
    const profile: TrackingProfile = new TrackingProfile();
    const setting: Promise<void> = Promise.resolve();
    const before: readonly unknown[] = [stopsNow(profile), profile.setting];
    profile.start(ON, setting);
    const given: readonly unknown[] = [stopsNow(profile), profile.setting === setting];
    profile.take(setting);

    expect([before, given, stopsNow(profile), profile.setting === setting]).toEqual([[false, null], [null, true], true, true]);
  });

  it("isn't sure after a refusal, has nothing given then, and is sure again once the same choice is taken", () => {
    const profile: TrackingProfile = new TrackingProfile();
    const refused: Promise<void> = Promise.resolve();
    const retried: Promise<void> = Promise.resolve();
    profile.start(ON, refused);
    profile.fail(refused);
    const failed: readonly unknown[] = [stopsNow(profile), profile.setting];
    profile.start(ON, retried);
    const again: unknown = stopsNow(profile);
    profile.take(retried);

    expect([failed, again, stopsNow(profile)]).toEqual([[null, null], null, true]);
  });

  it("goes by the last choice given alone: an earlier one's answer, taken or refused, changes nothing", () => {
    const profile: TrackingProfile = new TrackingProfile();
    const first: Promise<void> = Promise.resolve();
    const second: Promise<void> = Promise.resolve();
    const third: Promise<void> = Promise.resolve();
    profile.start(ON, first);
    profile.start(OFF, second);
    profile.take(first);
    profile.fail(first);
    const early: readonly unknown[] = [stopsNow(profile), profile.setting === second];
    profile.take(second);
    const taken: unknown = stopsNow(profile);
    profile.start(ON, third);
    profile.take(third);

    expect([early, taken, stopsNow(profile)]).toEqual([[null, true], false, true]);
  });

  it("keeps a bounded number of choices: isn't sure for a mark older than them, and is for a later one", () => {
    const profile: TrackingProfile = new TrackingProfile();
    const marks: number[] = [];
    for (let index: number = 0; index < 100; index++) {
      const setting: Promise<void> = Promise.resolve();
      profile.start(new TrackingChoice(true, [`site-${index}.example`]), setting);
      profile.take(setting);
      marks.push(profile.mark);
    }

    expect([profile.stops(PAGE, marks[0] ?? 0), profile.stops(PAGE, marks[83] ?? 0), profile.stops(PAGE, marks[84] ?? 0), profile.stops("https://site-98.example/", marks[84] ?? 0), stopsNow(profile)])
      .toEqual([null, null, true, null, true]);
  });

  it("answers for a mark by every choice since, also by one taken back, and is sure where they agree", () => {
    const profile: TrackingProfile = new TrackingProfile();
    const give = (choice: TrackingChoice): void => {
      const setting: Promise<void> = Promise.resolve();
      profile.start(choice, setting);
      profile.take(setting);
    };
    give(ON);
    const mark: number = profile.mark;
    give(new TrackingChoice(true, ["shop.example"]));
    give(new TrackingChoice(true, []));

    expect([profile.stops(PAGE, mark), profile.stops("https://shop.example/", mark), profile.stops("https://shop.example/", profile.mark)]).toEqual([true, null, true]);
  });
});
