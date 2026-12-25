/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export const StartChoice = {
  LastTabs: "LastTabs",
  LastTabsAndNewTab: "LastTabsAndNewTab",
  NewTab: "NewTab",
  EmptyTab: "EmptyTab",
  ChosenPage: "ChosenPage"
} as const;

export type StartChoice = (typeof StartChoice)[keyof typeof StartChoice];
