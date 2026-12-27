/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What the person can clear, each with its own row.
export const ClearingChoice = {
  History: "History",
  SiteData: "SiteData",
  SavedFiles: "SavedFiles",
  Answers: "Answers"
} as const;

export type ClearingChoice = (typeof ClearingChoice)[keyof typeof ClearingChoice];
