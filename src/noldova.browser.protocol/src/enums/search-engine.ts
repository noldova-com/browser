/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export const SearchEngine = {
  DuckDuckGo: "DuckDuckGo",
  Bing: "Bing",
  Google: "Google",
  Brave: "Brave"
} as const;

export type SearchEngine = (typeof SearchEngine)[keyof typeof SearchEngine];
