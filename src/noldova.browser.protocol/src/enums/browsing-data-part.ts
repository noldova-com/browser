/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export const BrowsingDataPart = {
  History: "History",
  SiteData: "SiteData",
  SavedFiles: "SavedFiles",
  Answers: "Answers"
} as const;

export type BrowsingDataPart = (typeof BrowsingDataPart)[keyof typeof BrowsingDataPart];
