/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ScriptletFile } from "./scriptlet-file.ts";
import type { ScriptletPlace } from "./scriptlet-place.ts";

export interface ScriptletIndex {
  readonly files: readonly ScriptletFile[];
  readonly scriptlets: readonly ScriptletPlace[];
}
