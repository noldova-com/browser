/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WatchedTab } from "../../src/models/watched-tab.ts";

describe("WatchedTab", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("acts once after the wait, unless another wait begins or it stops", () => {
    const tab: WatchedTab = new WatchedTab("page-1", true, false, false);
    const acts: string[] = [];
    tab.waitFor(2_000, () => acts.push("first"));
    vi.advanceTimersByTime(1_999);
    tab.waitFor(2_000, () => acts.push("second"));
    vi.advanceTimersByTime(2_000);
    tab.waitFor(2_000, () => acts.push("third"));
    tab.stopWaiting();
    tab.stopWaiting();
    vi.advanceTimersByTime(5_000);

    expect([acts, tab.instance, tab.isNew]).toEqual([["second"], "page-1", true]);
  });

  it("is the person's when it is new and no page opened it, nor a restart, until its first page shows", () => {
    const tabs: readonly WatchedTab[] = [[true, false, false], [true, true, false], [true, false, true], [false, false, false]]
      .map(([isNew = false, isOpenedByPage = false, isRestored = false]) => new WatchedTab("page-1", isNew, isOpenedByPage, isRestored));
    const before: readonly (readonly boolean[])[] = tabs.map(t => [t.isOpenedByPerson, t.isOpenedByPage]);
    tabs.forEach(t => t.endOpening());

    expect(before).toEqual([[true, false], [false, true], [false, false], [false, false]]);
    expect(tabs.some(t => t.isOpenedByPerson || t.isOpenedByPage)).toBe(false);
  });
});
