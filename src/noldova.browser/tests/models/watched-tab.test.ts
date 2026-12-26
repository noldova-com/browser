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
    const tab: WatchedTab = new WatchedTab("page-1", true, false);
    const acts: string[] = [];
    tab.waitFor(2_000, () => acts.push("first"));
    vi.advanceTimersByTime(1_999);
    tab.waitFor(2_000, () => acts.push("second"));
    vi.advanceTimersByTime(2_000);
    tab.waitFor(2_000, () => acts.push("third"));
    tab.stopWaiting();
    tab.stopWaiting();
    vi.advanceTimersByTime(5_000);

    expect([acts, tab.instance, tab.isNew, tab.isOpenedByPage]).toEqual([["second"], "page-1", true, false]);
  });
});
