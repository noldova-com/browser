/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HistoryVisit } from "@noldova/browser.protocol";
import { describe, expect, it } from "vitest";

import { HistoryDay } from "../../../src/app/models/history-day.ts";
import { HistoryEntry } from "../../../src/app/models/history-entry.ts";

function entryAt(id: number, moment: Date): HistoryEntry {
  return HistoryEntry.of(new HistoryVisit(id, "https://example.com/", "A", moment.getTime()), new Map<string, string>());
}

describe("HistoryDay", () => {
  it("groups the entries by the day on the computer's clock, in the order given", () => {
    const days: readonly HistoryDay[] = HistoryDay.group([entryAt(3, new Date(2026, 11, 24, 0, 0)), entryAt(2, new Date(2026, 11, 23, 23, 59)), entryAt(1, new Date(2026, 11, 23, 0, 1))]);

    expect(days.map(t => [t.start, t.entries.map(u => u.id)])).toEqual([[new Date(2026, 11, 24).getTime(), [3]], [new Date(2026, 11, 23).getTime(), [2, 1]]]);
  });

  it("counts days by the calendar, across a month's end and the days of a year that are shorter or longer", () => {
    expect(HistoryDay.startOf(new Date(2026, 2, 1, 15).getTime(), -1)).toBe(new Date(2026, 1, 28).getTime());
    for (let day: number = 0; day < 365; day++)
      expect(HistoryDay.startOf(new Date(2026, 0, 1 + day).getTime(), 1)).toBe(new Date(2026, 0, 2 + day).getTime());
  });
});
