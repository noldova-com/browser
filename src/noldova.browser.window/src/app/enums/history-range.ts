/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export const HistoryRange = {
  Hour: "Hour",
  Day: "Day",
  Week: "Week",
  All: "All"
} as const;

export type HistoryRange = (typeof HistoryRange)[keyof typeof HistoryRange];
