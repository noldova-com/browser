/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { HistoryEntry } from "./history-entry.ts";

// The entries of one day, as the computer's clock tells days apart, the latest first.
export class HistoryDay {
  public readonly start: number;
  public readonly entries: readonly HistoryEntry[];

  private constructor(start: number, entries: readonly HistoryEntry[]) {
    this.start = start;
    this.entries = entries;
  }

  public static group(entries: readonly HistoryEntry[]): readonly HistoryDay[] {
    const days: Map<number, HistoryEntry[]> = new Map<number, HistoryEntry[]>();
    for (const entry of entries) {
      const start: number = HistoryDay.startOf(entry.visitedAt);
      const day: HistoryEntry[] | undefined = days.get(start);
      if (Object.isUndefined(day))
        days.set(start, [entry]);
      else
        day.push(entry);
    }
    return [...days].map(([start, found]) => new HistoryDay(start, found));
  }

  // The start of the day that many days from the one of the moment. A day isn't always 24 hours long.
  public static startOf(moment: number, days: number = 0): number {
    const date: Date = new Date(moment);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days).getTime();
  }
}
