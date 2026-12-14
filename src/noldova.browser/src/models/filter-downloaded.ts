/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FilterTexts } from "./filter-texts.ts";

// What an update has to build the engine from, and why each list that wasn't downloaded wasn't.
export class FilterDownloaded {
  public readonly texts: FilterTexts;
  public readonly failures: readonly string[];

  public constructor(texts: FilterTexts, failures: readonly string[]) {
    this.texts = texts;
    this.failures = failures;
  }
}
