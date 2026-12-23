/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SuggestedSite } from "../models/suggested-site.ts";

export interface ISiteSource {
  find(typed: string): readonly SuggestedSite[];
}
