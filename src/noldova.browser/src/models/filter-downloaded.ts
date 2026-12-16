/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FilterTexts } from "./filter-texts.ts";

// What an update has to build the engine from, the texts it downloaded for it, by their lists' addresses, and why each other list wasn't.
export class FilterDownloaded {
  public readonly texts: FilterTexts;
  public readonly downloaded: ReadonlyMap<string, string>;
  public readonly failures: readonly string[];

  public constructor(texts: FilterTexts, downloaded: ReadonlyMap<string, string>, failures: readonly string[]) {
    this.texts = texts;
    this.downloaded = downloaded;
    this.failures = failures;
  }
}
