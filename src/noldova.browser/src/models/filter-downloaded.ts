/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FilterTexts } from "./filter-texts.ts";

// What an update has to build the engine from, the texts it downloaded for it, by their lists' addresses, why each other list wasn't, and why the
// scriptlets are missing from it, or null when they aren't or nobody asked for them.
export class FilterDownloaded {
  public readonly texts: FilterTexts;
  public readonly downloaded: ReadonlyMap<string, string>;
  public readonly failures: readonly string[];
  public readonly scriptletFailure: string | null;

  public constructor(texts: FilterTexts, downloaded: ReadonlyMap<string, string>, failures: readonly string[], scriptletFailure: string | null = null) {
    this.texts = texts;
    this.downloaded = downloaded;
    this.failures = failures;
    this.scriptletFailure = scriptletFailure;
  }
}
