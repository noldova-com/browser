/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Visit } from "../../src/models/visit.ts";
import type { WaitingMove } from "../../src/models/waiting-move.ts";
import { WatchedTab } from "../../src/models/watched-tab.ts";
import { MissingPartError } from "../fixtures/missing-part.error.ts";

describe("WatchedTab", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("acts once after the wait, unless another wait begins or it stops, and tells the move that waits, which doesn't act once it was dropped", () => {
    const tab: WatchedTab = new WatchedTab("page-1", true, false, false);
    const visit: Visit | null = Visit.read("https://example.com/", 0);
    if (Object.isNull(visit))
      throw new MissingPartError("visit of the address");
    const acts: string[] = [];
    tab.waitFor(visit, 2_000, () => acts.push("first"));
    vi.advanceTimersByTime(1_999);
    tab.waitFor(visit, 2_000, () => acts.push("second"));
    const waiting: Visit | undefined = tab.waitingMove?.visit;
    vi.advanceTimersByTime(2_000);
    const settled: WaitingMove | null = tab.waitingMove;
    tab.waitFor(visit, 2_000, () => acts.push("dropped"));
    tab.waitingMove?.drop();
    vi.advanceTimersByTime(2_000);
    tab.waitFor(visit, 2_000, () => acts.push("third"));
    tab.stopWaiting();
    tab.stopWaiting();
    vi.advanceTimersByTime(5_000);

    expect([acts, tab.instance, tab.isNew]).toEqual([["second"], "page-1", true]);
    expect([waiting, settled, tab.waitingMove]).toEqual([visit, null, null]);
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
