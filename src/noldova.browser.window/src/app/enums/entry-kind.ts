/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What Enter does with the address field's text: opens it as an address, searches for it, or says why it does neither.
export const EntryKind = {
  Address: "Address",
  Search: "Search",
  Refused: "Refused"
} as const;

export type EntryKind = (typeof EntryKind)[keyof typeof EntryKind];
