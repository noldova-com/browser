/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export const BlockingState = {
  On: "On",
  SiteOff: "SiteOff",
  Off: "Off",
  NoLists: "NoLists"
} as const;

export type BlockingState = (typeof BlockingState)[keyof typeof BlockingState];
