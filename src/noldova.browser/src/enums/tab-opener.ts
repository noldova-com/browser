/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Who opened a tab.
export const TabOpener = {
  Person: "Person",
  Page: "Page"
} as const;

export type TabOpener = (typeof TabOpener)[keyof typeof TabOpener];
