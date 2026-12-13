/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IShareTarget } from "./i-share-target.ts";
import type { IShareTargetOptions } from "./i-share-target-options.ts";

export interface IShareTargets {
  readonly version: 1;
  register(options: IShareTargetOptions): IShareTarget;
}
