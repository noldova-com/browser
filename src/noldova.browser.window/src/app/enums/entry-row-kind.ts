/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What a row under the address field does: opens an address, searches for words, or brings an open tab forward.
export const EntryRowKind = {
  Address: "Address",
  Search: "Search",
  Tab: "Tab"
} as const;

export type EntryRowKind = (typeof EntryRowKind)[keyof typeof EntryRowKind];
