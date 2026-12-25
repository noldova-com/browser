/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What a window does once its last tab closed, the values of the setting When the last tab closes.
export const LastTabChoice = {
  CloseWindow: "CloseWindow",
  NoTab: "NoTab",
  NewTab: "NewTab"
} as const;

export type LastTabChoice = (typeof LastTabChoice)[keyof typeof LastTabChoice];
